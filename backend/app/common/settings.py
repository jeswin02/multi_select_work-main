import os
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict

PLACEHOLDER_KEYS = {"your_openai_api_key_here", "replace_me", "changeme"}


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5433/ruleflow"
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    log_level: str = "INFO"

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def configured_openai_key(self) -> str | None:
        """Return the configured OpenAI key unless unset or a placeholder value."""
        env_key = os.getenv("OPENAI_API_KEY")
        raw = env_key if env_key is not None else self.openai_api_key
        key = raw.strip()
        if not key or key.lower() in PLACEHOLDER_KEYS:
            return None
        return key

    def configured_openai_model(self) -> str:
        """Return the configured OpenAI model name."""
        return os.getenv("OPENAI_MODEL") or self.openai_model


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
