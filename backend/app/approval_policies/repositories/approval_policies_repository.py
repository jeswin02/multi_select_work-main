from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.approval_policies.models.approval_policy import ApprovalPolicy
from app.common.models.base import utc_now
from app.common.repositories.base import BaseRepository


class ApprovalPoliciesRepository(BaseRepository[ApprovalPolicy]):
    """PostgreSQL repository for conditional approval routing policies."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def list_all(self) -> list[ApprovalPolicy]:
        """Return all policies ordered by priority ascending, then newest update."""
        stmt = select(ApprovalPolicy).order_by(
            ApprovalPolicy.priority.asc(),
            ApprovalPolicy.updated_at.desc(),
        )
        return list(self.db.scalars(stmt).all())

    def list_enabled_for_form_type(self, form_type: str) -> list[ApprovalPolicy]:
        """Return enabled policies for a form type ordered by priority."""
        stmt = (
            select(ApprovalPolicy)
            .where(
                ApprovalPolicy.enabled.is_(True),
                ApprovalPolicy.form_type == form_type,
            )
            .order_by(
                ApprovalPolicy.priority.asc(),
                ApprovalPolicy.updated_at.desc(),
            )
        )
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, policy_id: str) -> ApprovalPolicy | None:
        """Fetch an approval policy by ID."""
        return self.db.get(ApprovalPolicy, policy_id)

    def upsert(
        self,
        *,
        policy_id: str,
        name: str,
        form_type: str,
        enabled: bool,
        priority: int,
        match_mode: str,
        conditions: list[dict[str, Any]],
        approvers: list[str],
    ) -> ApprovalPolicy:
        """Create or update an approval policy."""
        existing = self.get_by_id(policy_id)
        now = utc_now()
        if existing is not None:
            existing.name = name
            existing.form_type = form_type
            existing.enabled = enabled
            existing.priority = priority
            existing.match_mode = match_mode
            existing.conditions = conditions
            existing.approvers = approvers
            existing.updated_at = now
            record = existing
        else:
            record = ApprovalPolicy(
                id=policy_id,
                name=name,
                form_type=form_type,
                enabled=enabled,
                priority=priority,
                match_mode=match_mode,
                conditions=conditions,
                approvers=approvers,
                updated_at=now,
            )
            self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def delete_by_id(self, policy_id: str) -> bool:
        """Delete an approval policy; return False if missing."""
        record = self.get_by_id(policy_id)
        if record is None:
            return False
        self.db.delete(record)
        self.db.commit()
        return True
