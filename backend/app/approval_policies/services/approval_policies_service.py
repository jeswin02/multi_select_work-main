import uuid
from typing import Any

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.approval_policies.models.approval_policy import ApprovalPolicy
from app.approval_policies.repositories.approval_policies_repository import (
    ApprovalPoliciesRepository,
)
from app.approval_policies.schemas.approval_policy_schema import ApprovalPolicyIn
from app.common.services.rule_engine import policy_matches, validate_approval_condition
from app.common.utils.constants import FORM_TYPES, VALID_APPROVERS
from app.fields.repositories.fields_repository import FieldsRepository
from app.fields.services.fields_service import serialize_field


def serialize_policy(record: ApprovalPolicy) -> dict[str, Any]:
    """Serialize an ApprovalPolicy ORM record to API dict."""
    return {
        "id": record.id,
        "name": record.name,
        "form_type": record.form_type,
        "enabled": bool(record.enabled),
        "priority": record.priority,
        "match_mode": record.match_mode,
        "conditions": list(record.conditions or []),
        "approvers": list(record.approvers or []),
        "updated_at": record.updated_at.isoformat(),
    }


class ApprovalPoliciesService:
    """Business logic for conditional approval routing policies."""

    def __init__(self, db: Session) -> None:
        self.repo = ApprovalPoliciesRepository(db)
        self.fields_repo = FieldsRepository(db)

    def _active_fields_map(self) -> dict[str, dict[str, Any]]:
        return {
            record.field_id: serialize_field(record)
            for record in self.fields_repo.list_active()
        }

    def list_policies(self) -> list[dict[str, Any]]:
        """Return all configured conditional approval policies."""
        return [serialize_policy(policy) for policy in self.repo.list_all()]

    def save_policy(self, policy: ApprovalPolicyIn) -> dict[str, Any]:
        """Validate and upsert a conditional approval policy."""
        if policy.form_type not in FORM_TYPES:
            raise HTTPException(400, "Select a valid form type.")
        if policy.match_mode not in ("ALL", "ANY"):
            raise HTTPException(400, "Match mode must be ALL or ANY.")
        if not policy.name.strip():
            raise HTTPException(400, "Policy name is required.")
        if not policy.conditions:
            raise HTTPException(
                400,
                "Add at least one routing condition; "
                "use the default route for catch-all submissions.",
            )
        fields_map = self._active_fields_map()
        for condition in policy.conditions:
            validate_approval_condition(condition, fields_map)
        if not policy.approvers or any(x not in VALID_APPROVERS for x in policy.approvers):
            raise HTTPException(400, "Select at least one valid demo approver.")

        priority = int(policy.priority)
        pid = policy.id or f"APR-{uuid.uuid4().hex[:8].upper()}"
        saved = self.repo.upsert(
            policy_id=pid,
            name=policy.name.strip(),
            form_type=policy.form_type,
            enabled=bool(policy.enabled),
            priority=priority,
            match_mode=policy.match_mode,
            conditions=list(policy.conditions),
            approvers=list(policy.approvers),
        )
        return serialize_policy(saved)

    def delete_policy(self, policy_id: str) -> dict[str, str]:
        """Delete a conditional approval policy."""
        if not self.repo.delete_by_id(policy_id):
            raise HTTPException(404, "Approval policy not found.")
        return {"deleted": policy_id}

    def find_matching_policy(
        self,
        payload: dict[str, Any],
    ) -> tuple[list[str], dict[str, Any]] | None:
        """Return the first enabled policy matching the payload, or None."""
        policies = self.repo.list_enabled_for_form_type(str(payload["form_type"]))
        for policy in policies:
            if policy_matches(list(policy.conditions or []), policy.match_mode, payload):
                return list(policy.approvers or []), {
                    "policy_id": policy.id,
                    "policy_name": policy.name,
                    "match_mode": policy.match_mode,
                    "conditions": list(policy.conditions or []),
                    "fallback": False,
                }
        return None
