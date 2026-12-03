"""
app/repositories/translation.py

Typed repository for translation_history table.
Phase 5 (Arch#2.1): Typed SQLAlchemy queries replacing supabase_request() strings.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime

from sqlalchemy import and_, cast, delete, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import HISTORY_LIMIT_FREE, HISTORY_LIMIT_PRO, logger
from app.core.database_session import AsyncSessionLocal
from app.core.history_encryption import decrypt_blocks, encrypt_blocks
from app.models.db_models import TranslationHistory, Workspace, WorkspaceMember


def _redact_email(email: str | None) -> str:
    if not email:
        return "anon"
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:10]


def _row_dict(row: TranslationHistory, *, decrypt: bool) -> dict:
    data = {column.key: getattr(row, column.key) for column in row.__mapper__.columns}
    if decrypt and data.get("encrypted_blocks"):
        data["blocks"] = decrypt_blocks(data["encrypted_blocks"])
    return data


async def _is_workspace_member_or_owner(session, workspace_id: str, email: str) -> bool:
    """Verify that email belongs to either the owner or a member of workspace_id (BE-01)."""
    try:
        ws_uuid = uuid.UUID(workspace_id) if isinstance(workspace_id, str) else workspace_id
    except (ValueError, TypeError):
        return False

    ws_stmt = select(Workspace.id).where(
        Workspace.id == ws_uuid,
        Workspace.owner_email == email,
    )
    ws_res = await session.execute(ws_stmt)
    if ws_res.scalar_one_or_none() is not None:
        return True

    wm_stmt = select(WorkspaceMember.workspace_id).where(
        WorkspaceMember.workspace_id == ws_uuid,
        WorkspaceMember.user_email == email,
    )
    wm_res = await session.execute(wm_stmt)
    return wm_res.scalar_one_or_none() is not None


async def get_history(
    email: str,
    workspace_id: str | None = None,
    limit: int = 20,
    offset: int = 0,
    after_id: str | None = None,
    after_created_at: str | None = None,
) -> list[dict]:
    """Return paginated translation history for *email*, newest first.

    FIX-13 (P1-07): Supports keyset (cursor) pagination via after_id/after_created_at.
    When after_id and after_created_at are provided, the query uses a keyset
    condition to skip rows before the cursor — O(1) at any page depth.
    Falls back to offset pagination when no cursor is provided.
    BE-01: Verifies workspace ownership/membership when workspace_id is provided.
    """
    async with AsyncSessionLocal() as session:
        try:
            query = select(TranslationHistory)
            if workspace_id:
                if not await _is_workspace_member_or_owner(session, workspace_id, email):
                    return []
                try:
                    ws_uuid = uuid.UUID(workspace_id) if isinstance(workspace_id, str) else workspace_id
                except (ValueError, TypeError):
                    return []
                query = query.where(TranslationHistory.workspace_id == ws_uuid)
            else:
                query = query.where(TranslationHistory.user_email == email).where(
                    TranslationHistory.workspace_id.is_(None)
                )

            # Keyset condition: (created_at, id) < (cursor_created_at, cursor_id)
            if after_id and after_created_at:
                try:
                    cursor_dt = datetime.fromisoformat(after_created_at)
                    query = query.where(
                        or_(
                            TranslationHistory.created_at < cursor_dt,
                            and_(
                                TranslationHistory.created_at == cursor_dt,
                                TranslationHistory.id < cast(after_id, TranslationHistory.id.type),
                            ),
                        )
                    )
                except (ValueError, Exception):
                    pass  # Ignore malformed cursor, fall back to no-cursor query

            result = await session.execute(
                query.order_by(
                    TranslationHistory.created_at.desc(),
                    TranslationHistory.id.desc(),
                )
                .limit(limit)
                .offset(offset if not after_id else 0)
            )
            rows = result.scalars().all()
            return [_row_dict(r, decrypt=True) for r in rows]
        except Exception as e:
            logger.error("translation.get_history(user=%s): %s", _redact_email(email), type(e).__name__)
            return []


async def get_count_since(email: str, workspace_id: str | None = None, since: datetime | None = None) -> int:
    """Return the number of translations for *email* since *since* (server-side COUNT).
    If *since* is None, returns the total count.
    BE-01: Verifies workspace ownership/membership when workspace_id is provided.
    """
    async with AsyncSessionLocal() as session:
        try:
            query = select(func.count()).select_from(TranslationHistory)
            if workspace_id:
                if not await _is_workspace_member_or_owner(session, workspace_id, email):
                    return 0
                try:
                    ws_uuid = uuid.UUID(workspace_id) if isinstance(workspace_id, str) else workspace_id
                except (ValueError, TypeError):
                    return 0
                query = query.where(TranslationHistory.workspace_id == ws_uuid)
            else:
                query = query.where(TranslationHistory.user_email == email).where(
                    TranslationHistory.workspace_id.is_(None)
                )

            if since:
                query = query.where(TranslationHistory.created_at >= since)

            result = await session.execute(query)
            return result.scalar() or 0
        except Exception as e:
            logger.error("translation.get_count_since(user=%s): %s", _redact_email(email), type(e).__name__)
            return 0


async def save(
    email: str,
    mode: str,
    source_language: str,
    target_language: str | None,
    input_preview: str,
    blocks: list,
    model_used: str,
    workspace_id: str | None = None,
    session_id: str | None = None,
    repository_name: str | None = None,
    file_path: str | None = None,
    is_public: bool = False,
    # ZDR audit trail: HMAC-SHA256 hash of source code bytes.
    # Accepted here for API compatibility; stored when DB column is added via migration.
    input_hash: str | None = None,
) -> dict | None:
    """Insert a new translation_history row and return it."""
    async with AsyncSessionLocal() as session:
        try:
            row = TranslationHistory(
                user_email=email,
                mode=mode,
                source_language=source_language,
                target_language=target_language,
                input_preview=input_preview,
                blocks=None,
                encrypted_blocks=encrypt_blocks(blocks),
                history_key_version=1,
                model_used=model_used,
                input_hash=input_hash,
                workspace_id=workspace_id,
                session_id=session_id,
                repository_name=repository_name,
                file_path=file_path,
                is_public=is_public,
                created_at=datetime.now(UTC),
            )
            session.add(row)
            await session.commit()
            await session.refresh(row)
            return _row_dict(row, decrypt=True)
        except Exception as e:
            logger.error("translation.save(user=%s): %s", _redact_email(email), type(e).__name__)
            await session.rollback()
            return None


async def prune_oldest(email: str, is_pro: bool) -> None:
    """Delete oldest history rows beyond the per-tier limit.

    Arch#2.8: Limits come from config constants (HISTORY_LIMIT_PRO / FREE).
    """
    keep = HISTORY_LIMIT_PRO if is_pro else HISTORY_LIMIT_FREE
    async with AsyncSessionLocal() as session:
        try:
            # Find the cutoff row id
            cutoff = await session.execute(
                select(TranslationHistory.id)
                .where(TranslationHistory.user_email == email)
                .order_by(TranslationHistory.created_at.desc())
                .offset(keep)
                .limit(1)
            )
            cutoff_id = cutoff.scalar()
            if cutoff_id is None:
                return  # fewer rows than the limit — nothing to prune

            # Delete all rows older than the cutoff
            await session.execute(
                delete(TranslationHistory)
                .where(TranslationHistory.user_email == email)
                .where(
                    TranslationHistory.created_at
                    < select(TranslationHistory.created_at).where(TranslationHistory.id == cutoff_id).scalar_subquery()
                )
            )
            await session.commit()
        except Exception as e:
            logger.error("translation.prune_oldest(user=%s): %s", _redact_email(email), type(e).__name__)
            await session.rollback()


async def prune_anonymous_history(session: AsyncSession | None = None, days: int = 7) -> int:
    """Prune anonymous translation history records older than *days* days (default 7).

    Prunes records where `user_email LIKE 'guest:%'`, `user_email == 'anonymous'`,
    `user_email IS NULL`, or `user_id IS NULL` older than cutoff.
    Returns the count of deleted rows.
    """
    from datetime import timedelta

    from sqlalchemy import or_

    if isinstance(session, int):
        days = session
        session = None

    cutoff = datetime.now(UTC) - timedelta(days=days)

    async def _execute(s: AsyncSession) -> int:
        conditions = [
            TranslationHistory.user_email.like("guest:%"),
            TranslationHistory.user_email == "anonymous",
            TranslationHistory.user_email.is_(None),
        ]
        if hasattr(TranslationHistory, "user_id"):
            conditions.append(TranslationHistory.user_id.is_(None) & TranslationHistory.user_email.like("guest:%"))

        stmt = delete(TranslationHistory).where(
            TranslationHistory.created_at < cutoff,
            or_(*conditions),
        )
        result = await s.execute(stmt)
        count = result.rowcount if result.rowcount is not None and result.rowcount >= 0 else 0
        await s.commit()
        return count

    if session is not None:
        return await _execute(session)
    async with AsyncSessionLocal() as s:
        try:
            return await _execute(s)
        except Exception as e:
            logger.error("translation.prune_anonymous_history(%s): %s", days, type(e).__name__)
            await s.rollback()
            return 0


# ── FIX-26 (P2-01): ORM replacements for remaining supabase_request() calls ──


async def get_by_id(item_id: str, email: str | None = None, *, decrypt_public: bool = False) -> dict | None:
    """Return a single translation_history row by id.

    If *email* is provided the query also checks ownership (prevents IDOR).
    Returns None if not found or not owned by *email*.
    """
    async with AsyncSessionLocal() as session:
        try:
            try:
                item_uuid = uuid.UUID(item_id)
            except ValueError:
                return None
            query = select(TranslationHistory).where(TranslationHistory.id == item_uuid)
            if email:
                query = query.where(TranslationHistory.user_email == email)
            result = await session.execute(query)
            row = result.scalars().first()
            if row is None:
                return None
            public_share_is_live = bool(
                decrypt_public
                and row.is_public
                and (row.share_expires_at is None or row.share_expires_at > datetime.now(UTC))
            )
            return _row_dict(row, decrypt=email is not None or public_share_is_live)
        except Exception as e:
            logger.error("translation.get_by_id(%s): %s", item_id, type(e).__name__)
            return None


async def delete_by_id(item_id: str, email: str) -> bool:
    """Delete a translation_history row by id, verifying ownership by *email*.

    Returns True if a row was deleted, False if not found or not owned.
    """
    async with AsyncSessionLocal() as session:
        try:
            try:
                item_uuid = uuid.UUID(item_id)
            except ValueError:
                return False
            result = await session.execute(
                delete(TranslationHistory)
                .where(TranslationHistory.id == item_uuid)
                .where(TranslationHistory.user_email == email)
                .returning(TranslationHistory.id)
            )
            deleted = result.fetchone()
            await session.commit()
            return deleted is not None
        except Exception as e:
            logger.error("translation.delete_by_id(%s, user=%s): %s", item_id, _redact_email(email), type(e).__name__)
            await session.rollback()
            return False


async def update_share_status(
    item_id: str,
    email: str,
    is_public: bool,
    share_expires_at: datetime | None = None,
) -> bool:
    """Update public visibility and optional expiry on an owned history row.

    Verifies ownership before updating. Returns True on success.
    """
    async with AsyncSessionLocal() as session:
        try:
            try:
                item_uuid = uuid.UUID(item_id)
            except ValueError:
                return False
            result = await session.execute(
                update(TranslationHistory)
                .where(TranslationHistory.id == item_uuid)
                .where(TranslationHistory.user_email == email)
                .values(
                    is_public=is_public,
                    share_expires_at=share_expires_at if is_public else None,
                )
                .returning(TranslationHistory.id)
            )
            updated = result.fetchone()
            await session.commit()
            return updated is not None
        except Exception as e:
            logger.error("translation.update_share_status(%s): %s", item_id, type(e).__name__)
            await session.rollback()
            return False


async def delete_all_for_user(email: str, *, raise_on_error: bool = False) -> int:
    """M-01: Hard-delete all translation_history rows for a user.

    Used during account deletion to prevent data leakage after the user's
    Supabase Auth account is removed. Returns the number of rows deleted.
    """
    async with AsyncSessionLocal() as session:
        try:
            result = await session.execute(
                delete(TranslationHistory)
                .where(TranslationHistory.user_email == email)
                .returning(TranslationHistory.id)
            )
            deleted_rows = result.fetchall()
            await session.commit()
            return len(deleted_rows)
        except Exception as e:
            logger.error("translation.delete_all_for_user(user=%s): %s", _redact_email(email), type(e).__name__)
            await session.rollback()
            if raise_on_error:
                raise
            return 0
