from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

NON_LIBPQ_PARAMS = frozenset(
    {
        "pgbouncer",
        "schema",
        "connection_limit",
        "pool_timeout",
        "socket",
        "socket_timeout",
        "engine_type",
    }
)


def normalize_dsn(dsn: str | None) -> str | None:
    if not dsn:
        return dsn
    parts = urlsplit(dsn)
    if parts.scheme not in ("postgres", "postgresql"):
        return dsn
    query = urlencode(
        [
            (key, value)
            for key, value in parse_qsl(parts.query, keep_blank_values=True)
            if key not in NON_LIBPQ_PARAMS
        ]
    )
    return urlunsplit((parts.scheme, parts.netloc, parts.path, query, parts.fragment))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        validate_by_name=True,
    )

    database_url: str = "postgresql://postgres:postgres@localhost:5433/blueprint"
    redis_url: str = "redis://localhost:6379/0"
    celery_task_always_eager: bool = False

    omni_route_base_url: str = Field(
        default="https://omniroute.example.com/v1",
        validation_alias=AliasChoices("OMNIROUTE_BASE_URL", "OMNI_ROUTE_BASE_URL"),
    )
    omni_route_api_key: str = Field(
        default="YOUR_OMNIROUTE_API_KEY",
        validation_alias=AliasChoices("OMNIROUTE_API_KEY", "OMNI_ROUTE_API_KEY"),
    )
    omni_route_deepseek_model: str = Field(
        default="deepseek-chat",
        validation_alias=AliasChoices("OMNIROUTE_DEEPSEEK_MODEL", "OMNI_ROUTE_DEEPSEEK_MODEL"),
    )
    omni_route_zai_model: str = Field(
        default="glm-4-plus",
        validation_alias=AliasChoices("OMNIROUTE_ZAI_MODEL", "OMNI_ROUTE_ZAI_MODEL"),
    )
    llm_timeout_seconds: float = Field(
        default=60.0,
        validation_alias=AliasChoices("LLM_TIMEOUT_SECONDS", "OMNIROUTE_TIMEOUT_SECONDS"),
    )

    agent_publish_endpoint: str | None = None

    agent_database_url: str | None = None
    agent_public_base_url: str = "http://localhost:8100"

    agent_jwt_issuer: str = "https://agents.blueprint.local"
    agent_jwt_audience: str = "blueprint-agent-gateway"
    agent_jwt_leeway_seconds: int = 60
    agent_jwks_path: str | None = None
    agent_pinned_pem_dir: str | None = None

    @field_validator("database_url", "agent_database_url", mode="before")
    @classmethod
    def _strip_non_libpq_params(cls, value: str | None) -> str | None:
        return normalize_dsn(value)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
