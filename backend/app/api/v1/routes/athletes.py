import uuid

from fastapi import APIRouter, HTTPException, status

from app.core.deps import DB, CurrentUser
from app.schemas.athlete import AthleteProfileOut
from app.services import athletes

router = APIRouter(prefix="/athletes", tags=["athletes"])


@router.get("/{athlete_id}", response_model=AthleteProfileOut)
async def get_athlete(athlete_id: uuid.UUID, viewer: CurrentUser, db: DB):
    profile = await athletes.get_profile(db, athlete_id)
    if profile is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atleta não encontrado")
    return athletes.profile_out(profile, viewer)
