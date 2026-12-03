from fastapi import APIRouter, HTTPException, Query, status

from app.core.deps import DB, CurrentUser
from app.schemas.ranking import AthleteRankingOut, GymRankingOut, RankingPeriod
from app.services import ranking

router = APIRouter(prefix="/ranking", tags=["ranking"])

MONTH = Query(
    None,
    pattern=r"^\d{4}-(0[1-9]|1[0-2])$",
    description="Mês do ranking mensal (AAAA-MM). Vazio = mês atual.",
)


def _month(period: str, month: str | None) -> str | None:
    """Meses futuros não têm ranking."""
    if period == "month" and month and month > ranking.current_month():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Esse mês ainda não começou")
    return month


@router.get("/athletes", response_model=AthleteRankingOut)
async def athlete_ranking(
    viewer: CurrentUser,
    db: DB,
    period: RankingPeriod = "month",
    limit: int = Query(50, ge=1, le=100),
    month: str | None = MONTH,
):
    """10 pts por check-in validado + 5 pts por academia diferente além da primeira."""
    return await ranking.athletes(db, viewer, period, limit, _month(period, month))


@router.get("/gyms", response_model=GymRankingOut)
async def gym_ranking(
    viewer: CurrentUser,
    db: DB,
    period: RankingPeriod = "month",
    limit: int = Query(50, ge=1, le=100),
    month: str | None = MONTH,
):
    """20 pts por treino livre realizado (com check-in) + 5 pts por check-in recebido."""
    return await ranking.gyms(db, viewer, period, limit, _month(period, month))
