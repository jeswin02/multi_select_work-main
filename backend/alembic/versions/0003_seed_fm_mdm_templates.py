"""Seed FM and MDM Excel template definitions and dynamic fields.

Revision ID: 0003_seed_fm_mdm_templates
Revises: 0002_excel_template_models
Create Date: 2026-12-02 00:00:00+00:00
"""

from collections.abc import Sequence

from sqlalchemy.orm import Session

from alembic import context, op
from app.templates.repositories.templates_repository import TemplatesRepository

revision: str = "0003_seed_fm_mdm_templates"
down_revision: str | Sequence[str] | None = "0002_excel_template_models"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Idempotently seed FM and MDM templates, sections, dynamic tables, and fields."""
    if context.is_offline_mode():
        return
    session = Session(bind=op.get_bind())
    try:
        TemplatesRepository(session).ensure_default_templates()
    finally:
        session.close()


def downgrade() -> None:
    """Remove seeded FM and MDM templates."""
    op.execute("DELETE FROM excel_templates WHERE id IN ('tpl_fm', 'tpl_mdm')")
