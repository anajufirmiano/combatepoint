from fastapi import APIRouter

from app.api.v1.routes import (
    athletes,
    attendance,
    auth,
    catalog,
    events,
    gyms,
    me,
    media,
    occurrences,
    ranking,
    social,
)

api_router = APIRouter(prefix="/api/v1")
for module in (
    auth,
    me,
    catalog,
    athletes,
    gyms,
    events,
    occurrences,
    attendance,
    media,
    social,
    ranking,
):
    api_router.include_router(module.router)
