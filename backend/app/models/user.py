import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import CITEXT
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, CreatedAtMixin, TimestampMixin, UUIDPkMixin, pg_enum
from app.models.enums import DevicePlatform, UserRole


class User(UUIDPkMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(CITEXT, unique=True, nullable=False)
    # Nome informado no cadastro (contas antigas não têm)
    full_name: Mapped[str | None] = mapped_column(Text)
    # Atleta: academia que frequenta (cadastrada no app) ou só o nome digitado
    home_gym_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("gyms.id", ondelete="SET NULL", use_alter=True), index=True
    )
    home_gym_name: Mapped[str | None] = mapped_column(Text)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[UserRole] = mapped_column(pg_enum(UserRole, "user_role"), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Confirmação do e-mail por código de 6 dígitos: sem ela o login não libera sessão
    email_verified: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    # LGPD: prova do aceite dos Termos/Política (versão e quando) e, para menores
    # de 18, de que o responsável legal autorizou o cadastro (art. 14).
    terms_version: Mapped[str | None] = mapped_column(Text)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    guardian_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    athlete_profile: Mapped["AthleteProfile | None"] = relationship(  # noqa: F821
        back_populates="user", uselist=False, lazy="raise"
    )
    gyms: Mapped[list["Gym"]] = relationship(  # noqa: F821
        back_populates="owner", lazy="raise", foreign_keys="Gym.owner_user_id"
    )


class RefreshToken(UUIDPkMixin, CreatedAtMixin, Base):
    __tablename__ = "refresh_tokens"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PasswordResetCode(UUIDPkMixin, CreatedAtMixin, Base):
    """Código de 6 dígitos para redefinir a senha. Guardamos só o HMAC do código."""

    __tablename__ = "password_reset_codes"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)


class EmailVerificationCode(UUIDPkMixin, CreatedAtMixin, Base):
    """Código de 6 dígitos para confirmar o e-mail do cadastro. Guardamos só o HMAC."""

    __tablename__ = "email_verification_codes"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)


class PushDevice(UUIDPkMixin, CreatedAtMixin, Base):
    __tablename__ = "push_devices"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    expo_push_token: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    platform: Mapped[DevicePlatform] = mapped_column(
        pg_enum(DevicePlatform, "device_platform"), nullable=False
    )
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ConsentRecord(UUIDPkMixin, CreatedAtMixin, Base):
    """Histórico de aceites (LGPD art. 8º, § 2º: o controlador prova o consentimento).

    Cada aceite vira uma linha nova e nunca é sobrescrito: Termos/Política (com a
    versão), autorização do responsável legal de menor (com o nome do responsável,
    quando é criança) e a declaração de maioridade de quem cadastra uma academia.
    O IP serve só como prova do aceite e sai junto quando a conta é excluída.
    """

    __tablename__ = "consent_records"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # terms | guardian | adult
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    version: Mapped[str | None] = mapped_column(Text)
    accepted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ip: Mapped[str | None] = mapped_column(String(64))
    # Ex.: nome do responsável legal que autorizou o cadastro de uma criança
    detail: Mapped[str | None] = mapped_column(Text)
