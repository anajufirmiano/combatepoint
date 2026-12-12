import uuid

from fastapi import APIRouter, Query, status

from app.core.deps import DB, AthleteUser, CurrentUser, GymUser
from app.schemas.attendance import (
    AttendanceIn,
    AttendanceOut,
    AttendeeOut,
    CheckinCodeOut,
    CheckInIn,
    DecisionIn,
    MyAttendanceOut,
)
from app.services import attendance, events
from app.services.occurrences import occurrence_out

router = APIRouter(tags=["attendance"])


@router.post(
    "/occurrences/{occurrence_id}/attendance",
    response_model=AttendanceOut,
    status_code=status.HTTP_201_CREATED,
    summary="Eu vou / Solicitar participação",
)
async def attend(occurrence_id: uuid.UUID, data: AttendanceIn, user: AthleteUser, db: DB):
    return attendance.attendance_out(await attendance.attend(db, occurrence_id, user, data))


@router.delete("/occurrences/{occurrence_id}/attendance", response_model=AttendanceOut)
async def cancel_attendance(occurrence_id: uuid.UUID, user: AthleteUser, db: DB):
    return attendance.attendance_out(await attendance.cancel_own(db, occurrence_id, user))


@router.get("/occurrences/{occurrence_id}/attendees", response_model=list[AttendeeOut])
async def attendees(occurrence_id: uuid.UUID, viewer: CurrentUser, db: DB):
    occ = await events.get_occurrence(db, occurrence_id)
    return await attendance.list_attendees(db, occ, viewer)


@router.post("/occurrences/{occurrence_id}/check-in", response_model=AttendanceOut)
async def check_in(occurrence_id: uuid.UUID, data: CheckInIn, user: AthleteUser, db: DB):
    """Check-in validado (GPS ou QR). Traz `unlocked_milestone` quando bate um novo marco."""
    att, unlocked = await attendance.check_in(db, occurrence_id, user, data)
    return attendance.attendance_out(att, unlocked)


@router.get("/occurrences/{occurrence_id}/checkin-code", response_model=CheckinCodeOut)
async def checkin_code(occurrence_id: uuid.UUID, user: GymUser, db: DB):
    occ = await events.get_owned_occurrence(db, occurrence_id, user)
    return CheckinCodeOut(
        occurrence_id=occ.id,
        code=occ.checkin_code,
        qr_payload=f"combatspot://checkin/{occ.id}?code={occ.checkin_code}",
    )


@router.post("/attendances/{attendance_id}/approve", response_model=AttendanceOut)
async def approve(attendance_id: uuid.UUID, user: GymUser, db: DB):
    att = await attendance.get_attendance_for_owner(db, attendance_id, user)
    return attendance.attendance_out(await attendance.approve(db, att, user))


@router.post("/attendances/{attendance_id}/reject", response_model=AttendanceOut)
async def reject(attendance_id: uuid.UUID, data: DecisionIn, user: GymUser, db: DB):
    att = await attendance.get_attendance_for_owner(db, attendance_id, user)
    return attendance.attendance_out(await attendance.reject(db, att, user, data.reason))


@router.post("/attendances/{attendance_id}/remove", response_model=AttendanceOut)
async def remove(attendance_id: uuid.UUID, data: DecisionIn, user: GymUser, db: DB):
    att = await attendance.get_attendance_for_owner(db, attendance_id, user)
    return attendance.attendance_out(
        await attendance.reject(db, att, user, data.reason, remove=True)
    )


@router.post("/attendances/{attendance_id}/check-in", response_model=AttendanceOut)
async def manual_check_in(attendance_id: uuid.UUID, user: GymUser, db: DB):
    att = await attendance.get_attendance_for_owner(db, attendance_id, user)
    return attendance.attendance_out(await attendance.manual_check_in(db, att))


@router.get("/me/attendances", response_model=list[MyAttendanceOut], tags=["me"])
async def my_attendances(
    user: AthleteUser, db: DB, scope: str = Query("upcoming", pattern="^(upcoming|past)$")
):
    rows = await attendance.my_attendances(db, user, upcoming=scope == "upcoming")
    return [
        MyAttendanceOut(**attendance.attendance_out(a).model_dump(), occurrence=occurrence_out(o))
        for a, o in rows
    ]
