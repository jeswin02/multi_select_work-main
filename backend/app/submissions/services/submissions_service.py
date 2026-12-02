import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.approval_policies.services.approval_policies_service import ApprovalPoliciesService
from app.approvers.services.approvers_service import ApproversService
from app.rules.services.rules_service import RulesService
from app.submissions.models.submission import Submission
from app.submissions.repositories.submissions_repository import SubmissionsRepository
from app.submissions.schemas.submission_schema import DecisionIn, SubmissionIn


def serialize_submission(record: Submission) -> dict[str, Any]:
    """Serialize a Submission ORM record to its API dict shape."""
    assigned = record.assigned_approver
    approvers = list(assigned) if isinstance(assigned, list) else [str(assigned)]
    return {
        "id": record.id,
        "payload": dict(record.payload or {}),
        "validation": dict(record.validation or {}),
        "status": record.status,
        "assigned_approver": approvers,
        "submitted_by": record.submitted_by,
        "created_at": record.created_at.isoformat(),
        "decision_by": record.decision_by,
        "decision_at": record.decision_at.isoformat() if record.decision_at else None,
        "comments": record.comments,
        "approval_routing": {
            "policy_id": record.approval_policy_id,
            "policy_name": record.approval_policy_name,
            "conditions": list(record.approval_conditions or []),
        },
    }


class SubmissionsService:
    """Business logic for submission creation, listing, routing, and approval decisions."""

    def __init__(self, db: Session) -> None:
        self.repo = SubmissionsRepository(db)
        self.rules_service = RulesService(db)
        self.policies_service = ApprovalPoliciesService(db)
        self.approvers_service = ApproversService(db)

    def resolve_approvers(
        self,
        payload: dict[str, Any],
    ) -> tuple[list[str], dict[str, Any]]:
        """First matching enabled conditional policy wins; form-type default is fallback."""
        matched = self.policies_service.find_matching_policy(payload)
        if matched is not None:
            return matched
        users = self.approvers_service.get_fallback_approvers(str(payload["form_type"]))
        return users, {
            "policy_id": None,
            "policy_name": "Form Type Default (fallback)",
            "match_mode": None,
            "conditions": [],
            "fallback": True,
        }

    def submit(
        self,
        sub: SubmissionIn,
        submitted_by: str = "business.user",
    ) -> dict[str, Any]:
        """Validate submission payload + rules, resolve approvers, and persist."""
        payload = sub.model_dump()
        result = self.rules_service.validate_payload(payload)
        if not result["valid"]:
            return {"accepted": False, "validation": result}

        approvers, routing = self.resolve_approvers(payload)
        if not approvers:
            raise HTTPException(
                400,
                "No matching approval policy and no form-type fallback approver is configured.",
            )

        sid = f"SUB-{uuid.uuid4().hex[:8].upper()}"
        status = "Pending Approval"
        self.repo.create(
            submission_id=sid,
            payload=payload,
            validation=result,
            status=status,
            assigned_approver=approvers,
            submitted_by=submitted_by,
            approval_policy_id=routing.get("policy_id"),
            approval_policy_name=routing.get("policy_name"),
            approval_conditions=list(routing.get("conditions", [])),
        )
        return {
            "accepted": True,
            "submission_id": sid,
            "status": status,
            "assigned_approvers": approvers,
            "approval_routing": routing,
            "validation": result,
        }

    def list_submissions(self, viewer: str = "business.user") -> list[dict[str, Any]]:
        """Return submissions visible to the current viewer."""
        rows = self.repo.list_all_desc()
        if viewer == "business.user":
            return [serialize_submission(r) for r in rows]
        visible: list[dict[str, Any]] = []
        for record in rows:
            serialized = serialize_submission(record)
            if viewer in serialized["assigned_approver"]:
                visible.append(serialized)
        return visible

    def decide(
        self,
        submission_id: str,
        decision: DecisionIn,
        status: str,
    ) -> dict[str, Any]:
        """Approve or reject a pending submission assigned to the acting approver."""
        record = self.repo.get_by_id(submission_id)
        if record is None:
            raise HTTPException(404, "Submission not found")
        assigned = (
            list(record.assigned_approver)
            if isinstance(record.assigned_approver, list)
            else [str(record.assigned_approver)]
        )
        if decision.approver not in assigned:
            raise HTTPException(403, "This submission is assigned to another approver")
        if record.status != "Pending Approval":
            raise HTTPException(400, "Submission has already been actioned")
        updated = self.repo.save_decision(
            record,
            status=status,
            approver=decision.approver,
            comments=decision.comments,
        )
        return serialize_submission(updated)
