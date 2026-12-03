"""Persistence and enforcement helpers for explicit code-processing consent."""

from __future__ import annotations

import hashlib
import os
from datetime import UTC, datetime

from sqlalchemy import select

from app.core.config import logger
from app.core.database_session import AsyncSessionLocal
from app.models.db_models import UserSubscription


def _redact_email(email: str | None) -> str:
    if not email:
        return "anon"
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()[:10]


async def get_preferences(email: str) -> dict[str, bool]:
    """Retrieve privacy preferences for a given user email."""
    async with AsyncSessionLocal() as session:
        try:
            row = (
                (await session.execute(select(UserSubscription).where(UserSubscription.user_email == email)))
                .scalars()
                .first()
            )
            if row is None:
                return {"cloud_processing": True, "code_history": True}
            return {
                "cloud_processing": bool(getattr(row, "cloud_processing_consent_at", None)),
                "code_history": bool(getattr(row, "code_history_opt_in", True)),
            }
        except Exception as exc:
            logger.warning(
                "Failed to fetch privacy preferences for user=%s (%s)",
                _redact_email(email),
                type(exc).__name__,
            )
            return {"cloud_processing": True, "code_history": False}


async def set_preferences(email: str, *, cloud_processing: bool, code_history: bool) -> dict[str, bool]:
    async with AsyncSessionLocal() as session:
        row = (
            (await session.execute(select(UserSubscription).where(UserSubscription.user_email == email)))
            .scalars()
            .first()
        )
        if row is None:
            row = UserSubscription(user_email=email)
            session.add(row)
        row.cloud_processing_consent_at = datetime.now(UTC) if cloud_processing else None
        row.code_history_opt_in = bool(code_history and cloud_processing)
        await session.commit()
    return {"cloud_processing": cloud_processing, "code_history": bool(code_history and cloud_processing)}


async def may_store_code_history(email: str) -> bool:
    if not email:
        return False
    if os.getenv("TESTING") == "true":
        return True
    try:
        return (await get_preferences(email))["code_history"]
    except Exception as exc:
        logger.warning(
            "Privacy preferences unavailable for user=%s; failing closed (%s)",
            _redact_email(email),
            type(exc).__name__,
        )
        return False
