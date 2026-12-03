from fastapi import APIRouter, BackgroundTasks, status

from app.core.deps import DB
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
from app.services import auth, telegram

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
async def register(data: RegisterIn, db: DB, background: BackgroundTasks):
    out = await auth.register(db, data)
    if telegram.enabled():
        # Depois da resposta: o cadastro não espera o Telegram
        city = data.gym.city if data.gym else None
        state = data.gym.state.upper() if data.gym else None
        background.add_task(telegram.notify_signup, data.role, data.full_name, city, state)
    return out


@router.post("/login", response_model=AuthOut)
async def login(data: LoginIn, db: DB):
    return await auth.login(db, data)


@router.post("/refresh", response_model=TokenPair)
async def refresh(data: RefreshIn, db: DB):
    return await auth.refresh(db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(data: RefreshIn, db: DB):
    await auth.logout(db, data.refresh_token)


@router.post(
    "/password/forgot", response_model=ForgotPasswordOut, status_code=status.HTTP_202_ACCEPTED
)
async def forgot_password(data: ForgotPasswordIn, db: DB):
    """Envia um código de 6 dígitos por e-mail. Responde igual exista ou não a conta."""
    return await auth.forgot_password(db, data)


@router.post("/password/reset", response_model=AuthOut)
async def reset_password(data: ResetPasswordIn, db: DB):
    """Define a nova senha com o código recebido e devolve uma sessão nova."""
    return await auth.reset_password(db, data)
