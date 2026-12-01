from fastapi import APIRouter, HTTPException, status

from app.core.deps import DB, AthleteUser, CurrentUser, GymUser
from app.schemas.athlete import AthleteProfileIn, AthleteProfileOut
from app.schemas.auth import UserOut
from app.schemas.gym import GymOut
from app.services import athletes, auth, gyms

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=UserOut)
async def me(user: CurrentUser, db: DB):
    return await auth.user_out(db, user)


@router.get("/athlete-profile", response_model=AthleteProfileOut)
async def get_my_athlete_profile(user: AthleteUser, db: DB):
    profile = await athletes.get_profile(db, user.id)
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Perfil ainda não preenchido")
    return athletes.profile_out(profile, user)


@router.put("/athlete-profile", response_model=AthleteProfileOut)
async def put_my_athlete_profile(data: AthleteProfileIn, user: AthleteUser, db: DB):
    profile = await athletes.upsert_profile(db, user, data)
    return athletes.profile_out(profile, user)


@router.get("/gyms", response_model=list[GymOut])
async def my_gyms(user: GymUser, db: DB):
    return [gyms.gym_out(g) for g in await gyms.list_owned(db, user)]
