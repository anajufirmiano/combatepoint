from fastapi import APIRouter, Depends, Request, status

from app.core.deps import DB
from app.core.rate_limit import client_ip, hit, limit_by_ip
from app.schemas.auth import (
    AuthOut,
    ChangeEmailIn,
    ForgotPasswordIn,
    ForgotPasswordOut,
    LoginIn,
    RefreshIn,
    RegisterIn,
    RegisterOut,
    ResendVerificationIn,
    ResendVerificationOut,
    ResetPasswordIn,
    TokenPair,
    VerifyEmailIn,
)
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=RegisterOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_by_ip("register", 20, 3600))],
)
async def register(data: RegisterIn, db: DB, request: Request):
    """Cria a conta e envia um código de 6 dígitos para o e-mail. Os tokens saem no
    `/auth/verify-email`. O aceite dos Termos fica no histórico com versão, data e IP."""
    return await auth.register(db, data, client_ip(request))


@router.post(
    "/login",
    response_model=AuthOut,
    dependencies=[Depends(limit_by_ip("login", 20, 300))],
    responses={
        403: {
            "description": "Conta desativada ou e-mail não confirmado (cabeçalho "
            "`X-Error-Code: email_not_verified`: o app abre a tela do código)"
        }
    },
)
async def login(data: LoginIn, db: DB):
    hit(f"login:email:{data.email.lower()}", 10, 900)
    return await auth.login(db, data)


@router.post(
    "/refresh", response_model=TokenPair, dependencies=[Depends(limit_by_ip("refresh", 60, 60))]
)
async def refresh(data: RefreshIn, db: DB):
    return await auth.refresh(db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(data: RefreshIn, db: DB):
    await auth.logout(db, data.refresh_token)


@router.post(
    "/password/forgot",
    response_model=ForgotPasswordOut,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(limit_by_ip("forgot", 10, 900))],
)
async def forgot_password(data: ForgotPasswordIn, db: DB):
    """Envia um código de 6 dígitos por e-mail. Responde igual exista ou não a conta."""
    hit(f"forgot:email:{data.email.lower()}", 5, 3600)
    return await auth.forgot_password(db, data)


@router.post(
    "/password/reset",
    response_model=AuthOut,
    dependencies=[Depends(limit_by_ip("reset", 20, 900))],
)
async def reset_password(data: ResetPasswordIn, db: DB):
    """Define a nova senha com o código recebido e devolve uma sessão nova."""
    hit(f"reset:email:{data.email.lower()}", 15, 3600)
    return await auth.reset_password(db, data)


@router.post(
    "/verify-email",
    response_model=AuthOut,
    dependencies=[Depends(limit_by_ip("verify", 20, 900))],
)
async def verify_email(data: VerifyEmailIn, db: DB):
    """Confirma o e-mail com o código de 6 dígitos e devolve a sessão."""
    hit(f"verify:email:{data.email.lower()}", 15, 3600)
    return await auth.verify_email(db, data)


@router.post(
    "/resend-verification",
    response_model=ResendVerificationOut,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(limit_by_ip("resend", 10, 900))],
)
async def resend_verification(data: ResendVerificationIn, db: DB):
    """Manda um código novo (um por minuto; 429 com Retry-After antes disso)."""
    hit(f"resend:email:{data.email.lower()}", 6, 3600)
    return await auth.resend_verification(db, data)


@router.post(
    "/change-email",
    response_model=RegisterOut,
    dependencies=[Depends(limit_by_ip("change_email", 10, 900))],
)
async def change_email(data: ChangeEmailIn, db: DB):
    """Corrige o e-mail de uma conta ainda não confirmada e manda o código para o novo."""
    hit(f"change_email:email:{data.email.lower()}", 5, 3600)
    return await auth.change_email(db, data)
