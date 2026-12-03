from typing import Any

from pydantic import BaseModel, Field


class AIStatusOut(BaseModel):
    """Non-billable OpenAI configuration status response."""

    provider: str
    configured: bool
    model: str
    connectivity_tested: bool
    message: str


class AITestOut(BaseModel):
    """Live OpenAI connectivity test response."""

    ok: bool
    provider: str
    model: str
    latency_ms: int
    response: str
    response_id: str | None = None


class AIRequest(BaseModel):
    """Natural-language rule drafting request."""

    prompt: str
    target_field: str | None = None
    form_types: list[str] = Field(default_factory=list)
    template_codes: list[str] = Field(default_factory=list)
    existing_rule: dict[str, Any] | None = None


class AIDraftOut(BaseModel):
    """Drafted rule payload returned by POST /api/ai/draft-rule."""

    target_field: str
    name: str
    description: str
    form_types: list[str]
    template_codes: list[str] = Field(default_factory=list)
    severity: str
    enabled: bool = True
    logic: dict[str, Any]
    message: str
    action: str
    priority: int
    ai_mode: str
    assumptions: str
