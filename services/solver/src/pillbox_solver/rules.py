"""What each individual rule means on the slot grid, independently of CP-SAT."""

from collections.abc import Iterable

from pillbox_solver.calendar import NOON_CLOSURE, Day, hours_to_slots, open_slots, to_minutes
from pillbox_solver.schemas import (
    DayOff,
    Employee,
    Moment,
    NotAfter,
    NotBefore,
    Priority,
    Reason,
    Role,
    Rule,
    Shift,
    Unavailable,
    Week,
    WeekSchedule,
)

PRIORITY_WEIGHTS = {Priority.HIGH: 400, Priority.MEDIUM: 150, Priority.LOW: 50}


def in_moment(slot: int, moment: Moment) -> bool:
    match moment:
        case Moment.MORNING:
            return slot < NOON_CLOSURE
        case Moment.AFTERNOON:
            return slot >= NOON_CLOSURE
        case Moment.ALL_DAY:
            return True


def applies(rule: Rule, week: Week, day: Day) -> bool:
    return rule.week in (None, week) and (not rule.days or day in rule.days)


def blocks(rule: Rule, slot: int) -> bool:
    """Whether the rule asks the employee not to work this slot, on a day it applies to."""
    match rule:
        case DayOff():
            return True
        case Unavailable():
            return in_moment(slot, rule.moment)
        case NotAfter():
            return slot >= to_minutes(rule.time)
        case NotBefore():
            return slot < to_minutes(rule.time)
        case _:
            return False


def is_covered(shifts: Iterable[Shift], slot: int) -> bool:
    return any(to_minutes(shift.start) <= slot < to_minutes(shift.end) for shift in shifts)


def slots_to_work(employee: Employee, reference: WeekSchedule) -> int:
    """Contract slots, minus those the reference planned on the employee's absent days."""
    planned = reference.get(employee.id, {})
    absent = sum(
        is_covered(planned.get(day, []), slot)
        for day in employee.absent_days
        for slot in open_slots(day)
    )
    return max(0, hours_to_slots(employee.contract_hours) - absent)


def explain_unmet(
    rule: Rule, employee: Employee, rules: list[Rule], week: Week, reference: WeekSchedule
) -> tuple[Reason, str | None]:
    """Likely reason a preference was not met, and the rule that won over it, if any."""
    total = sum(len(open_slots(day)) for day in Day)
    blocked = sum(
        blocks(rule, slot) for day in Day if applies(rule, week, day) for slot in open_slots(day)
    )
    if blocked and total - blocked < slots_to_work(employee, reference):
        return Reason.CONTRACT_HOURS, None
    if employee.role is Role.PHARMACIST and blocked / total >= 0.4:
        return Reason.PHARMACIST_COVERAGE, None

    weight = PRIORITY_WEIGHTS[rule.priority]
    for other in rules:
        if (
            other.employee_id == rule.employee_id
            and other.priority is not Priority.MANDATORY
            and PRIORITY_WEIGHTS[other.priority] > weight
            and any(applies(rule, week, day) and applies(other, week, day) for day in Day)
        ):
            return Reason.HIGHER_PRIORITY_RULE, other.id
    return Reason.STAFFING, None
