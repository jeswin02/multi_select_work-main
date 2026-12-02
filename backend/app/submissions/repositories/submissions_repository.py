from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.common.models.base import utc_now
from app.common.repositories.base import BaseRepository
from app.submissions.models.submission import Submission


class SubmissionsRepository(BaseRepository[Submission]):
    """PostgreSQL repository for customer master-data submissions."""

    def __init__(self, db: Session) -> None:
        super().__init__(db)

    def create(
        self,
        *,
        submission_id: str,
        payload: dict[str, Any],
        validation: dict[str, Any],
        status: str,
        assigned_approver: list[str],
        submitted_by: str,
        approval_policy_id: str | None,
        approval_policy_name: str | None,
        approval_conditions: list[dict[str, Any]],
    ) -> Submission:
        """Persist a new submission record."""
        record = Submission(
            id=submission_id,
            payload=payload,
            validation=validation,
            status=status,
            assigned_approver=assigned_approver,
            submitted_by=submitted_by,
            created_at=utc_now(),
            approval_policy_id=approval_policy_id,
            approval_policy_name=approval_policy_name,
            approval_conditions=approval_conditions,
        )
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def list_all_desc(self) -> list[Submission]:
        """Return all submissions ordered newest first."""
        stmt = select(Submission).order_by(Submission.created_at.desc())
        return list(self.db.scalars(stmt).all())

    def get_by_id(self, submission_id: str) -> Submission | None:
        """Fetch a single submission by ID."""
        return self.db.get(Submission, submission_id)

    def save_decision(
        self,
        record: Submission,
        *,
        status: str,
        approver: str,
        comments: str,
    ) -> Submission:
        """Update submission decision metadata and commit."""
        record.status = status
        record.decision_by = approver
        record.decision_at = utc_now()
        record.comments = comments
        self.db.commit()
        self.db.refresh(record)
        return record
