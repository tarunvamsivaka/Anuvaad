import asyncio
import json
import re

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse

from app.core.audit import generate_audit_receipt
from app.core.auth import (
    get_optional_user_email_from_request,
)
from app.core.cache import cache, cache_key
from app.core.config import logger, metrics
from app.core.quota import (
    enforce_quotas_and_protection,
    record_successful_completion,
)
from app.core.rate_limit import rate_limiter
from app.models.schemas import CodePayload
from app.repositories.privacy import may_store_code_history
from app.services.ai import (
    SYSTEM_INSTRUCTION,
    TONE_PREFIXES,
    find_stale_translation,
    get_completion,
    normalize_blocks,
    stream_code_to_english,
)

from .dependencies import dispatch_history as _dispatch_history
from .dependencies import require_valid_generated_blocks, sanitise_input, validate_code_input

router = APIRouter()


def _parse_explanation_response(response_text: str, raw_code: str) -> dict:
    """Safely parse LLM explanation output, handling markdown fences, prose-wrapped JSON, or plain text."""
    text = (response_text or "").strip()
    if not text:
        return {
            "summary": "",
            "blocks": [{"id": "b1", "code_snippet": raw_code, "english_translation": ""}],
        }

    # Strip ```json ... ``` or ``` ... ``` fences
    cleaned = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    candidates = [cleaned]
    # Also try extracting the first JSON object or array if wrapped in prose
    obj_match = re.search(r"\{[\s\S]*\}", cleaned)
    if obj_match:
        candidates.append(obj_match.group(0))
    arr_match = re.search(r"\[[\s\S]*\]", cleaned)
    if arr_match:
        candidates.append(arr_match.group(0))

    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                if "blocks" in parsed and isinstance(parsed["blocks"], list):
                    return parsed
            elif isinstance(parsed, list):
                return {"summary": "", "blocks": parsed}
        except (json.JSONDecodeError, TypeError, ValueError):
            continue

    looks_like_json = cleaned.startswith(("{", "[")) or '"blocks"' in cleaned or '"english_translation"' in cleaned
    if looks_like_json:
        decoder = json.JSONDecoder()
        recovered_summary = ""
        summary_match = re.search(r'"summary"\s*:\s*', cleaned)
        if summary_match:
            try:
                val, _ = decoder.raw_decode(cleaned, summary_match.end())
                if isinstance(val, str):
                    recovered_summary = val
            except (json.JSONDecodeError, TypeError, ValueError):
                pass

        recovered_blocks: list[dict] = []
        blocks_match = re.search(r'"blocks"\s*:\s*\[', cleaned)
        if blocks_match:
            pos = blocks_match.end()
            length = len(cleaned)
            while pos < length:
                while pos < length and cleaned[pos] in " \t\r\n,":
                    pos += 1
                if pos >= length or cleaned[pos] == "]":
                    break
                try:
                    item, next_pos = decoder.raw_decode(cleaned, pos)
                except (json.JSONDecodeError, TypeError, ValueError):
                    break
                if isinstance(item, dict) and str(item.get("english_translation", "")).strip():
                    recovered_blocks.append(item)
                pos = next_pos

        if recovered_blocks:
            return {"summary": recovered_summary, "blocks": recovered_blocks, "_recovered": True}
        raise ValueError("Malformed JSON explanation from LLM")

    return {
        "summary": "",
        "blocks": [
            {
                "id": "b1",
                "code_snippet": raw_code,
                "english_translation": text,
            }
        ],
    }


def format_plain_english_response(
    blocks: list,
    summary: str | None = None,
    tone: str | None = None,
) -> str:
    """Format normalized explanation blocks into clean plain English."""
    steps = [
        str(b.get("english_translation", "")).strip()
        for b in blocks
        if isinstance(b, dict) and str(b.get("english_translation", "")).strip()
    ]
    if not steps:
        return ""

    raw_summary = (summary or "").strip()
    has_distinct_summary = bool(raw_summary) and raw_summary.lower() != steps[0].lower()

    if tone == "example":
        if has_distinct_summary:
            return raw_summary
        return "\n".join(steps[:5])

    numbered = "\n".join(f"{i}. {step}" for i, step in enumerate(steps, start=1))

    if tone == "simple" or tone is None:
        if not has_distinct_summary:
            return f"Step by step:\n{numbered}"
        return f"What this does:\n{raw_summary}\n\nStep by step:\n{numbered}"

    # "student" tone: structured step-by-step logic
    if not has_distinct_summary:
        return f"Step-by-step logic:\n{numbered}"
    return f"Overview:\n{raw_summary}\n\nStep-by-step logic:\n{numbered}"


@router.post("/translate/code-to-english", dependencies=[Depends(rate_limiter(20, 60))])
async def translate_code_to_english_v2(
    request: Request,
    payload: CodePayload,
    background_tasks: BackgroundTasks,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    """V2 Code-to-English endpoint with Simple (Age 10+) and Student tones."""
    validate_code_input(payload.raw_code)
    payload.raw_code = sanitise_input(payload.raw_code, mode="code-to-english", email=email)

    tone = payload.tone or "simple"
    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()

    if email:
        (is_pro, daily_limit, deduct_credit_flag, cooldown), user_allows_history = await asyncio.gather(
            enforce_quotas_and_protection(request, email, len(payload.raw_code)),
            may_store_code_history(email),
        )
    else:
        is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
            request, None, len(payload.raw_code)
        )
        user_allows_history = True

    is_ephemeral = privacy_mode == "ephemeral" or (email is not None and not user_allows_history)
    can_store_history = bool(email) and not is_ephemeral

    model_name = "standard"
    key = cache_key(payload.raw_code, payload.language, "code-to-english", f"{model_name}:{tone}:v2.2")

    audit_receipt = generate_audit_receipt(email or "anonymous", payload.raw_code)
    response_headers = {
        "X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"],
        "X-Anuvaad-History-Queued": "true" if can_store_history else "false",
    }
    if is_ephemeral:
        response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

    if not is_ephemeral:
        cached = await cache.get(key)
        if cached and isinstance(cached, dict) and "blocks" in cached:
            background_tasks.add_task(metrics.record_cache_hit)
            if can_store_history:
                background_tasks.add_task(record_successful_completion, email, is_pro, deduct_credit_flag, cooldown)
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Code → English",
                    source_language=payload.language,
                    target_language="english",
                    input_text=f"[ZDR-PROTECTED: {len(payload.raw_code)} chars | {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=cached["blocks"],
                    model_used=cached.get("model_used", model_name),
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )
            return JSONResponse(
                content={**cached, "history_queued": bool(can_store_history)},
                headers=response_headers,
            )

    background_tasks.add_task(metrics.record_cache_miss)

    tone_prefix = TONE_PREFIXES.get(tone, TONE_PREFIXES["simple"])
    system_instruction = f"{tone_prefix}\n\n{SYSTEM_INSTRUCTION}"
    user_prompt = f"Programming Language: {payload.language}\n\nCode to Analyze/Translate:\n{payload.raw_code}"

    line_count = payload.raw_code.count("\n") + 1
    char_count = len(payload.raw_code)
    is_heavy_code = line_count > 90 or char_count > 3500
    use_fast_path = tone in ("simple", "example") and line_count <= 35 and char_count <= 1500
    if tone == "example":
        dynamic_max_tokens = 700
    elif line_count <= 25 and char_count <= 1200:
        dynamic_max_tokens = 1500
    elif not is_heavy_code:
        dynamic_max_tokens = 2800
    else:
        dynamic_max_tokens = 4000

    user_llm_key = request.headers.get("X-User-LLM-Key")
    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction=system_instruction,
            mode="explanation",
            response_format="json_object",
            max_tokens=dynamic_max_tokens,
            use_r1=False,
            source_language=payload.language,
            ephemeral=is_ephemeral,
            user_llm_key=user_llm_key,
            fast_path=use_fast_path,
            temperature=0.2,
            prefer_long_context=is_heavy_code,
        )
        raw = _parse_explanation_response(response_text, payload.raw_code)
        summary = raw.get("summary") if isinstance(raw, dict) else None
        result = normalize_blocks(raw, model_used=model_used, tier="free")

        plain_english = format_plain_english_response(result, summary=summary, tone=tone)
        response_body = {
            "plain_english": plain_english,
            "blocks": result,
            "model_used": model_used,
            "tone": tone,
        }

        if not is_ephemeral and not raw.get("_recovered"):
            await cache.put(key, response_body, 86400 * 7 if email else 1800)

        if email:
            background_tasks.add_task(record_successful_completion, email, is_pro, deduct_credit_flag, cooldown)
            if can_store_history:
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Code → English",
                    source_language=payload.language,
                    target_language="english",
                    input_text=f"[ZDR-PROTECTED: {len(payload.raw_code)} chars | {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=result,
                    model_used=model_used,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )

        if is_ephemeral:
            del user_prompt
            del response_text
            del raw

        return JSONResponse(
            content={**response_body, "history_queued": bool(can_store_history)},
            headers=response_headers,
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("V2 Code to English failed", error_type=type(e).__name__)
        raise HTTPException(
            status_code=500,
            detail="Translation engine returned an error. Please try again.",
        ) from e


@router.post("/code-to-english", response_class=StreamingResponse, dependencies=[Depends(rate_limiter(10, 60))])
async def function_translate_to_english_stream(
    request: Request,
    payload: CodePayload,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    validate_code_input(payload.raw_code)
    payload.raw_code = sanitise_input(payload.raw_code, mode="code-to-english", email=email)

    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
        request, email, len(payload.raw_code)
    )

    tier = "pro" if is_pro else "free"
    use_r1 = is_pro
    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()
    is_ephemeral = privacy_mode == "ephemeral" or not (email and await may_store_code_history(email))

    audit_receipt = generate_audit_receipt(email or "anonymous", payload.raw_code)

    headers = {
        "Content-Type": "text/event-stream",
        "X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"],
    }
    if is_ephemeral:
        headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

    user_llm_key = request.headers.get("X-User-LLM-Key")
    if user_llm_key and user_llm_key.strip():
        deduct_credit_flag = False

    depth = payload.depth or "dev"

    return StreamingResponse(
        stream_code_to_english(
            payload,
            email,
            is_pro,
            use_r1,
            tier,
            deduct_credit_flag,
            cooldown,
            ephemeral=is_ephemeral,
            user_llm_key=user_llm_key,
            depth=depth,
        ),
        media_type="text/event-stream",
        headers=headers,
    )


@router.post("/code-to-english/sync")
async def function_translate_to_english(
    request: Request,
    payload: CodePayload,
    background_tasks: BackgroundTasks,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    validate_code_input(payload.raw_code)
    payload.raw_code = sanitise_input(payload.raw_code, mode="code-to-english/sync", email=email)

    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
        request, email, len(payload.raw_code)
    )

    tier = "pro" if is_pro else "free"
    use_r1 = is_pro
    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()
    is_ephemeral = privacy_mode == "ephemeral" or not (email and await may_store_code_history(email))

    model_name = "deepseek-reasoner" if use_r1 else "standard"
    key = cache_key(payload.raw_code, payload.language, "code-to-english", model_name)

    audit_receipt = generate_audit_receipt(email or "anonymous", payload.raw_code)
    response_headers = {
        "X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"],
    }
    if is_ephemeral:
        response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

    if not is_ephemeral:
        cached = await cache.get(key)
        if cached:
            await metrics.record_cache_hit()
            if email:
                await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Code → English",
                    source_language=payload.language,
                    target_language="english",
                    input_text=f"[ZDR-PROTECTED: {len(payload.raw_code)} chars | {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=cached,
                    model_used=model_name,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )
            return JSONResponse(content=cached, headers=response_headers)

    await metrics.record_cache_miss()

    user_prompt = f"Programming Language: {payload.language}\n\nCode to Analyze/Translate:\n{payload.raw_code}"

    user_llm_key = request.headers.get("X-User-LLM-Key")
    if user_llm_key and user_llm_key.strip():
        deduct_credit_flag = False

    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction=SYSTEM_INSTRUCTION,
            mode="explanation",
            response_format="json_object",
            use_r1=use_r1,
            source_language=payload.language,
            ephemeral=is_ephemeral,
            user_llm_key=user_llm_key,
        )
        raw = json.loads(response_text)
        result = normalize_blocks(raw, model_used=model_used, tier=tier)
        await require_valid_generated_blocks(
            result,
            source_code=payload.raw_code,
            source_language=payload.language,
            target_language=payload.language,
        )

        if not is_ephemeral:
            await cache.put(key, result, 86400 * 7)

        # Extract source symbols for diagnostics and structured inspection (non-blocking thread)
        try:
            from app.services.ast_parser import extract_symbols as _extract

            source_symbols = await asyncio.to_thread(_extract, payload.raw_code, payload.language)
            logger.debug(f"Code-to-English source symbols extracted: {len(source_symbols)}")
        except Exception as _ve:
            logger.debug(f"Source AST symbol extraction skipped: {_ve}")

        if email:
            await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
            if not is_ephemeral:
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Code → English",
                    source_language=payload.language,
                    target_language="english",
                    input_text=f"[ZDR-PROTECTED: {len(payload.raw_code)} chars | {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=result,
                    model_used=model_used,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )

        if is_ephemeral:
            # Drop local references promptly; this does not guarantee provider,
            # host, diagnostic, or browser-side data erasure.
            del user_prompt
            del response_text
            del raw

        return JSONResponse(
            content=result,
            headers=response_headers,
        )
    except Exception as e:
        logger.error("Code to English failed", error_type=type(e).__name__)
        if is_ephemeral:
            if isinstance(e, HTTPException):
                raise e
            raise HTTPException(status_code=503, detail="Translation is temporarily unavailable. Please retry.") from e
        stale_result = await find_stale_translation(
            email,
            payload.raw_code,
            payload.language,
            "code-to-english",
            "Code → English",
        )
        if stale_result:
            if email:
                await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
                if not is_ephemeral:
                    _dispatch_history(
                        background_tasks,
                        user_email=email,
                        mode="Code → English",
                        source_language=payload.language,
                        target_language="english",
                        input_text=f"[ZDR-PROTECTED: {len(payload.raw_code)} chars | {payload.language}]",
                        input_hash=audit_receipt["sha256_input_hash"],
                        blocks=stale_result,
                        model_used=model_name,
                        workspace_id=payload.workspace_id,
                        session_id=payload.session_id,
                        repository_name=payload.repository_name,
                        file_path=payload.file_path,
                    )
            return stale_result

        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(
            status_code=500,
            detail="Translation engine returned an error. Please try again.",
        )
