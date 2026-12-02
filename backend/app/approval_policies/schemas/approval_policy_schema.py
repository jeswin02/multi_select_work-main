from typing import Any

from pydantic import BaseModel, Field


class ApprovalPolicyIn(BaseModel):
    """Input payload for creating or updating a conditional approval policy."""

    id: str | None = None
    name: str
    form_type: str = "Customer Master Data"
    enabled: bool = True
    priority: int = 100
    match_mode: str = "ALL"
    conditions: list[dict[str, Any]] = Field(default_factory=list)
    approvers: list[str] = Field(default_factory=list)


class ApprovalPolicyOut(BaseModel):
    """Serialized conditional approval policy."""

    id: str
    name: str
    form_type: str
    enabled: bool
    priority: int
    match_mode: str
    conditions: list[dict[str, Any]]
    approvers: list[str]
    updated_at: str


class ApprovalPolicyDeleteOut(BaseModel):
    """Response returned when deleting an approval policy."""

    deleted: str
