from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "CombatePoint API"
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

    # URL pública desta API (usada pelo storage local para montar links)
    public_base_url: str = "http://localhost:8000"

    # Armazenamento de fotos
    storage_backend: str = "local"  # local | s3 (S3, Cloudflare R2 ou MinIO)
    local_storage_dir: str = "var/uploads"
    s3_endpoint_url: str | None = None
    s3_region: str = "auto"
    s3_bucket: str = "combatspot"
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    s3_public_base_url: str | None = None  # CDN/domínio público do bucket; vazio = URL assinada
    upload_url_ttl_seconds: int = 900
    max_upload_bytes: int = 10 * 1024 * 1024
    # Mural do treino: cada pessoa (atleta com check-in ou academia) posta até N fotos
    max_photos_per_user_per_occurrence: int = 3

    # Redefinição de senha por código enviado por e-mail
    password_reset_ttl_minutes: int = 30
    password_reset_max_attempts: int = 5
    password_reset_resend_seconds: int = 60
    # Só para desenvolvimento: devolve o código na resposta (nunca ligue em produção)
    password_reset_debug: bool = False

    # E-mail (SMTP). Sem SMTP_HOST, o e-mail é escrito no log da API.
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_starttls: bool = True
    mail_from: str = "CombatePoint <nao-responda@combatepoint.app>"

    # Aviso de novos cadastros no Telegram (opcional; vazio = desligado)
    telegram_bot_token: str | None = None
    telegram_admin_chat_id: str | None = None
    telegram_timeout_seconds: float = 5.0

    # Notificações
    expo_push_url: str = "https://exp.host/--/api/v2/push/send"
    expo_access_token: str | None = None
    reminder_hours_before: int = 2
    max_notification_areas: int = 5


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
