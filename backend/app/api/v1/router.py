from fastapi import APIRouter

from app.api.v1.routes import athletes, auth, catalog, events, gyms, me, occurrences

api_router = APIRouter(prefix="/api/v1")
for module in (auth, me, catalog, athletes, gyms, events, occurrences):
    api_router.include_router(module.router)
