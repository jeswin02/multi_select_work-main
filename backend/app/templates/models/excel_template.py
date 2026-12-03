from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.common.models.base import Base, utc_now

if TYPE_CHECKING:
    from app.templates.models.section_master import SectionMaster


class ExcelTemplate(Base):
    """Master definition for dynamically generated Excel templates (e.g. FM, MDM)."""

    __tablename__ = "excel_templates"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    form_type: Mapped[str] = mapped_column(
        String(128),
        nullable=False,
        default="Customer Master Data",
    )
    workbook_config: Mapped[dict[str, Any]] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=utc_now,
    )

    sections: Mapped[list["SectionMaster"]] = relationship(
        "SectionMaster",
        back_populates="template",
        cascade="all, delete-orphan",
        order_by="SectionMaster.sort_order",
    )
