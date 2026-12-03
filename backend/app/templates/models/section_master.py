from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models.base import Base, utc_now

if TYPE_CHECKING:
    from app.templates.models.excel_template import ExcelTemplate
    from app.templates.models.section_field import SectionField
    from app.templates.models.section_table import SectionTable


class SectionMaster(Base):
    """Hierarchical section/subsection definition belonging to an Excel template."""

    __tablename__ = "section_master"
    __table_args__ = (
        UniqueConstraint("template_id", "code", name="uq_section_master_template_code"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    template_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("excel_templates.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    parent_section_id: Mapped[str | None] = mapped_column(
        String(64),
        ForeignKey("section_master.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sheet_name: Mapped[str | None] = mapped_column(String(128), nullable=True)
    section_type: Mapped[str] = mapped_column(String(32), nullable=False, default="form")
    layout_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="vertical_kv")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    is_repeatable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    style_config: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )
    visibility_rules: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    template: Mapped["ExcelTemplate"] = relationship(
        "ExcelTemplate",
        back_populates="sections",
    )
    parent_section: Mapped["SectionMaster | None"] = relationship(
        "SectionMaster",
        remote_side="SectionMaster.id",
        back_populates="subsections",
    )
    subsections: Mapped[list["SectionMaster"]] = relationship(
        "SectionMaster",
        back_populates="parent_section",
        cascade="all, delete-orphan",
        order_by="SectionMaster.sort_order",
    )
    fields: Mapped[list["SectionField"]] = relationship(
        "SectionField",
        back_populates="section",
        cascade="all, delete-orphan",
        order_by="SectionField.sort_order",
    )
    tables: Mapped[list["SectionTable"]] = relationship(
        "SectionTable",
        back_populates="section",
        cascade="all, delete-orphan",
        order_by="SectionTable.sort_order",
    )
