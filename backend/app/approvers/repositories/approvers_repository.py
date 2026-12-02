from sqlalchemy import select
from sqlalchemy.orm import Session

from app.approvers.models.approver_config import ApproverConfig
from app.common.repositories.base import BaseRepository
from app.common.utils.constants import DEFAULT_APPROVERS


class ApproversRepository(BaseRepository[ApproverConfig]):
    """PostgreSQL repository for form-type fallback approver configuration."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def list_all(self) -> list[ApproverConfig]:
        """Return all fallback approver configurations."""
        stmt = select(ApproverConfig).order_by(ApproverConfig.form_type.asc())
        return list(self.db.scalars(stmt).all())

    def get_by_form_type(self, form_type: str) -> ApproverConfig | None:
        """Fetch fallback approver configuration for a form type."""
        return self.db.get(ApproverConfig, form_type)

    def upsert(self, form_type: str, approvers: list[str]) -> ApproverConfig:
        """Create or update fallback approvers for a form type."""
        existing = self.get_by_form_type(form_type)
        if existing is not None:
            existing.approvers = approvers
            record = existing
        else:
            record = ApproverConfig(form_type=form_type, approvers=approvers)
            self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def ensure_defaults(self) -> None:
        """Seed default fallback approvers when absent."""
        inserted = False
        for form_type, users in DEFAULT_APPROVERS.items():
            if self.get_by_form_type(form_type) is None:
                self.db.add(ApproverConfig(form_type=form_type, approvers=list(users)))
                inserted = True
        if inserted:
            self.db.commit()
