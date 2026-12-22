"""Opening hours of the pharmacy, cut into 30-minute slots.

A slot is identified by the minute of the day at which it starts.
"""

from enum import StrEnum

SLOT_MINUTES = 30
NOON_CLOSURE = 13 * 60


class Day(StrEnum):
    MONDAY = "monday"
    TUESDAY = "tuesday"
    WEDNESDAY = "wednesday"
    THURSDAY = "thursday"
    FRIDAY = "friday"
    SATURDAY = "saturday"


def _slots(start: int, end: int) -> tuple[int, ...]:
    return tuple(range(start, end, SLOT_MINUTES))


_WEEKDAY_SLOTS = _slots(8 * 60 + 30, 19 * 60 + 30)
_SATURDAY_SLOTS = _slots(9 * 60, NOON_CLOSURE) + _slots(14 * 60, 18 * 60)


def open_slots(day: Day) -> tuple[int, ...]:
    return _SATURDAY_SLOTS if day is Day.SATURDAY else _WEEKDAY_SLOTS


def to_minutes(time: str) -> int:
    hours, minutes = time.split(":")
    return int(hours) * 60 + int(minutes)


def to_time(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def hours_to_slots(hours: float) -> int:
    return round(hours * 60 / SLOT_MINUTES)
