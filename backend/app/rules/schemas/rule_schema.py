from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.common.services.rule_engine import normalize_priority


class RuleIn(BaseModel):
    """Input payload for creating or versioning a business rule."""

    id: str | None = None
    target_field: str | None = None
    name: str
    description: str = ""
    form_types: list[str] = Field(default_factory=list)
    template_codes: list[str] = Field(default_factory=list)
    severity: str = "error"
    enabled: bool = True
    logic: dict[str, Any]
    message: str = ""
    action: str = "REJECT"
    priority: int = 100

    @field_validator("priority", mode="before")
    @classmethod
    def coerce_priority(cls, value: Any) -> int:
        """Accept integer or HIGH/MEDIUM/LOW priority labels."""
        return normalize_priority(value)


class RuleOut(BaseModel):
    """Serialized business rule."""

    id: str
    name: str
    description: str
    form_types: list[str]
    template_codes: list[str] = Field(default_factory=list)
    severity: str
    enabled: bool
    logic: dict[str, Any]
    message: str
    action: str
    priority: int
    target_field: str
    version: int
    updated_at: str


class RuleDeleteOut(BaseModel):
    """Response returned when disabling a rule."""

    ok: bool


class ValidationIssueOut(BaseModel):
    """Single validation failure item (error or review)."""

    rule_id: str
    rule_name: str
    message: str
    severity: str
    action: str
    status: str


class RuleExecutionTraceOut(BaseModel):
    """Execution trace entry for an evaluated rule."""

    rule_id: str
    rule_name: str
    version: int
    status: str
    applicable: bool
    passed: bool
    expectation_met: bool | None
    action: str


class ValidationResultOut(BaseModel):
    """Aggregate validation result for a submission payload."""

    valid: bool
    requires_review: bool
    errors: list[ValidationIssueOut]
    reviews: list[ValidationIssueOut]
    executed_rules: list[RuleExecutionTraceOut]
