from fastapi import APIRouter, Depends, status

from app.core.deps import DB
from app.core.rate_limit import hit, limit_by_ip
from app.schemas.auth import (
    AuthOut,
    ForgotPasswordIn,
    ForgotPasswordOut,
    LoginIn,
    RefreshIn,
    RegisterIn,
    ResetPasswordIn,
    TokenPair,
)
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=AuthOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(limit_by_ip("register", 20, 3600))],
)
async def register(data: RegisterIn, db: DB):
    return await auth.register(db, data)


@router.post(
    "/login", response_model=AuthOut, dependencies=[Depends(limit_by_ip("login", 20, 300))]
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
