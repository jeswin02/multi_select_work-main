from typing import Any

from fastapi import APIRouter

from app.approval_policies.schemas.approval_policy_schema import (
    ApprovalPolicyDeleteOut,
    ApprovalPolicyIn,
    ApprovalPolicyOut,
)
from app.approval_policies.services.approval_policies_service import ApprovalPoliciesService
from app.common.api.dependencies import DbSession

router = APIRouter(tags=["approval-policies"])


@router.get("/approval-policies", response_model=list[ApprovalPolicyOut])
def get_approval_policies(db: DbSession) -> list[dict[str, Any]]:
    """List conditional approval routing policies ordered by priority."""
    return ApprovalPoliciesService(db).list_policies()


@router.post("/approval-policies", response_model=ApprovalPolicyOut)
def create_approval_policy(policy: ApprovalPolicyIn, db: DbSession) -> dict[str, Any]:
    """Create or update a conditional approval routing policy."""
    return ApprovalPoliciesService(db).save_policy(policy)


@router.delete("/approval-policies/{id}", response_model=ApprovalPolicyDeleteOut)
def delete_approval_policy(id: str, db: DbSession) -> dict[str, str]:
    """Delete a conditional approval routing policy."""
    return ApprovalPoliciesService(db).delete_policy(id)
