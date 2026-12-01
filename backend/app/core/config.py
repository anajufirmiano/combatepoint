from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "CombatSpot API"
    environment: str = "development"

    database_url: str = "postgresql+asyncpg://combatspot:combatspot@localhost:5432/combatspot"

    jwt_secret: str = "dev-only-troque-este-segredo-em-producao-0000"
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_days: int = 30

    default_timezone: str = "America/Sao_Paulo"
    occurrence_horizon_days: int = 60
    max_search_radius_km: float = 100.0
    default_search_days: int = 14
    enable_scheduler: bool = False

    checkin_radius_m: int = 300
    checkin_opens_minutes_before: int = 30

    # Armazenamento de fotos (usado a partir da Fase 2)
    storage_backend: str = "local"  # local | s3
    s3_endpoint_url: str | None = None
    s3_bucket: str = "combatspot"
    s3_access_key: str | None = None
    s3_secret_key: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
