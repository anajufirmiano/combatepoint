from fastapi import APIRouter, Query

from app.core.deps import DB, CurrentUser
from app.schemas.ranking import AthleteRankingOut, GymRankingOut, RankingPeriod
from app.services import ranking

router = APIRouter(prefix="/ranking", tags=["ranking"])


@router.get("/athletes", response_model=AthleteRankingOut)
async def athlete_ranking(
    viewer: CurrentUser,
    db: DB,
    period: RankingPeriod = "month",
    limit: int = Query(50, ge=1, le=100),
):
    """10 pts por check-in validado + 5 pts por academia diferente além da primeira."""
    return await ranking.athletes(db, viewer, period, limit)


@router.get("/gyms", response_model=GymRankingOut)
async def gym_ranking(
    viewer: CurrentUser,
    db: DB,
    period: RankingPeriod = "month",
    limit: int = Query(50, ge=1, le=100),
):
    """20 pts por treino livre realizado (com check-in) + 5 pts por check-in recebido."""
    return await ranking.gyms(db, viewer, period, limit)
