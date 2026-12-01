from fastapi import APIRouter, status

from app.core.deps import DB
from app.schemas.auth import AuthOut, LoginIn, RefreshIn, RegisterIn, TokenPair
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
async def register(data: RegisterIn, db: DB):
    return await auth.register(db, data)


@router.post("/login", response_model=AuthOut)
async def login(data: LoginIn, db: DB):
    return await auth.login(db, data)


@router.post("/refresh", response_model=TokenPair)
async def refresh(data: RefreshIn, db: DB):
    return await auth.refresh(db, data.refresh_token)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(data: RefreshIn, db: DB):
    await auth.logout(db, data.refresh_token)
