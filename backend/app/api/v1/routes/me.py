from fastapi import APIRouter, HTTPException, Query, status

from app.core.deps import DB, AthleteUser, CurrentUser, GymUser
from app.schemas.athlete import AthleteProfileIn, AthleteProfileOut
from app.schemas.auth import AcceptTermsIn, HomeGymIn, UserOut
from app.schemas.event import GymAgendaItem
from app.schemas.gym import GymOut
from app.services import athletes, auth, gyms, occurrences

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=UserOut)
async def me(user: CurrentUser, db: DB):
    return await auth.user_out(db, user)


@router.post("/accept-terms", response_model=UserOut)
async def accept_terms(data: AcceptTermsIn, user: CurrentUser, db: DB):
    """Registra o aceite da versão atual dos Termos de Uso e da Política de Privacidade."""
    return await auth.accept_terms(db, user, data)


@router.put("/home-gym", response_model=UserOut)
async def put_my_home_gym(data: HomeGymIn, user: AthleteUser, db: DB):
    """Academia que o atleta frequenta: uma cadastrada (id) ou só o nome digitado."""
    return await auth.set_home_gym(db, user, data)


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


@router.get("/gym-agenda", response_model=list[GymAgendaItem])
async def my_gym_agenda(user: GymUser, db: DB, days: int = Query(14, ge=1, le=60)):
    """Painel da academia: próximas datas com confirmados e pedidos pendentes."""
    return await occurrences.gym_agenda(db, user, days)
