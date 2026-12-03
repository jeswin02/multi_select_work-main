from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models.base import Base, utc_now

if TYPE_CHECKING:
    from app.fields.models.field_metadata import FieldMetadata
    from app.templates.models.section_table import SectionTable


class SectionTableColumn(Base):
    """Dynamic column definition belonging to a SectionTable."""

    __tablename__ = "section_table_columns"
    __table_args__ = (
        UniqueConstraint("table_id", "column_key", name="uq_section_table_columns_table_key"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    table_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("section_tables.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    field_id: Mapped[str | None] = mapped_column(
        String(64),
        ForeignKey("field_metadata.field_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    column_key: Mapped[str] = mapped_column(String(64), nullable=False)
    header_label: Mapped[str] = mapped_column(String(255), nullable=False)
    data_type: Mapped[str] = mapped_column(String(32), nullable=False, default="string")
    default_value: Mapped[Any] = mapped_column(JSONB, nullable=True)
    allowed_values: Mapped[list[Any]] = mapped_column(JSONB, nullable=False, default=list)
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_readonly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    excel_config: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    table: Mapped["SectionTable"] = relationship(
        "SectionTable",
        back_populates="columns",
    )
    field_metadata: Mapped["FieldMetadata | None"] = relationship("FieldMetadata")
