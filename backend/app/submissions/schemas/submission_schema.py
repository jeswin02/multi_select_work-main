from typing import Any

from pydantic import BaseModel, ConfigDict

from app.rules.schemas.rule_schema import ValidationResultOut


class SubmissionIn(BaseModel):
    """Input payload for validating or creating a submission."""

    model_config = ConfigDict(extra="allow")

    form_type: str = "Customer Master Data"
    customer_type: str = ""
    business_model: str = ""
    company_code: str = ""
    sales_organization: str = ""
    region_province: str = ""
    shipping_condition: str = ""
    linked_sold_to: str = ""


class DecisionIn(BaseModel):
    """Input payload for approving or rejecting a submission."""

    approver: str
    comments: str = ""


class ApprovalRoutingOut(BaseModel):
    """Approval routing metadata stored on a submission."""

    policy_id: str | None = None
    policy_name: str | None = None
    match_mode: str | None = None
    conditions: list[dict[str, Any]] = []
    fallback: bool | None = None


class SubmissionOut(BaseModel):
    """Serialized submission record."""

    id: str
    payload: dict[str, Any]
    validation: ValidationResultOut
    status: str
    assigned_approver: list[str]
    submitted_by: str
    created_at: str
    decision_by: str | None = None
    decision_at: str | None = None
    comments: str | None = None
    approval_routing: ApprovalRoutingOut


class SubmissionCreateOut(BaseModel):
    """Response returned by POST /api/submissions."""

    accepted: bool
    submission_id: str | None = None
    status: str | None = None
    assigned_approvers: list[str] | None = None
    approval_routing: ApprovalRoutingOut | None = None
    validation: ValidationResultOut
