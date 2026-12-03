"""Reconcile active V2 ORM-to-Alembic schema drift and add hot-path indexes."""

from collections.abc import Sequence
from typing import Union

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "020_reconcile_v2_schema_drift"
down_revision: Union[str, Sequence[str], None] = "019_daily_usage_counters"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "translation_history" in tables:
        th_cols = {col["name"] for col in inspector.get_columns("translation_history")}
        th_indexes = {idx["name"] for idx in inspector.get_indexes("translation_history")}

        if "user_id" not in th_cols:
            op.add_column(
                "translation_history",
                sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
            )
        if "ix_translation_history_user_id" not in th_indexes:
            op.create_index("ix_translation_history_user_id", "translation_history", ["user_id"])
        if "ix_translation_history_created_at" not in th_indexes:
            op.create_index("ix_translation_history_created_at", "translation_history", ["created_at"])

    if "llm_semantic_cache" in tables:
        lsc_cols = {col["name"] for col in inspector.get_columns("llm_semantic_cache")}
        if "last_accessed" not in lsc_cols:
            op.add_column(
                "llm_semantic_cache",
                sa.Column(
                    "last_accessed",
                    sa.DateTime(timezone=True),
                    server_default=sa.func.now(),
                    nullable=True,
                ),
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "llm_semantic_cache" in tables:
        lsc_cols = {col["name"] for col in inspector.get_columns("llm_semantic_cache")}
        if "last_accessed" in lsc_cols:
            op.drop_column("llm_semantic_cache", "last_accessed")

    if "translation_history" in tables:
        th_cols = {col["name"] for col in inspector.get_columns("translation_history")}
        th_indexes = {idx["name"] for idx in inspector.get_indexes("translation_history")}
        if "ix_translation_history_created_at" in th_indexes:
            op.drop_index("ix_translation_history_created_at", table_name="translation_history")
        if "ix_translation_history_user_id" in th_indexes:
            op.drop_index("ix_translation_history_user_id", table_name="translation_history")
        if "user_id" in th_cols:
            op.drop_column("translation_history", "user_id")
