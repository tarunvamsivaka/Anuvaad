import hashlib
import os
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, Request

from app.core.auth import get_client_ip, get_user_pro_status
from app.core.cache import cache
from app.core.config import (
    ADMIN_EMAILS,
    # N-MED-01: Canonical HISTORY_LIMIT_* definitions — removed duplicate os.getenv() calls.
    # Arch#2.8: Single source of truth in app.core.config.
    HISTORY_LIMIT_FREE,
    HISTORY_LIMIT_PRO,
    logger,
)
from app.domain.quota.policy import compute_quota_policy
from app.repositories import daily_usage as daily_usage_repo
from app.repositories import subscription as subscription_repo
from app.repositories import translation as translation_repo
from app.services.email import email_service


def _seconds_until_midnight_utc() -> int:
    """Return remaining seconds until midnight UTC to prevent TTL drift (PERF-02)."""
    now = datetime.now(UTC)
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(int((tomorrow - now).total_seconds()), 60)


def _quota_user_key(email: str) -> str:
    return email.strip().lower()


def raise_quota_429(
    detail: str,
    limit_type: str,
    retry_after_seconds: int = 86400,
    tier_limit: int = 5,
):
    """Raise a standardized HTTP 429 rate limit / quota exception."""
    raise HTTPException(
        status_code=429,
        detail={
            "detail": detail,
            "limit_type": limit_type,
            "retry_after_seconds": retry_after_seconds,
            "tier_limit": tier_limit,
        },
        headers={"Retry-After": str(retry_after_seconds)},
    )


def estimate_tokens(text: str) -> int:
    """Estimate token count for a text string using 4 chars per token heuristic."""
    if not text:
        return 0
    return max(1, len(text) // 4)


async def check_and_track_groq_limits(prompt_text: str, expected_output_tokens: int = 1500) -> None:
    """Track and enforce Groq Free Tier TPM (100k) and RPM (6k) sliding window limits.

    Uses a single atomic Lua EVAL to increment both rpm and tpm counters in one
    Redis round-trip, cutting Upstash command consumption by 50% at this hot-path.
    """
    now = datetime.now(UTC)
    minute_str = now.strftime("%Y%m%d%H%M")

    rpm_key = f"groq_rpm:{minute_str}"
    tpm_key = f"groq_tpm:{minute_str}"

    estimated_input = estimate_tokens(prompt_text)
    total_estimated = estimated_input + expected_output_tokens

    # Single atomic round-trip: INCRBY rpm_key by 1, INCRBY tpm_key by total_estimated
    current_rpm, current_tpm = await cache.incr_rate_limit_atomic(rpm_key, tpm_key, amount2=total_estimated, window=120)

    max_rpm = int(os.getenv("GROQ_MAX_RPM", "6000"))
    max_tpm = int(os.getenv("GROQ_MAX_TPM", "100000"))
    seconds_remaining = max(1, 60 - now.second)

    if current_rpm > max_rpm:
        raise_quota_429(
            detail=f"Groq API request limit reached ({max_rpm:,} RPM). Please try again shortly.",
            limit_type="rpm_limit",
            retry_after_seconds=seconds_remaining,
            tier_limit=max_rpm,
        )

    if current_tpm > max_tpm:
        raise_quota_429(
            detail=f"Groq API token limit reached ({max_tpm:,} TPM). Please wait before submitting more code.",
            limit_type="tpm_limit",
            retry_after_seconds=seconds_remaining,
            tier_limit=max_tpm,
        )


def _redact_email(email: str | None) -> str:
    if not email:
        return "anon"
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:10]


async def save_translation_background(
    user_email: str,
    mode: str,
    source_language: str,
    target_language: str,
    input_text: str,
    blocks: list,
    model_used: str,
    input_hash: str | None = None,
    workspace_id: str | None = None,
    session_id: str | None = None,
    repository_name: str | None = None,
    file_path: str | None = None,
):
    if not user_email:
        return
    try:
        from app.repositories.privacy import may_store_code_history

        if not await may_store_code_history(user_email):
            return
        input_preview = input_text[:80]
        char_count = len(input_text)
        block_count = len(blocks)
        new_id = str(uuid.uuid4())

        data = {
            "id": new_id,
            "user_email": user_email,
            "mode": mode,
            "source_language": source_language,
            "target_language": target_language,
            "input_preview": input_preview,
            "char_count": char_count,
            "block_count": block_count,
            "model_used": model_used,
        }

        # Legacy fields for backward compatibility with older schemas
        data["title"] = input_preview
        data["character_count"] = char_count

        if workspace_id:
            data["workspace_id"] = workspace_id
        if session_id:
            data["session_id"] = session_id
        if repository_name:
            data["repository_name"] = repository_name
        if file_path:
            data["file_path"] = file_path

        # ── Storage Allocation & Pruning (H-01: ORM replaces O(N) REST scans) ──
        is_pro = await get_user_pro_status(user_email)
        # Arch#2.8: Use unified constants (was hardcoded 1000/100 here AND 50 in prune_translation_history_task)
        limit = HISTORY_LIMIT_PRO if is_pro else HISTORY_LIMIT_FREE

        # COUNT(*) via ORM — single DB query, no REST, works in test env
        current_count = await translation_repo.get_count_since(user_email)

        pruned_count = 0
        if current_count >= limit:
            # prune_oldest() uses 2 SQL statements (SELECT cutoff + DELETE); no O(N) REST loop
            await translation_repo.prune_oldest(user_email, is_pro)
            pruned_count = (current_count + 1) - limit
            logger.info(
                "Pruned %s oldest translation history rows for user=%s (limit=%s).",
                pruned_count,
                _redact_email(user_email),
                limit,
            )

        # Save new record via ORM (replaces supabase_request POST + get_history_columns guard)
        await translation_repo.save(
            email=user_email,
            mode=mode,
            source_language=source_language,
            target_language=target_language,
            input_preview=input_text[:80],
            blocks=blocks,
            model_used=model_used,
            input_hash=input_hash,
            workspace_id=workspace_id,
            session_id=session_id,
            repository_name=repository_name,
            file_path=file_path,
        )

        # Invalidate stats and history caches
        await cache.delete_prefix(f"user_stats:{user_email}")
        await cache.delete_prefix(f"user_history:{user_email}")

        # ── Welcome email for first-time users + Milestone email check ──
        try:
            total_count = current_count + 1 - pruned_count
            if total_count == 1:
                email_service.send_welcome(user_email)
            elif total_count in (10, 100, 500):
                email_service.send_translation_milestone(user_email, total_count)
        except Exception as milestone_err:
            logger.warning("Welcome/milestone email check failed (%s)", type(milestone_err).__name__)
    except Exception as e:
        logger.warning("Failed to save translation history in background (%s)", type(e).__name__)


async def get_today_usage_count(email: str) -> int:
    """Return today's authoritative database usage count and refresh its cache."""
    if not email:
        return 0
    today = datetime.now(UTC).date()
    user_key = _quota_user_key(email)
    count = await daily_usage_repo.get_daily_usage(user_key, today)
    usage_cache_key = f"user_daily_usage:{user_key}:{today.isoformat()}"
    try:
        await cache.set_int_max(usage_cache_key, count, ttl=_seconds_until_midnight_utc())
    except Exception as exc:
        logger.warning("Daily usage cache refresh failed (%s)", type(exc).__name__)
    return count


async def increment_today_usage_count(email: str) -> int:
    """Reserve a daily use atomically in PostgreSQL, then reconcile the cache."""
    if not email:
        return 0
    today = datetime.now(UTC).date()
    user_key = _quota_user_key(email)
    key = f"user_daily_usage:{user_key}:{today.isoformat()}"
    legacy_count = 0
    try:
        legacy_keys = {key, f"user_daily_usage:{email}:{today.isoformat()}"}
        for legacy_key in legacy_keys:
            cached = await cache.get(legacy_key)
            if cached is not None:
                legacy_count = max(legacy_count, int(cached))
    except (TypeError, ValueError):
        legacy_count = 0
    try:
        # The cache floor adopts still-live pre-migration counters on the first
        # request; subsequent reservations are ordered by the DB upsert.
        count = await daily_usage_repo.increment_daily_usage(user_key, today, minimum_count=legacy_count)
    except Exception as exc:
        logger.error("Daily usage reservation failed (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="Translation quota service is temporarily unavailable. Please retry.",
        ) from exc

    try:
        await cache.set_int_max(key, count, ttl=_seconds_until_midnight_utc())
    except Exception as exc:
        # The DB reservation is authoritative. A cache outage must not reset quota.
        logger.warning("Daily usage cache write failed (%s)", type(exc).__name__)
    return count


_unmocked_increment_today_usage_count = increment_today_usage_count
_unmocked_get_today_usage_count = get_today_usage_count


async def get_user_credits(email: str) -> int:
    """Get the number of translation credits for a user.

    C-03: Uses ORM repository instead of raw supabase_request() REST call.
    """
    if not email:
        return 0
    return await subscription_repo.get_credits(email)


async def deduct_credit(email: str) -> bool:
    """Atomically deduct one translation credit from a user."""
    from sqlalchemy import update

    from app.core.database_session import AsyncSessionLocal
    from app.models.db_models import UserSubscription

    async with AsyncSessionLocal() as session:
        try:
            stmt = (
                update(UserSubscription)
                .where(UserSubscription.user_email == email)
                .where(UserSubscription.credits > 0)
                .values(credits=UserSubscription.credits - 1)
            )
            result = await session.execute(stmt)
            await session.commit()
            return (result.rowcount or 0) > 0
        except Exception as e:
            logger.error("deduct_credit failed for user=%s (%s)", _redact_email(email), type(e).__name__)
            await session.rollback()
            return False


async def get_lifetime_translations(email: str) -> int:
    """Fetch the lifetime translation count for the user."""
    if not email:
        return 0
    ck = f"lifetime_translations:{email}"
    cached = await cache.get(ck)
    if cached is not None:
        return int(cached)

    count = await translation_repo.get_count_since(email)
    await cache.put(ck, count, ttl=60)
    return count


async def increment_platform_daily_usage() -> int:
    today_str = datetime.now(UTC).strftime("%Y-%m-%d")
    key = f"platform_daily_usage:{today_str}"
    count = await cache.incr_rate_limit(key, _seconds_until_midnight_utc())
    return count


async def get_platform_daily_usage() -> int:
    today_str = datetime.now(UTC).strftime("%Y-%m-%d")
    key = f"platform_daily_usage:{today_str}"
    val = await cache.get(key)
    return int(val) if val is not None else 0


async def get_active_protection_mode() -> str:
    override = os.getenv("PROTECTION_MODE")
    if override:
        override = override.upper()
        if override in ("NORMAL", "CAUTION", "RESTRICTED", "EMERGENCY"):
            return override

    if os.getenv("EMERGENCY_MODE_FLAG", "false").lower() == "true":
        return "EMERGENCY"

    cap = os.getenv("PLATFORM_DAILY_CAP_TRANSLATIONS")
    if not cap:
        return "NORMAL"

    try:
        cap = int(cap)
        if cap <= 0:
            return "NORMAL"

        usage = await get_platform_daily_usage()
        ratio = usage / cap

        if ratio >= 0.95:
            return "EMERGENCY"
        if ratio >= 0.80:
            return "RESTRICTED"
        if ratio >= 0.60:
            return "CAUTION"
    except Exception as e:
        logger.error("Error calculating protection mode (%s)", type(e).__name__)

    return "NORMAL"


async def get_user_limits_and_cooldown(email: str, is_pro: bool) -> tuple[int, int, int]:
    """Returns (daily_limit, char_limit, cooldown_seconds) based on tier and protection mode."""
    mode = await get_active_protection_mode()
    is_admin = email.lower() in ADMIN_EMAILS if email else False
    policy = compute_quota_policy(is_pro=is_pro, is_admin=is_admin, is_guest=not bool(email), mode=mode)
    return policy.daily_limit, policy.char_limit, policy.cooldown


async def enforce_quotas_and_protection(
    request: Request, email: str | None, char_count: int
) -> tuple[bool, int, bool, int]:
    """
    Enforces the sequential quota and protection checks for guest, free, and pro users.

    Returns: (is_pro, daily_limit, deduct_credit_flag, cooldown)
    """
    if char_count > 50000:
        raise HTTPException(
            status_code=413,
            detail="Request payload exceeds absolute maximum size of 50,000 characters.",
        )

    # Production requests must be explicitly authorized for external processing.
    # Tests retain their isolated behavior without weakening deployed environments.
    if os.getenv("TESTING") != "true":
        has_header_consent = request.headers.get("X-Anuvaad-Cloud-Consent", "").lower() == "true"
        if email:
            if not has_header_consent:
                from app.repositories.privacy import get_preferences

                if not (await get_preferences(email))["cloud_processing"]:
                    raise HTTPException(
                        status_code=403,
                        detail="Cloud processing requires explicit consent in Privacy settings.",
                    )
        elif not has_header_consent:
            raise HTTPException(
                status_code=403,
                detail="Cloud processing requires explicit consent.",
            )

    # ── Generous Free Anti-Abuse Rate Limit (no Pro/billing gating) ──
    today_str = datetime.now(UTC).strftime("%Y-%m-%d")
    window = _seconds_until_midnight_utc()

    if not email:
        client_ip = get_client_ip(request)
        guest_daily_limit = int(os.getenv("LIMIT_GUEST_DAILY", "50"))
        guest_char_limit = int(os.getenv("LIMIT_GUEST_CHARS", "20000"))

        if char_count > guest_char_limit:
            raise HTTPException(
                status_code=413,
                detail=f"Input size ({char_count} chars) exceeds the guest limit of {guest_char_limit} chars.",
            )

        guest_key = f"guest_daily_usage:{client_ip}:{today_str}"
        guest_usage = await cache.incr_rate_limit(guest_key, window)

        if guest_usage > guest_daily_limit:
            raise_quota_429(
                detail=f"Daily anti-abuse limit reached ({guest_daily_limit}/{guest_daily_limit}). Please try again tomorrow.",
                limit_type="guest_daily_limit",
                retry_after_seconds=window,
                tier_limit=guest_daily_limit,
            )

        return False, guest_daily_limit, False, 0

    # ── Signed-in User (100% Free, generous anti-abuse limit) ──
    is_admin = email.lower() in ADMIN_EMAILS
    daily_limit = -1 if is_admin else int(os.getenv("LIMIT_FREE_DAILY", "500"))
    char_limit = 50000

    if char_count > char_limit:
        raise HTTPException(
            status_code=413,
            detail=f"Input size ({char_count} chars) exceeds the limit of {char_limit} chars.",
        )

    if not is_admin and daily_limit != -1:
        user_key = _quota_user_key(email)
        usage_key = f"user_daily_usage:{user_key}:{today_str}"
        today_usage = await cache.incr_rate_limit(usage_key, window)
        if today_usage > daily_limit:
            raise_quota_429(
                detail=f"Daily anti-abuse limit reached ({daily_limit}/{daily_limit}). Your limit resets daily.",
                limit_type="user_daily_limit",
                retry_after_seconds=window,
                tier_limit=daily_limit,
            )

    return False, daily_limit, False, 0


async def enforce_workspace_quota(
    workspace_id: str,
    owner_email: str,
    is_pro: bool,
) -> None:
    """Enforce workspace-level daily translation quota."""
    if is_pro:
        return

    mode = await get_active_protection_mode()
    is_admin = owner_email.lower() in ADMIN_EMAILS
    policy = compute_quota_policy(is_pro=False, is_admin=is_admin, mode=mode)
    daily_limit = policy.daily_limit

    from app.repositories import translation as translation_repo

    today_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)

    workspace_today = await translation_repo.get_count_since(
        owner_email,
        workspace_id=workspace_id,
        since=today_start,
    )
    if workspace_today >= daily_limit:
        raise_quota_429(
            detail=f"Workspace daily limit reached ({daily_limit} translations/day). The limit resets daily.",
            limit_type="user_daily_limit",
            retry_after_seconds=86400,
            tier_limit=daily_limit,
        )


async def check_free_tier_limit(email: str | None, is_pro: bool, request: Request) -> None:
    await enforce_quotas_and_protection(request, email, 0)


async def record_successful_completion(email: str | None, is_pro: bool, deduct_credit_flag: bool, cooldown: int = 0):
    """Record a successful translation completion."""
    await increment_platform_daily_usage()
    if not email:
        return

    if deduct_credit_flag:
        await deduct_credit(email)

    if cooldown > 0:
        cooldown_key = f"cooldown:{email}"
        await cache.put(cooldown_key, True, ttl=cooldown)
