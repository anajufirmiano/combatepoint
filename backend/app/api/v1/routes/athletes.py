import uuid

from fastapi import APIRouter, HTTPException, status

from app.core.deps import DB, CurrentUser
from app.schemas.athlete import AthleteProfileOut
from app.services import athletes
from app.services.blocks import is_blocked_between

router = APIRouter(prefix="/athletes", tags=["athletes"])


@router.get("/{athlete_id}", response_model=AthleteProfileOut)
async def get_athlete(athlete_id: uuid.UUID, viewer: CurrentUser, db: DB):
    profile = await athletes.get_profile(db, athlete_id)
    # Bloqueio vale nos dois sentidos: quem bloqueou ou foi bloqueado não vê o perfil
    if profile is None or await is_blocked_between(db, viewer.id, athlete_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Atleta não encontrado")
    screen = await athletes.gym_hosts_athlete(db, viewer, athlete_id)
    return athletes.profile_out(profile, viewer, gym_can_screen=screen)
