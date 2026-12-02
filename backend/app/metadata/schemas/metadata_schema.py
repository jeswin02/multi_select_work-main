from typing import Any

from pydantic import BaseModel


class DemoUserOut(BaseModel):
    """Demo workspace user account."""

    username: str
    role: str


class MetaOut(BaseModel):
    """Workspace metadata payload returned by GET /api/meta."""

    fields: dict[str, dict[str, Any]]
    form_types: list[str]
    field_operators: list[str]
    demo_users: list[DemoUserOut]
