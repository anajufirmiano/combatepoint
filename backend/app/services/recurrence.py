"""Regras de repetição (RFC 5545 RRULE) -> datas concretas.

A expansão é feita no fuso do evento e convertida para UTC, para que
'todo sábado às 15h' continue às 15h locais mesmo se houver horário de verão.
"""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from dateutil.rrule import rrulestr

from app.schemas.event import Recurrence


def build_rrule(rec: Recurrence) -> str:
    parts = ["FREQ=WEEKLY"]
    if rec.interval != 1:
        parts.append(f"INTERVAL={rec.interval}")
    parts.append("BYDAY=" + ",".join(rec.by_weekday))
    return ";".join(parts)


def parse_rrule(rule: str | None, until: date | None) -> Recurrence | None:
    if not rule:
        return None
    fields = dict(part.split("=", 1) for part in rule.split(";"))
    return Recurrence(
        freq="weekly",
        interval=int(fields.get("INTERVAL", 1)),
        by_weekday=fields["BYDAY"].split(","),
        until=until,
    )


def local_to_utc(d: date, t: time, tz: str) -> datetime:
    return datetime.combine(d, t, tzinfo=ZoneInfo(tz)).astimezone(ZoneInfo("UTC"))


def expand(
    *,
    first_starts_at: datetime,
    tz: str,
    rule: str | None,
    until: date | None,
    window_start: datetime,
    window_end: datetime,
) -> list[datetime]:
    """Retorna os inícios (UTC) dentro de [window_start, window_end)."""
    zone = ZoneInfo(tz)
    if rule is None:
        return [first_starts_at] if window_start <= first_starts_at < window_end else []

    dtstart = first_starts_at.astimezone(zone).replace(tzinfo=None)
    ws = max(window_start, first_starts_at).astimezone(zone).replace(tzinfo=None)
    we = window_end.astimezone(zone).replace(tzinfo=None)
    if until is not None:
        we = min(we, datetime.combine(until + timedelta(days=1), time.min))
    if ws >= we:
        return []

    starts = rrulestr(rule, dtstart=dtstart).between(ws, we, inc=True)
    utc = ZoneInfo("UTC")
    return [s.replace(tzinfo=zone).astimezone(utc) for s in starts if s < we]
