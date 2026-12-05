from functools import lru_cache

from pydantic import PrivateAttr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-troque-este-segredo-em-producao-0000"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "CombatePoint API"
    environment: str = "development"

    database_url: str = "postgresql+asyncpg://combatspot:combatspot@localhost:5432/combatspot"

    jwt_secret: str = DEV_JWT_SECRET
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

    # URL pública desta API (usada pelo storage local para montar o link de envio e
    # de exibição das fotos). Em produção, se ficar vazia ou com um valor de exemplo,
    # é montada a partir do API_DOMAIN (o mesmo domínio que o Caddy atende).
    public_base_url: str = "http://localhost:8000"
    api_domain: str | None = None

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
    # Só para desenvolvimento: devolve o código (de senha e de confirmação de e-mail)
    # na resposta da API. Nunca ligue em produção.
    password_reset_debug: bool = False

    # Confirmação do e-mail no cadastro por código de 6 dígitos
    email_verification_ttl_minutes: int = 15
    email_verification_max_attempts: int = 5
    email_verification_resend_seconds: int = 60

    # E-mail por webhook HTTPS (porta 443), por exemplo Google Apps Script. Tem
    # prioridade sobre o SMTP: use quando a VPS bloqueia a porta 587.
    email_webhook_url: str | None = None
    email_webhook_secret: str | None = None

    # E-mail (SMTP). Sem webhook nem SMTP_HOST, o e-mail é escrito no log (fora de produção).
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_starttls: bool = True
    mail_from: str = "CombatePoint <nao-responda@combatepoint.app>"

    # Notificações
    expo_push_url: str = "https://exp.host/--/api/v2/push/send"
    expo_access_token: str | None = None
    reminder_hours_before: int = 2
    max_notification_areas: int = 5

    # Limite de tentativas por IP/usuário (memória do processo; a API roda em 1 processo)
    rate_limit_enabled: bool = True

    # Monitoramento de erros (opcional): com SENTRY_DSN, exceções vão para o Sentry
    sentry_dsn: str | None = None
    sentry_traces_sample_rate: float = 0.0

    # Versão dos Termos de Uso e da Política de Privacidade aceitos no cadastro
    terms_version: str = "2026-12-05"
    # Contato do encarregado de dados (LGPD art. 41), mostrado na política
    privacy_contact_email: str = "privacidade@combatepoint.app"
    # Quem é o controlador dos dados (nome/razão social e CPF/CNPJ), exigido pela LGPD art. 9º
    legal_controller: str = "CombatePoint"
    # Nome do encarregado (ou de quem responde pelos dados), LGPD art. 41, § 1º
    privacy_officer_name: str | None = None
    # Caixa que recebe o aviso de cada denúncia; vazio = PRIVACY_CONTACT_EMAIL
    moderation_email: str | None = None
    # Empresa da VPS que hospeda API, banco e fotos locais (listada na Política)
    hosting_provider: str | None = None

    # Observabilidade: requisições mais lentas que isso vão para o log como warning
    slow_request_ms: int = 2000

    # Avisos de configuração corrigida na subida (o log ainda não existe aqui)
    _config_warnings: list[str] = PrivateAttr(default_factory=list)

    @property
    def config_warnings(self) -> list[str]:
        return self._config_warnings

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in ("production", "prod")

    @model_validator(mode="after")
    def _guard_production(self):
        """Em produção a API não sobe com segredo de desenvolvimento ou modo debug."""
        if not self.is_production:
            return self
        if self.jwt_secret == DEV_JWT_SECRET or len(self.jwt_secret) < 32:
            raise ValueError("JWT_SECRET de produção precisa ser aleatório e ter 32+ caracteres")
        if self.password_reset_debug:
            raise ValueError("PASSWORD_RESET_DEBUG não pode ficar ligado em produção")
        self._fix_public_urls()
        return self

    def _fix_public_urls(self) -> None:
        """O app usa estas URLs para enviar e mostrar fotos: um domínio de exemplo
        (api.seudominio.com.br) ou localhost faz o upload falhar no celular."""
        if is_placeholder_url(self.public_base_url):
            domain = (self.api_domain or "").strip().strip("/")
            domain = domain.removeprefix("https://").removeprefix("http://")
            if not domain or is_placeholder_url(domain):
                raise ValueError(
                    "PUBLIC_BASE_URL de produção está vazia ou com valor de exemplo "
                    f"({self.public_base_url!r}) e não há API_DOMAIN válido para usar no lugar. "
                    "Defina PUBLIC_BASE_URL=https://<seu domínio> no backend/.env.prod"
                )
            self._config_warnings.append(
                f"PUBLIC_BASE_URL {self.public_base_url!r} é um valor de exemplo; "
                f"usando https://{domain} (do API_DOMAIN). Corrija o backend/.env.prod."
            )
            self.public_base_url = f"https://{domain}"
        if self.s3_public_base_url and is_placeholder_url(self.s3_public_base_url):
            raise ValueError(
                f"S3_PUBLIC_BASE_URL está com valor de exemplo ({self.s3_public_base_url!r}). "
                "Use o domínio real do bucket ou deixe vazio (URLs assinadas)."
            )


PLACEHOLDER_HOSTS = ("seudominio", "seuprovedor", "example.com", "localhost", "127.0.0.1")


def is_placeholder_url(url: str | None) -> bool:
    """URL vazia ou de exemplo, que nenhum celular consegue acessar."""
    value = (url or "").strip().lower()
    return not value or any(host in value for host in PLACEHOLDER_HOSTS)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
