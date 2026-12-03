from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models.base import Base, utc_now

if TYPE_CHECKING:
    from app.fields.models.field_metadata import FieldMetadata
    from app.templates.models.section_master import SectionMaster


class SectionField(Base):
    """Maps a dynamic field from field_metadata into a template section/subsection."""

    __tablename__ = "section_fields"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    section_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("section_master.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    field_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("field_metadata.field_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    label_override: Mapped[str | None] = mapped_column(String(255), nullable=True)
    placeholder: Mapped[str | None] = mapped_column(String(255), nullable=True)
    default_value_override: Mapped[Any] = mapped_column(JSONB, nullable=True)
    is_required_override: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    is_readonly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_repeatable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    max_occurrences: Mapped[int | None] = mapped_column(Integer, nullable=True)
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

    section: Mapped["SectionMaster"] = relationship(
        "SectionMaster",
        back_populates="fields",
    )
    field_metadata: Mapped["FieldMetadata"] = relationship("FieldMetadata")
