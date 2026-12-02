"""Initial PostgreSQL schema and seed data for RuleFlow.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-01 00:00:00+00:00
"""

from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op
from app.common.utils.constants import BASE_FIELDS, DEFAULT_APPROVERS, REQUIRED_BASE_FIELD_IDS

revision: str = "0001_initial_schema"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create all RuleFlow tables with PostgreSQL JSONB columns and seed base records."""
    op.create_table(
        "field_metadata",
        sa.Column("field_id", sa.String(length=64), primary_key=True),
        sa.Column("label", sa.String(length=255), nullable=False),
        sa.Column("data_type", sa.String(length=32), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("default_value", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "allowed_values",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "allowed_operators",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="1000"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "rules",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "form_types",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("severity", sa.String(length=32), nullable=False, server_default="error"),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("logic", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("action", sa.String(length=32), nullable=False, server_default="REJECT"),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "target_field",
            sa.String(length=64),
            nullable=False,
            server_default="requested_amount",
        ),
    )

    op.create_table(
        "submissions",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("payload", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("validation", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("status", sa.String(length=64), nullable=False),
        sa.Column("assigned_approver", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("submitted_by", sa.String(length=128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decision_by", sa.String(length=128), nullable=True),
        sa.Column("decision_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("comments", sa.Text(), nullable=True),
        sa.Column("approval_policy_id", sa.String(length=64), nullable=True),
        sa.Column("approval_policy_name", sa.String(length=255), nullable=True),
        sa.Column(
            "approval_conditions",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )

    op.create_table(
        "approver_config",
        sa.Column("form_type", sa.String(length=128), primary_key=True),
        sa.Column(
            "approvers",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )

    op.create_table(
        "approval_policies",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("form_type", sa.String(length=128), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("match_mode", sa.String(length=16), nullable=False, server_default="ALL"),
        sa.Column(
            "conditions",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "approvers",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    now = datetime.now(UTC)
    field_metadata_table = sa.table(
        "field_metadata",
        sa.column("field_id", sa.String),
        sa.column("label", sa.String),
        sa.column("data_type", sa.String),
        sa.column("description", sa.Text),
        sa.column("default_value", postgresql.JSONB),
        sa.column("allowed_values", postgresql.JSONB),
        sa.column("allowed_operators", postgresql.JSONB),
        sa.column("is_required", sa.Boolean),
        sa.column("is_active", sa.Boolean),
        sa.column("sort_order", sa.Integer),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    op.bulk_insert(
        field_metadata_table,
        [
            {
                "field_id": fid,
                "label": meta["label"],
                "data_type": meta["type"],
                "description": meta.get("description", ""),
                "default_value": meta.get("default_value"),
                "allowed_values": meta.get("allowed_values", []),
                "allowed_operators": meta.get("allowed_operators", []),
                "is_required": fid in REQUIRED_BASE_FIELD_IDS,
                "is_active": True,
                "sort_order": idx,
                "updated_at": now,
            }
            for idx, (fid, meta) in enumerate(BASE_FIELDS.items(), start=1)
        ],
    )

    approver_config_table = sa.table(
        "approver_config",
        sa.column("form_type", sa.String),
        sa.column("approvers", postgresql.JSONB),
    )
    op.bulk_insert(
        approver_config_table,
        [
            {"form_type": form_type, "approvers": users}
            for form_type, users in DEFAULT_APPROVERS.items()
        ],
    )


def downgrade() -> None:
    """Drop all RuleFlow tables."""
    op.drop_table("approval_policies")
    op.drop_table("approver_config")
    op.drop_table("submissions")
    op.drop_table("rules")
    op.drop_table("field_metadata")
