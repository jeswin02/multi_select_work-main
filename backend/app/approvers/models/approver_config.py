from sqlalchemy import String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.common.models.base import Base


class ApproverConfig(Base):
    """Default fallback approver list per form type."""

    __tablename__ = "approver_config"

    form_type: Mapped[str] = mapped_column(String(128), primary_key=True)
    approvers: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
