import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

PLACEHOLDER_KEYS = {"your_openai_api_key_here", "replace_me", "changeme"}
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and backend/.env."""

    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5433/ruleflow"
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1-mini"
    # Local-only conditional support for Vercel AI Gateway (active only when key is set)
    vercel_ai_gateway: str = ""
    ai_gateway_api_key: str = ""
    vercel_ai_gateway_base_url: str = "https://ai-gateway.vercel.sh/v1"
    vercel_ai_gateway_model: str = "openai/gpt-4.1-mini"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    log_level: str = "INFO"

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def _clean_secret(self, raw: str | None) -> str | None:
        if raw is None:
            return None
        key = raw.strip().strip('"').strip("'")
        if not key or key.lower() in PLACEHOLDER_KEYS:
            return None
        return key

    def configured_vercel_gateway_key(self) -> str | None:
        """Return Vercel AI Gateway key when configured (unless test env forces AI off)."""
        env_vercel = os.getenv("VERCEL_AI_GATEWAY") or os.getenv("AI_GATEWAY_API_KEY")
        if os.getenv("OPENAI_API_KEY") == "" and not (env_vercel and env_vercel.strip()):
            return None
        raw = (
            env_vercel
            if env_vercel is not None
            else (self.vercel_ai_gateway or self.ai_gateway_api_key)
        )
        return self._clean_secret(raw)

    def configured_openai_key(self) -> str | None:
        """Return the configured OpenAI key unless unset or a placeholder value."""
        env_key = os.getenv("OPENAI_API_KEY")
        raw = env_key if env_key is not None else self.openai_api_key
        return self._clean_secret(raw)

    def configured_openai_model(self) -> str:
        """Return the configured OpenAI model name."""
        return (os.getenv("OPENAI_MODEL") or self.openai_model).strip().strip('"').strip("'")

    def configured_ai_target(self) -> tuple[str, str | None, str | None, str]:
        """Resolve active AI provider as (provider, api_key, base_url, model)."""
        vercel_key = self.configured_vercel_gateway_key()
        if vercel_key:
            base_url = (
                os.getenv("VERCEL_AI_GATEWAY_BASE_URL") or self.vercel_ai_gateway_base_url
            ).strip()
            model = (
                (os.getenv("VERCEL_AI_GATEWAY_MODEL") or self.vercel_ai_gateway_model)
                .strip()
                .strip('"')
                .strip("'")
            )
            return ("vercel-ai-gateway", vercel_key, base_url, model)

        return ("openai", self.configured_openai_key(), None, self.configured_openai_model())


@lru_cache(maxsize=4)
def _load_settings(_env_signature: tuple[int, int] | None) -> Settings:
    return Settings()


def get_settings() -> Settings:
    """Return cached application settings, reloading automatically when backend/.env changes."""
    try:
        stat = ENV_FILE.stat()
        signature: tuple[int, int] | None = (stat.st_mtime_ns, stat.st_size)
    except OSError:
        signature = None
    return _load_settings(signature)
