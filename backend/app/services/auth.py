import hashlib
import hmac
import logging
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import delete, exists, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import (
    create_access_token,
    hash_password,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)
from app.models import (
    AthleteProfile,
    ConsentRecord,
    EmailVerificationCode,
    Gym,
    PasswordResetCode,
    RefreshToken,
    User,
)
from app.models.enums import UserRole
from app.schemas.auth import (
    ADULT_REQUIRED,
    GUARDIAN_NAME_REQUIRED,
    AcceptTermsIn,
    AuthOut,
    ChangeEmailIn,
    ForgotPasswordIn,
    ForgotPasswordOut,
    HomeGymIn,
    LoginIn,
    RegisterIn,
    RegisterOut,
    ResendVerificationIn,
    ResendVerificationOut,
    ResetPasswordIn,
    TokenPair,
    UserOut,
    VerifyEmailIn,
    guardian_name_ok,
    is_child,
    is_minor,
)
from app.services import athletes, grading, gyms
from app.services.mailer import send_email, text_to_html

log = logging.getLogger("combatspot.auth")

_DUMMY_HASH = hash_password("combatepoint-senha-inexistente")

EMAIL_NOT_VERIFIED_CODE = "email_not_verified"
EMAIL_NOT_VERIFIED = "Confirme seu e-mail para entrar. Digite o código de 6 dígitos que enviamos."


async def profile_completed(db: AsyncSession, user: User) -> bool:
    if user.role == UserRole.ATHLETE:
        stmt = select(exists().where(AthleteProfile.user_id == user.id))
    else:
        stmt = select(exists().where(Gym.owner_user_id == user.id))
    return bool(await db.scalar(stmt))


async def _has_consent(db: AsyncSession, user: User, kind: str) -> bool:
    stmt = select(exists().where(ConsentRecord.user_id == user.id, ConsentRecord.kind == kind))
    return bool(await db.scalar(stmt))


async def consent_requirement(db: AsyncSession, user: User) -> str:
    """O que falta, além dos Termos, para esta conta aceitar a versão atual."""
    if user.role != UserRole.ATHLETE:
        return "none" if await _has_consent(db, user, "adult") else "adult"
    birth = await db.scalar(
        select(AthleteProfile.birth_date).where(AthleteProfile.user_id == user.id)
    )
    if is_child(birth):
        stmt = select(
            exists().where(
                ConsentRecord.user_id == user.id,
                ConsentRecord.kind == "guardian",
                ConsentRecord.detail.is_not(None),
            )
        )
        if not await db.scalar(stmt):
            return "child_guardian"
    if is_minor(birth) and user.guardian_consent_at is None:
        return "guardian"
    return "none"


def record_consent(
    db: AsyncSession,
    user: User,
    kind: str,
    now: datetime,
    ip: str | None,
    *,
    version: str | None = None,
    detail: str | None = None,
) -> None:
    """Grava um aceite no histórico (nunca sobrescreve os anteriores)."""
    db.add(
        ConsentRecord(
            user_id=user.id, kind=kind, version=version, accepted_at=now, ip=ip, detail=detail
        )
    )


async def user_out(db: AsyncSession, user: User) -> UserOut:
    home_gym_name = user.home_gym_name
    if user.home_gym_id is not None:
        home_gym_name = await db.scalar(select(Gym.name).where(Gym.id == user.home_gym_id))
    pending = user.terms_version != settings.terms_version
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        profile_completed=await profile_completed(db, user),
        home_gym_id=user.home_gym_id,
        home_gym_name=home_gym_name,
        terms_pending=pending,
        consent_requirement=await consent_requirement(db, user) if pending else "none",
    )


async def _check_gym_exists(db: AsyncSession, gym_id) -> None:
    if not await db.scalar(select(exists().where(Gym.id == gym_id))):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Academia não encontrada")


async def set_home_gym(db: AsyncSession, user: User, data: HomeGymIn) -> UserOut:
    if data.home_gym_id is not None:
        await _check_gym_exists(db, data.home_gym_id)
    user.home_gym_id = data.home_gym_id
    user.home_gym_name = None if data.home_gym_id else data.home_gym_name
    await db.commit()
    return await user_out(db, user)


async def accept_terms(
    db: AsyncSession, user: User, data: AcceptTermsIn, ip: str | None = None
) -> UserOut:
    """Contas antigas (ou após nova versão dos Termos) aceitam aqui."""

    def refuse(msg: str) -> HTTPException:
        return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, msg)

    if not data.accept_terms:
        raise refuse("Aceite os Termos de Uso e a Política de Privacidade")
    now = datetime.now(UTC)
    need = await consent_requirement(db, user)
    if need == "adult":
        if not data.adult_declaration:
            raise refuse(ADULT_REQUIRED)
        record_consent(db, user, "adult", now, ip)
    elif need == "child_guardian":
        if not data.guardian_consent or not guardian_name_ok(data.guardian_name):
            raise refuse(GUARDIAN_NAME_REQUIRED)
    elif need == "guardian" and not data.guardian_consent:
        raise refuse("Menores de 18 anos precisam da autorização do responsável legal")
    if need in ("guardian", "child_guardian"):
        user.guardian_consent_at = now
        detail = data.guardian_name if need == "child_guardian" else None
        record_consent(db, user, "guardian", now, ip, detail=detail)
    user.terms_version = settings.terms_version
    user.terms_accepted_at = now
    record_consent(db, user, "terms", now, ip, version=settings.terms_version)
    await db.commit()
    return await user_out(db, user)


async def _issue_tokens(db: AsyncSession, user: User) -> TokenPair:
    raw, digest = new_refresh_token()
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=digest,
            expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_ttl_days),
        )
    )
    return TokenPair(
        access_token=create_access_token(user.id, user.role.value),
        refresh_token=raw,
        expires_in=settings.access_token_ttl_minutes * 60,
    )


async def register(db: AsyncSession, data: RegisterIn, ip: str | None = None) -> RegisterOut:
    taken = await db.scalar(select(exists().where(User.email == data.email)))
    if taken:
        raise HTTPException(status.HTTP_409_CONFLICT, "E-mail já cadastrado")
    if data.home_gym_id is not None:
        await _check_gym_exists(db, data.home_gym_id)
    if data.modalities:
        await grading.validate_modalities(db, data.modalities, data.birth_date)
    user = User(
        email=data.email,
        full_name=data.full_name,
        password_hash=hash_password(data.password),
        role=data.role,
        home_gym_id=data.home_gym_id,
        home_gym_name=data.home_gym_name,
        terms_version=settings.terms_version,
        terms_accepted_at=datetime.now(UTC),
        guardian_consent_at=datetime.now(UTC) if data.guardian_consent else None,
    )
    db.add(user)
    await db.flush()
    # Prova do aceite (LGPD art. 8º, § 2º): versão, data/hora e IP, um registro por aceite
    now = user.terms_accepted_at
    record_consent(db, user, "terms", now, ip, version=settings.terms_version)
    if data.guardian_consent:
        record_consent(db, user, "guardian", now, ip, detail=data.guardian_name)
    if data.adult_declaration:
        record_consent(db, user, "adult", now, ip)
    if data.gym is not None:
        # Conta e academia nascem juntas: se a academia falhar, nada é gravado
        await gyms.create_gym(db, user, data.gym, commit=False)
    elif data.modalities:
        # Atleta: o perfil nasce no cadastro (nome, nascimento, sexo e graduação)
        db.add(
            AthleteProfile(
                user_id=user.id,
                full_name=data.full_name,
                birth_date=data.birth_date,
                sex=data.sex,
                modalities=athletes.modality_rows(data.modalities),
            )
        )
    await db.commit()
    # A sessão só sai depois de confirmar o e-mail com o código
    return await _start_verification(
        db,
        user,
        f"Enviamos um código de 6 dígitos para {user.email}. Digite-o para ativar a conta.",
    )


async def login(db: AsyncSession, data: LoginIn) -> AuthOut:
    user = await db.scalar(select(User).where(User.email == data.email))
    # Sem conta, confere contra um hash falso: o tempo de resposta não revela o e-mail
    ok = verify_password(data.password, user.password_hash if user else _DUMMY_HASH)
    if user is None or not ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha inválidos")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Conta desativada")
    if not user.email_verified:
        # Senha certa, mas e-mail não confirmado: o app abre a tela do código
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            EMAIL_NOT_VERIFIED,
            headers={"X-Error-Code": EMAIL_NOT_VERIFIED_CODE},
        )
    user.last_login_at = datetime.now(UTC)
    tokens = await _issue_tokens(db, user)
    await db.commit()
    return AuthOut(**tokens.model_dump(), user=await user_out(db, user))


async def refresh(db: AsyncSession, raw_token: str) -> TokenPair:
    """Rotaciona o refresh token. Reuso de um token já revogado derruba todas as sessões."""
    invalid = HTTPException(status.HTTP_401_UNAUTHORIZED, "Refresh token inválido")
    token = await db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw_token))
    )
    if token is None:
        raise invalid
    now = datetime.now(UTC)
    if token.revoked_at is not None:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == token.user_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        await db.commit()
        raise invalid
    if token.expires_at <= now:
        raise invalid
    user = await db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise invalid
    token.revoked_at = now
    pair = await _issue_tokens(db, user)
    await db.commit()
    return pair


async def logout(db: AsyncSession, raw_token: str) -> None:
    await db.execute(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_refresh_token(raw_token),
            RefreshToken.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(UTC))
    )
    await db.commit()


FORGOT_DETAIL = (
    "Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos para redefinir a senha."
)
INVALID_CODE = "Código inválido ou expirado. Peça um novo código."


def _code_hash(user_id, code: str) -> str:
    """HMAC do código com o segredo da API: o banco nunca guarda o código em claro."""
    key = settings.jwt_secret.encode()
    return hmac.new(key, f"{user_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _code_email(name: str | None, intro: str, code: str, minutes: int, footer: str):
    """Texto e HTML do e-mail com o código de 6 dígitos em destaque."""
    first = name.split()[0] if name else ""
    hello = f"Olá{', ' + first if first else ''}!"
    text = f"{hello}\n\n{intro} {code}. Ele vale por {minutes} minutos.\n\n{footer}"
    html_body = text_to_html(f"{hello}\n\n{intro}").replace(
        "</div>",
        '<p style="font-size:30px;font-weight:bold;letter-spacing:6px;margin:16px 0">'
        f"{code}</p><p>Ele vale por {minutes} minutos.</p>"
        f'<p style="color:#5F6F72">{footer}</p></div>',
    )
    return text, html_body


async def forgot_password(db: AsyncSession, data: ForgotPasswordIn) -> ForgotPasswordOut:
    """Gera um código de 6 dígitos e manda por e-mail. Responde igual exista ou não a conta."""
    out = ForgotPasswordOut(detail=FORGOT_DETAIL)
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not user.is_active:
        return out
    now = datetime.now(UTC)
    last = await db.scalar(
        select(PasswordResetCode)
        .where(PasswordResetCode.user_id == user.id)
        .order_by(PasswordResetCode.created_at.desc())
        .limit(1)
    )
    if (
        last is not None
        and (now - last.created_at).total_seconds() < settings.password_reset_resend_seconds
    ):
        return out  # evita spam: um código por minuto
    # Um código novo invalida os anteriores
    await db.execute(
        update(PasswordResetCode)
        .where(PasswordResetCode.user_id == user.id, PasswordResetCode.used_at.is_(None))
        .values(used_at=now)
    )
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        PasswordResetCode(
            user_id=user.id,
            code_hash=_code_hash(user.id, code),
            expires_at=now + timedelta(minutes=settings.password_reset_ttl_minutes),
        )
    )
    await db.commit()
    text, html_body = _code_email(
        user.full_name,
        "Seu código para redefinir a senha é",
        code,
        settings.password_reset_ttl_minutes,
        "Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.",
    )
    sent = await send_email(
        user.email, "Seu código para redefinir a senha do CombatePoint", text, html_body
    )
    if not sent:
        # Sem e-mail, o código não vale e não conta para a espera de 1 minuto
        await db.execute(
            delete(PasswordResetCode).where(
                PasswordResetCode.user_id == user.id, PasswordResetCode.used_at.is_(None)
            )
        )
        await db.commit()
    if settings.password_reset_debug:
        out.debug_code = code
    return out


async def reset_password(db: AsyncSession, data: ResetPasswordIn) -> AuthOut:
    """Troca a senha com o código, derruba as outras sessões e já entra na conta."""
    invalid = HTTPException(status.HTTP_400_BAD_REQUEST, INVALID_CODE)
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not user.is_active:
        raise invalid
    now = datetime.now(UTC)
    reset = await db.scalar(
        select(PasswordResetCode)
        .where(
            PasswordResetCode.user_id == user.id,
            PasswordResetCode.used_at.is_(None),
            PasswordResetCode.expires_at > now,
        )
        .order_by(PasswordResetCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if reset is None or reset.attempts >= settings.password_reset_max_attempts:
        raise invalid
    if not hmac.compare_digest(reset.code_hash, _code_hash(user.id, data.code)):
        reset.attempts += 1
        await db.commit()
        raise invalid
    reset.used_at = now
    # Quem recebeu o código no e-mail provou que o e-mail é dele
    user.email_verified = True
    user.password_hash = hash_password(data.new_password)
    user.last_login_at = now
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    tokens = await _issue_tokens(db, user)
    await db.commit()
    return AuthOut(**tokens.model_dump(), user=await user_out(db, user))


# --- Confirmação de e-mail ----------------------------------------------------

RESEND_DETAIL = "Se houver uma conta aguardando confirmação, enviamos um código novo por e-mail."


async def _last_verification(db: AsyncSession, user: User) -> EmailVerificationCode | None:
    return await db.scalar(
        select(EmailVerificationCode)
        .where(EmailVerificationCode.user_id == user.id)
        .order_by(EmailVerificationCode.created_at.desc())
        .limit(1)
    )


def _cooldown_left(last: EmailVerificationCode | None, now: datetime) -> int:
    if last is None:
        return 0
    elapsed = (now - last.created_at).total_seconds()
    return max(0, int(settings.email_verification_resend_seconds - elapsed + 0.999))


async def _send_verification_code(db: AsyncSession, user: User) -> tuple[str, bool]:
    """Gera um código novo (invalida os anteriores), grava só o HMAC e manda por e-mail.

    Devolve o código e se o e-mail saiu. Se não saiu, o código é descartado para a
    pessoa poder pedir outro na hora (sem esperar 1 minuto).
    """
    now = datetime.now(UTC)
    await db.execute(
        update(EmailVerificationCode)
        .where(EmailVerificationCode.user_id == user.id, EmailVerificationCode.used_at.is_(None))
        .values(used_at=now)
    )
    code = f"{secrets.randbelow(1_000_000):06d}"
    row = EmailVerificationCode(
        user_id=user.id,
        code_hash=_code_hash(user.id, code),
        expires_at=now + timedelta(minutes=settings.email_verification_ttl_minutes),
    )
    db.add(row)
    await db.commit()
    text, html_body = _code_email(
        user.full_name,
        "Seu código de confirmação do CombatePoint é",
        code,
        settings.email_verification_ttl_minutes,
        "Se você não criou uma conta no CombatePoint, ignore este e-mail.",
    )
    sent = await send_email(
        user.email, "Seu código para confirmar o e-mail no CombatePoint", text, html_body
    )
    if not sent:
        await db.execute(delete(EmailVerificationCode).where(EmailVerificationCode.id == row.id))
        await db.commit()
    return code, sent


async def _start_verification(db: AsyncSession, user: User, detail: str) -> RegisterOut:
    """Manda o código e monta a resposta do cadastro. Falha no e-mail não vira erro 500:
    a conta já existe, então o app abre a tela do código e a pessoa toca em Reenviar."""
    code: str | None = None
    sent = False
    try:
        code, sent = await _send_verification_code(db, user)
    except Exception:  # noqa: BLE001
        log.exception("Falha ao gerar/enviar o código de confirmação")
        await db.rollback()
    if not sent:
        detail = (
            "Sua conta foi criada, mas não conseguimos enviar o código agora. "
            "Toque em Reenviar código."
        )
    return RegisterOut(
        detail=detail,
        email=user.email,
        resend_in_seconds=settings.email_verification_resend_seconds if sent else 0,
        user=await user_out(db, user),
        debug_code=code if sent and settings.password_reset_debug else None,
    )


async def resend_verification(
    db: AsyncSession, data: ResendVerificationIn
) -> ResendVerificationOut:
    """Manda um código novo, no máximo um por minuto. Não revela se a conta existe."""
    wait = settings.email_verification_resend_seconds
    out = ResendVerificationOut(detail=RESEND_DETAIL, resend_in_seconds=wait)
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not user.is_active or user.email_verified:
        return out
    left = _cooldown_left(await _last_verification(db, user), datetime.now(UTC))
    if left > 0:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Aguarde {left} s para pedir outro código.",
            headers={"Retry-After": str(left)},
        )
    code, sent = await _send_verification_code(db, user)
    if not sent:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Não conseguimos enviar o e-mail agora. Tente de novo em instantes.",
        )
    if settings.password_reset_debug:
        out.debug_code = code
    return out


async def verify_email(db: AsyncSession, data: VerifyEmailIn) -> AuthOut:
    """Confere o código, marca o e-mail como confirmado e já entra na conta."""
    invalid = HTTPException(status.HTTP_400_BAD_REQUEST, INVALID_CODE)
    user = await db.scalar(select(User).where(User.email == data.email))
    if user is None or not user.is_active or user.email_verified:
        raise invalid
    now = datetime.now(UTC)
    pending = await db.scalar(
        select(EmailVerificationCode)
        .where(
            EmailVerificationCode.user_id == user.id,
            EmailVerificationCode.used_at.is_(None),
            EmailVerificationCode.expires_at > now,
        )
        .order_by(EmailVerificationCode.created_at.desc())
        .limit(1)
        .with_for_update()
    )
    if pending is None or pending.attempts >= settings.email_verification_max_attempts:
        raise invalid
    if not hmac.compare_digest(pending.code_hash, _code_hash(user.id, data.code)):
        pending.attempts += 1
        await db.commit()
        raise invalid
    pending.used_at = now
    user.email_verified = True
    user.last_login_at = now
    tokens = await _issue_tokens(db, user)
    await db.commit()
    return AuthOut(**tokens.model_dump(), user=await user_out(db, user))


async def change_email(db: AsyncSession, data: ChangeEmailIn) -> RegisterOut:
    """Corrige o e-mail de uma conta ainda não confirmada e manda o código para o novo."""
    user = await db.scalar(select(User).where(User.email == data.email))
    ok = verify_password(data.password, user.password_hash if user else _DUMMY_HASH)
    if user is None or not ok or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "E-mail ou senha inválidos")
    if user.email_verified:
        raise HTTPException(status.HTTP_409_CONFLICT, "Este e-mail já foi confirmado")
    if data.new_email.lower() != user.email.lower():
        taken = await db.scalar(select(exists().where(User.email == data.new_email)))
        if taken:
            raise HTTPException(status.HTTP_409_CONFLICT, "E-mail já cadastrado")
        user.email = data.new_email
        await db.commit()
    return await _start_verification(
        db, user, f"Enviamos um código de 6 dígitos para {user.email}."
    )
