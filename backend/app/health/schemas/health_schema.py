from pydantic import BaseModel


class HealthOut(BaseModel):
    """Health check response."""

    status: str
    openai_configured: bool
