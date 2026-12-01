from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.schemas.event import Recurrence
from app.services import recurrence

SP = "America/Sao_Paulo"


def test_build_and_parse_rrule_roundtrip():
    rec = Recurrence(by_weekday=["SA", "WE"], interval=2, until=date(2027, 3, 1))
    rule = recurrence.build_rrule(rec)
    assert rule == "FREQ=WEEKLY;INTERVAL=2;BYDAY=SA,WE"
    assert recurrence.parse_rrule(rule, rec.until) == rec


def test_weekly_saturdays_keep_local_hour():
    first = recurrence.local_to_utc(date(2027, 1, 2), time(15, 0), SP)  # sábado
    starts = recurrence.expand(
        first_starts_at=first,
        tz=SP,
        rule="FREQ=WEEKLY;BYDAY=SA",
        until=None,
        window_start=datetime(2027, 1, 1, tzinfo=UTC),
        window_end=datetime(2027, 2, 1, tzinfo=UTC),
    )
    assert len(starts) == 5  # 2, 9, 16, 23, 30 de janeiro
    for s in starts:
        local = s.astimezone(ZoneInfo(SP))
        assert local.weekday() == 5 and local.hour == 15


def test_until_is_inclusive_and_window_respected():
    first = recurrence.local_to_utc(date(2027, 1, 2), time(10, 0), SP)
    starts = recurrence.expand(
        first_starts_at=first,
        tz=SP,
        rule="FREQ=WEEKLY;BYDAY=SA",
        until=date(2027, 1, 16),
        window_start=datetime(2027, 1, 5, tzinfo=UTC),
        window_end=datetime(2027, 6, 1, tzinfo=UTC),
    )
    assert [s.astimezone(ZoneInfo(SP)).day for s in starts] == [9, 16]


def test_dst_transition_keeps_wall_clock():
    ny = "America/New_York"  # muda de horário em 14/03/2027
    first = recurrence.local_to_utc(date(2027, 3, 13), time(18, 0), ny)
    starts = recurrence.expand(
        first_starts_at=first,
        tz=ny,
        rule="FREQ=WEEKLY;BYDAY=SA",
        until=None,
        window_start=first,
        window_end=first + timedelta(days=13),
    )
    assert [s.astimezone(ZoneInfo(ny)).hour for s in starts] == [18, 18]
    assert starts[0].hour != starts[1].hour  # o horário UTC muda


def test_single_event_inside_and_outside_window():
    first = datetime(2027, 1, 2, 18, tzinfo=UTC)
    kwargs = dict(first_starts_at=first, tz=SP, rule=None, until=None)
    assert recurrence.expand(
        **kwargs,
        window_start=datetime(2027, 1, 1, tzinfo=UTC),
        window_end=datetime(2027, 1, 3, tzinfo=UTC),
    ) == [first]
    assert (
        recurrence.expand(
            **kwargs,
            window_start=datetime(2027, 1, 3, tzinfo=UTC),
            window_end=datetime(2027, 1, 9, tzinfo=UTC),
        )
        == []
    )
