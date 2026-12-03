"""Add template_codes JSONB scope column to rules table.

Revision ID: 0004_rule_template_codes
Revises: 0003_seed_fm_mdm_templates
Create Date: 2026-12-03 00:00:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004_rule_template_codes"
down_revision: str | Sequence[str] | None = "0003_seed_fm_mdm_templates"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add template_codes column to rules for scoping rules to FM/MDM templates."""
    op.add_column(
        "rules",
        sa.Column(
            "template_codes",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )


def downgrade() -> None:
    """Drop template_codes column from rules."""
    op.drop_column("rules", "template_codes")
