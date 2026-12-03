from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models.base import Base, utc_now

if TYPE_CHECKING:
    from app.templates.models.section_master import SectionMaster
    from app.templates.models.section_table_column import SectionTableColumn


class SectionTable(Base):
    """Dynamic table definition inside a template section/subsection."""

    __tablename__ = "section_tables"
    __table_args__ = (
        UniqueConstraint("section_id", "code", name="uq_section_tables_section_code"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    section_id: Mapped[str] = mapped_column(
        String(64),
        ForeignKey("section_master.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    code: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    row_label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    table_layout: Mapped[str] = mapped_column(String(32), nullable=False, default="columnar")
    min_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_rows: Mapped[int | None] = mapped_column(Integer, nullable=True)
    allow_add_rows: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    layout_config: Mapped[dict[str, Any]] = mapped_column(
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
        back_populates="tables",
    )
    columns: Mapped[list["SectionTableColumn"]] = relationship(
        "SectionTableColumn",
        back_populates="table",
        cascade="all, delete-orphan",
        order_by="SectionTableColumn.sort_order",
    )
