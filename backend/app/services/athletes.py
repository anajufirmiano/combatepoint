import uuid

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AthleteModality, AthleteProfile, Attendance, EventOccurrence, Gym, User
from app.models.enums import MediaPurpose, UserRole
from app.schemas.athlete import (
    AthleteModalityIn,
    AthleteModalityOut,
    AthleteProfileIn,
    AthleteProfileOut,
)
from app.schemas.catalog import ModalityBrief, RankOut
from app.services import grading
from app.services.geo import to_latlng, to_wkt_point
from app.services.storage import media_url


async def get_profile(db: AsyncSession, user_id: uuid.UUID) -> AthleteProfile | None:
    return await db.scalar(select(AthleteProfile).where(AthleteProfile.user_id == user_id))


async def upsert_profile(db: AsyncSession, user: User, data: AthleteProfileIn) -> AthleteProfile:
    await grading.validate_modalities(db, data.modalities, data.birth_date)

    if data.avatar_id is not None:
        from app.services.media import require_active_asset

        await require_active_asset(db, data.avatar_id, user, MediaPurpose.AVATAR)

    profile = await get_profile(db, user.id)
    if profile is None:
        profile = AthleteProfile(user_id=user.id, full_name=data.full_name)
        db.add(profile)
    profile.full_name = data.full_name
    profile.birth_date = data.birth_date
    profile.sex = data.sex
    profile.city = data.city
    profile.neighborhood = data.neighborhood
    profile.home_location = to_wkt_point(data.home_location) if data.home_location else None
    profile.approx_weight_kg = data.approx_weight_kg
    profile.bio = data.bio
    profile.avatar_id = data.avatar_id
    profile.modalities = modality_rows(data.modalities)
    await db.commit()
    await db.refresh(profile)
    return profile


def modality_rows(items: list[AthleteModalityIn]) -> list[AthleteModality]:
    return [
        AthleteModality(
            modality_id=m.modality_id,
            rank_id=m.rank_id,
            degree=m.degree,
            experience_months=m.experience_months,
        )
        for m in items
    ]


def modalities_out(profile: AthleteProfile) -> list[AthleteModalityOut]:
    return [
        AthleteModalityOut(
            modality=ModalityBrief.model_validate(m.modality),
            rank=RankOut.model_validate(m.rank) if m.rank else None,
            degree=m.degree,
            experience_months=m.experience_months,
        )
        for m in sorted(profile.modalities, key=lambda m: m.modality_id)
    ]


async def gym_hosts_athlete(db: AsyncSession, gym_user: User, athlete_id: uuid.UUID) -> bool:
    """A academia tem (ou teve) este atleta pedindo vaga em algum treino dela."""
    if gym_user.role != UserRole.GYM:
        return False
    return bool(
        await db.scalar(
            select(
                exists()
                .where(Attendance.athlete_id == athlete_id)
                .where(EventOccurrence.id == Attendance.occurrence_id)
                .where(Gym.id == EventOccurrence.gym_id)
                .where(Gym.owner_user_id == gym_user.id)
            )
        )
    )


def profile_out(
    profile: AthleteProfile, viewer: User, *, gym_can_screen: bool = False
) -> AthleteProfileOut:
    # Peso e idade (dados de menores inclusive) só para o próprio atleta e para a
    # academia que recebe o atleta em um treino (triagem de sparring). Qualquer conta
    # pode se cadastrar como academia, então ser "academia" sozinho não basta.
    can_see_weight = viewer.id == profile.user_id or gym_can_screen
    return AthleteProfileOut(
        user_id=profile.user_id,
        full_name=profile.full_name,
        avatar_url=media_url(profile.avatar),
        avatar_id=profile.avatar_id if viewer.id == profile.user_id else None,
        city=profile.city,
        neighborhood=profile.neighborhood,
        home_location=to_latlng(profile.home_location) if viewer.id == profile.user_id else None,
        approx_weight_kg=profile.approx_weight_kg if can_see_weight else None,
        bio=profile.bio,
        birth_date=profile.birth_date if viewer.id == profile.user_id else None,
        age=grading.age_of(profile.birth_date) if can_see_weight else None,
        sex=profile.sex,
        modalities=modalities_out(profile),
    )
