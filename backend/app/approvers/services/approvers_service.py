from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.approvers.repositories.approvers_repository import ApproversRepository
from app.approvers.schemas.approver_schema import ApproverIn
from app.common.utils.constants import FORM_TYPES, VALID_APPROVERS


class ApproversService:
    """Business logic for default form-type fallback approvers."""

    def __init__(self, db: Session) -> None:
        self.repo = ApproversRepository(db)

    def get_approvers_map(self) -> dict[str, list[str]]:
        """Return fallback approvers keyed by form type."""
        return {
            record.form_type: list(record.approvers or [])
            for record in self.repo.list_all()
        }

    def set_approvers(self, payload: ApproverIn) -> dict[str, Any]:
        """Validate and update fallback approvers for a form type."""
        if payload.form_type not in FORM_TYPES:
            raise HTTPException(400, "Unknown form type")
        if not payload.approvers or any(x not in VALID_APPROVERS for x in payload.approvers):
            raise HTTPException(400, "Select at least one valid demo approver")
        saved = self.repo.upsert(payload.form_type, list(payload.approvers))
        return {"form_type": saved.form_type, "approvers": list(saved.approvers or [])}

    def get_fallback_approvers(self, form_type: str) -> list[str]:
        """Return fallback approvers for a single form type."""
        record = self.repo.get_by_form_type(form_type)
        return list(record.approvers or []) if record is not None else []
