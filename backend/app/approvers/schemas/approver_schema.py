from pydantic import BaseModel


class ApproverIn(BaseModel):
    """Input payload for updating fallback approvers for a form type."""

    form_type: str
    approvers: list[str]


class ApproverOut(BaseModel):
    """Response returned after updating fallback approvers."""

    form_type: str
    approvers: list[str]
