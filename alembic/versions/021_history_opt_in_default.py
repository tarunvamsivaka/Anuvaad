"""Set code_history_opt_in server default to TRUE on user_subscriptions.

Revision ID: 021_history_opt_in_default
Revises: 020_reconcile_v2_schema_drift
Create Date: 2026-12-04 15:15:00.000000
"""

from __future__ import annotations

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "021_history_opt_in_default"
down_revision = "020_reconcile_v2_schema_drift"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE user_subscriptions ALTER COLUMN code_history_opt_in SET DEFAULT TRUE;")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE user_subscriptions ALTER COLUMN code_history_opt_in SET DEFAULT FALSE;")
