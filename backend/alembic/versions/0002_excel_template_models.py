"""Add Excel template, section master, and dynamic table schema models.

Revision ID: 0002_excel_template_models
Revises: 0001_initial_schema
Create Date: 2026-12-02 00:00:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002_excel_template_models"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create tables for dynamic Excel templates, sections, fields, and nested tables."""
    op.create_table(
        "excel_templates",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column("code", sa.String(length=64), nullable=False, unique=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column(
            "form_type",
            sa.String(length=128),
            nullable=False,
            server_default="Customer Master Data",
        ),
        sa.Column(
            "workbook_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )

    op.create_table(
        "section_master",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "template_id",
            sa.String(length=64),
            sa.ForeignKey("excel_templates.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "parent_section_id",
            sa.String(length=64),
            sa.ForeignKey("section_master.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("sheet_name", sa.String(length=128), nullable=True),
        sa.Column("section_type", sa.String(length=32), nullable=False, server_default="form"),
        sa.Column(
            "layout_mode",
            sa.String(length=32),
            nullable=False,
            server_default="vertical_kv",
        ),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="100"),
        sa.Column("is_repeatable", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "style_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("visibility_rules", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("template_id", "code", name="uq_section_master_template_code"),
    )
    op.create_index("ix_section_master_template_id", "section_master", ["template_id"])
    op.create_index(
        "ix_section_master_parent_section_id",
        "section_master",
        ["parent_section_id"],
    )

    op.create_table(
        "section_fields",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "section_id",
            sa.String(length=64),
            sa.ForeignKey("section_master.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "field_id",
            sa.String(length=64),
            sa.ForeignKey("field_metadata.field_id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("label_override", sa.String(length=255), nullable=True),
        sa.Column("placeholder", sa.String(length=255), nullable=True),
        sa.Column("default_value_override", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("is_required_override", sa.Boolean(), nullable=True),
        sa.Column("is_readonly", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_repeatable", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("max_occurrences", sa.Integer(), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="100"),
        sa.Column(
            "excel_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_section_fields_section_id", "section_fields", ["section_id"])
    op.create_index("ix_section_fields_field_id", "section_fields", ["field_id"])

    op.create_table(
        "section_tables",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "section_id",
            sa.String(length=64),
            sa.ForeignKey("section_master.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("row_label", sa.String(length=255), nullable=True),
        sa.Column("table_layout", sa.String(length=32), nullable=False, server_default="columnar"),
        sa.Column("min_rows", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("max_rows", sa.Integer(), nullable=True),
        sa.Column("allow_add_rows", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="100"),
        sa.Column(
            "layout_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("section_id", "code", name="uq_section_tables_section_code"),
    )
    op.create_index("ix_section_tables_section_id", "section_tables", ["section_id"])

    op.create_table(
        "section_table_columns",
        sa.Column("id", sa.String(length=64), primary_key=True),
        sa.Column(
            "table_id",
            sa.String(length=64),
            sa.ForeignKey("section_tables.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "field_id",
            sa.String(length=64),
            sa.ForeignKey("field_metadata.field_id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("column_key", sa.String(length=64), nullable=False),
        sa.Column("header_label", sa.String(length=255), nullable=False),
        sa.Column("data_type", sa.String(length=32), nullable=False, server_default="string"),
        sa.Column("default_value", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "allowed_values",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_readonly", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="100"),
        sa.Column(
            "excel_config",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("table_id", "column_key", name="uq_section_table_columns_table_key"),
    )
    op.create_index(
        "ix_section_table_columns_table_id",
        "section_table_columns",
        ["table_id"],
    )
    op.create_index(
        "ix_section_table_columns_field_id",
        "section_table_columns",
        ["field_id"],
    )


def downgrade() -> None:
    """Drop dynamic Excel template tables."""
    op.drop_index("ix_section_table_columns_field_id", table_name="section_table_columns")
    op.drop_index("ix_section_table_columns_table_id", table_name="section_table_columns")
    op.drop_table("section_table_columns")

    op.drop_index("ix_section_tables_section_id", table_name="section_tables")
    op.drop_table("section_tables")

    op.drop_index("ix_section_fields_field_id", table_name="section_fields")
    op.drop_index("ix_section_fields_section_id", table_name="section_fields")
    op.drop_table("section_fields")

    op.drop_index("ix_section_master_parent_section_id", table_name="section_master")
    op.drop_index("ix_section_master_template_id", table_name="section_master")
    op.drop_table("section_master")

    op.drop_table("excel_templates")
