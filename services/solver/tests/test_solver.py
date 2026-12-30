"""Behaviour of the solver on an invented team (ADR-008)."""

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from pillbox_solver.app import app
from pillbox_solver.calendar import Day, open_slots, to_minutes
from pillbox_solver.rules import can_come, is_away, is_covered, slots_to_work, with_closures
from pillbox_solver.schemas import (
    Moment,
    Objective,
    Reason,
    Role,
    SolveRequest,
    SolveResponse,
    Status,
    WeekSchedule,
)
from pillbox_solver.solver import solve

GOLDEN = SolveRequest.model_validate_json(
    (Path(__file__).parent / "fixtures" / "golden_week.json").read_bytes()
)


def changed(**changes: Any) -> SolveRequest:
    return SolveRequest.model_validate(GOLDEN.model_dump() | changes)


def with_absence(employee_id: str, *days: Day, **changes: Any) -> SolveRequest:
    employees = [employee.model_dump() for employee in GOLDEN.employees]
    for employee in employees:
        if employee["id"] == employee_id:
            employee["absent_days"] = days
    return changed(employees=employees, **changes)


def with_hours_away(
    employee_id: str, day: Day, start: str, end: str, **changes: Any
) -> SolveRequest:
    employees = [employee.model_dump() for employee in GOLDEN.employees]
    for employee in employees:
        if employee["id"] == employee_id:
            employee["absent_hours"] = [{"day": day, "start": start, "end": end}]
    return changed(employees=employees, **changes)


def with_rule(**rule: Any) -> SolveRequest:
    return changed(rules=[*GOLDEN.model_dump()["rules"], {"id": "R99", **rule}])


def schedule_of(response: SolveResponse) -> WeekSchedule:
    assert response.status is Status.OPTIMAL
    assert response.schedule is not None
    return response.schedule


def assert_hard_constraints(request: SolveRequest, schedule: WeekSchedule) -> None:
    request = with_closures(request)
    pharmacists = {e.id for e in request.employees if e.role is Role.PHARMACIST}
    for day in Day:
        if day in request.closed_days:
            continue
        for slot in open_slots(day):
            on_site = {e for e, week in schedule.items() if is_covered(week[day], slot)}
            if day is not Day.SATURDAY and slot >= to_minutes("19:00"):
                assert len(on_site) >= 3, (day, slot)
            in_meeting = to_minutes("12:30") <= slot < to_minutes("13:30")
            if day is Day.TUESDAY and in_meeting:
                continue
            assert len(on_site) >= 2, (day, slot)
            assert on_site & pharmacists, (day, slot)

    for employee in request.employees:
        week = schedule[employee.id]
        worked = sum(is_covered(week[day], slot) for day in Day for slot in open_slots(day))
        assert worked == slots_to_work(employee, request.reference)
        for day, shifts in week.items():
            assert not any(
                is_away(employee, day, slot) and is_covered(shifts, slot)
                for slot in open_slots(day)
            )
            for shift in shifts:
                length = to_minutes(shift.end) - to_minutes(shift.start)
                assert 120 <= length <= 390


def test_unchanged_input_returns_the_reference_schedule() -> None:
    response = solve(GOLDEN)
    assert schedule_of(response) == GOLDEN.reference
    assert response.changed_slots == 0
    assert response.unmet_preferences == []
    assert_hard_constraints(GOLDEN, GOLDEN.reference)


def test_an_absence_is_covered_without_breaking_a_hard_constraint() -> None:
    request = with_absence("E1", Day.MONDAY, Day.TUESDAY)
    response = solve(request)
    assert_hard_constraints(request, schedule_of(response))
    assert response.changed_slots > 0


def changes_of(employee_id: str, schedule: WeekSchedule) -> int:
    before, after = GOLDEN.reference[employee_id], schedule[employee_id]
    return sum(
        is_covered(before.get(day, []), slot) != is_covered(after[day], slot)
        for day in Day
        for slot in open_slots(day)
    )


def days_changed(request: SolveRequest, schedule: WeekSchedule) -> int:
    """Days that differ from the reference, for all employees. Days away do not count."""
    return sum(
        any(
            is_covered(request.reference[employee.id].get(day, []), slot)
            != is_covered(schedule[employee.id][day], slot)
            for slot in open_slots(day)
            if not is_away(employee, day, slot)
        )
        for employee in request.employees
        for day in Day
    )


def longest_day(schedule: WeekSchedule, employee_id: str) -> int:
    week = schedule[employee_id]
    return max(sum(is_covered(week[day], slot) for slot in open_slots(day)) for day in Day)


def test_each_objective_gives_its_own_trade_off() -> None:
    options = {}
    for objective in Objective:
        request = with_absence("E4", Day.WEDNESDAY, objective=objective)
        response = solve(request)
        schedule = schedule_of(response)
        assert_hard_constraints(request, schedule)
        options[objective] = days_changed(request, schedule), schedule

    team = [employee.id for employee in GOLDEN.employees if employee.id != "E4"]
    fewest, shared, even = (options[objective] for objective in Objective)
    assert fewest[0] <= min(shared[0], even[0])
    # Fewer days means more changes for the same person: sharing them gets down to 4.
    assert max(changes_of(e, shared[1]) for e in team) <= 4
    assert sum(longest_day(even[1], e) for e in team) < sum(longest_day(fewest[1], e) for e in team)


def test_fewest_changes_does_not_change_a_day_to_meet_a_preference() -> None:
    # Preferences weigh more than a few half-hours: `fewest_changes` used to move whole days here
    # when `shared_changes` moved none (#99).
    evening = {"type": "not_after", "time": "18:00", "priority": "high"}
    rules = [
        {"id": "R98", "employee_id": "E6", "days": ["wednesday", "thursday"], **evening},
        {"id": "R99", "employee_id": "E5", "days": ["friday"], **evening},
    ]
    request = changed(rules=rules, objective=Objective.FEWEST_CHANGES)
    response = solve(request)
    assert days_changed(request, schedule_of(response)) == 0
    assert {unmet.rule_id for unmet in response.unmet_preferences} == {"R98", "R99"}


def test_fewest_changes_meets_a_preference_when_it_costs_no_extra_day() -> None:
    # Someone has to cover for E4, and E5 could do it by coming in the afternoon only.
    rule = {"id": "R99", "employee_id": "E5", "type": "must_be_present", "priority": "high"}
    request = with_absence(
        "E4", Day.WEDNESDAY, rules=[{**rule, "days": ["wednesday"], "moment": "morning"}]
    )
    response = solve(request)
    schedule = schedule_of(response)
    assert_hard_constraints(request, schedule)
    assert days_changed(request, schedule) == 1
    assert response.unmet_preferences == []


def test_a_second_solve_stays_close_to_the_current_schedule() -> None:
    first = solve(with_absence("E1", Day.MONDAY, Day.TUESDAY))
    current = schedule_of(first)
    request = with_absence("E1", Day.MONDAY, Day.TUESDAY, current=current)
    again = solve(request)
    # Same hours: those lost to the absence are still counted from the reference.
    assert schedule_of(again) == current
    assert again.changed_slots == 0


def test_a_mandatory_rule_is_enforced() -> None:
    request = with_rule(
        employee_id="E5", type="not_after", time="18:00", priority="mandatory", days=["friday"]
    )
    schedule = schedule_of(solve(request))
    assert_hard_constraints(request, schedule)
    assert all(to_minutes(s.end) <= to_minutes("18:00") for s in schedule["E5"][Day.FRIDAY])


@pytest.mark.parametrize("priority", ["mandatory", "high"])
def test_an_absence_overrides_a_must_be_present_rule(priority: str) -> None:
    rule = {"id": "R99", "employee_id": "E1", "type": "must_be_present", "priority": priority}
    request = with_absence("E1", Day.MONDAY, rules=[{**rule, "days": ["monday", "tuesday"]}])
    response = solve(request)
    schedule = schedule_of(response)
    assert_hard_constraints(request, schedule)
    assert schedule["E1"][Day.TUESDAY]  # the rule still holds on the other day
    assert response.unmet_preferences == []


def test_a_peak_gets_its_staff() -> None:
    peak = {"day": "thursday", "start": "16:00", "end": "18:00", "staff": 6}
    slots = range(to_minutes("16:00"), to_minutes("18:00"), 30)

    def fewest_on_site(schedule: WeekSchedule) -> int:
        return min(
            sum(is_covered(week[Day.THURSDAY], slot) for week in schedule.values())
            for slot in slots
        )

    assert fewest_on_site(schedule_of(solve(GOLDEN))) < 6
    request = changed(peaks=[peak])
    schedule = schedule_of(solve(request))
    assert_hard_constraints(request, schedule)
    assert fewest_on_site(schedule) >= 6


def test_a_trade_moves_the_day_and_keeps_contract_hours() -> None:
    # E4 works on Monday and E3 does not; E3 works on Saturday and E4 does not.
    assert GOLDEN.reference["E4"][Day.MONDAY] and GOLDEN.reference["E3"][Day.SATURDAY]
    assert not GOLDEN.reference["E3"].get(Day.MONDAY)
    assert not GOLDEN.reference["E4"].get(Day.SATURDAY)
    trades = [
        {"day": "monday", "off": "E4", "on": "E3"},
        {"day": "saturday", "off": "E3", "on": "E4"},
    ]
    request = changed(trades=trades, rules=[])
    response = solve(request)
    assert response.schedule is not None
    schedule = response.schedule
    assert_hard_constraints(request, schedule)
    assert schedule["E3"][Day.MONDAY] and not schedule["E4"][Day.MONDAY]
    assert schedule["E4"][Day.SATURDAY] and not schedule["E3"][Day.SATURDAY]


def test_an_absence_overrides_a_trade() -> None:
    request = with_absence("E5", Day.MONDAY, trades=[{"day": "monday", "off": "E4", "on": "E5"}])
    response = solve(request)
    assert response.schedule is not None
    assert not response.schedule["E4"][Day.MONDAY]
    assert not response.schedule["E5"][Day.MONDAY]


def test_an_impossible_problem_is_infeasible() -> None:
    technicians = [e.model_dump() for e in GOLDEN.employees if e.role is not Role.PHARMACIST]
    response = solve(changed(employees=technicians, rules=[], reference={}))
    assert response.status is Status.INFEASIBLE
    assert response.schedule is None


def test_an_unmet_preference_is_reported_with_a_reason() -> None:
    response = solve(with_rule(employee_id="E4", type="day_off", priority="low"))
    schedule_of(response)
    [unmet] = response.unmet_preferences
    assert unmet.rule_id == "R99"
    assert unmet.reason is Reason.CONTRACT_HOURS
    assert unmet.amount == 70  # half-hours in a 35-hour week


@pytest.mark.parametrize(
    "change",
    [
        {"employees": [{"id": "Sam", "role": "technician", "contract_hours": 35}]},
        {"employees": [{"id": "E1", "role": "technician", "contract_hours": 35, "name": "Sam"}]},
        {"rules": [{"id": "R1", "employee_id": "E404", "type": "day_off", "priority": "low"}]},
        {"trades": [{"day": "monday", "off": "E1", "on": "E404"}]},
        {"hard_constraints": {"pharmacist_present": False}},
    ],
    ids=[
        "name as id",
        "name field",
        "unknown employee",
        "unknown employee in a trade",
        "lifted hard constraint",
    ],
)
def test_the_api_rejects(change: dict[str, Any]) -> None:
    body = GOLDEN.model_dump(mode="json") | change
    assert TestClient(app).post("/solve", json=body).status_code == 422


def test_post_solve_returns_a_schedule() -> None:
    response = TestClient(app).post("/solve", json=GOLDEN.model_dump(mode="json"))
    assert response.status_code == 200
    assert response.json()["status"] == "optimal"


def test_a_few_hours_away_leave_the_rest_of_the_day() -> None:
    request = with_hours_away("E4", Day.MONDAY, "14:00", "16:00")
    schedule = schedule_of(solve(request))
    assert_hard_constraints(request, schedule)
    assert schedule["E4"][Day.MONDAY]
    # The two hours planned at that time come off the contract.
    assert slots_to_work(request.employees[3], request.reference) == 2 * (35 - 2)


@pytest.mark.parametrize(
    ("start", "end", "all_day", "morning"),
    [
        ("14:00", "16:00", True, True),
        ("08:30", "12:30", True, True),  # 12:30 to 14:30 is still partly in the morning
        ("08:30", "13:00", True, False),
        ("09:00", "19:00", False, False),  # nothing long enough for a shift
    ],
)
def test_who_can_still_come(start: str, end: str, all_day: bool, morning: bool) -> None:
    employee = with_hours_away("E1", Day.MONDAY, start, end).employees[0]
    assert can_come(employee, Day.MONDAY) is all_day
    assert can_come(employee, Day.MONDAY, Moment.MORNING) is morning


def test_a_few_hours_away_override_a_rule_and_a_trade_they_make_impossible() -> None:
    rule = {"id": "R99", "employee_id": "E5", "type": "must_be_present", "priority": "mandatory"}
    request = with_hours_away(
        "E5",
        Day.MONDAY,
        "09:00",
        "19:00",
        rules=[{**rule, "days": ["monday"]}],
        trades=[{"day": "monday", "off": "E4", "on": "E5"}],
    )
    response = solve(request)
    assert response.schedule is not None
    assert not response.schedule["E5"][Day.MONDAY]


def test_nobody_works_on_a_closed_day() -> None:
    # A rule that wants someone there and a peak do not reopen it.
    present = {"id": "R99", "employee_id": "E1", "type": "must_be_present"}
    request = changed(
        closed_days=["friday"],
        rules=[
            *GOLDEN.model_dump()["rules"],
            {**present, "priority": "mandatory", "days": ["friday"]},
        ],
        peaks=[{"day": "friday", "start": "10:00", "end": "12:00", "staff": 5}],
    )
    schedule = schedule_of(solve(request))
    assert_hard_constraints(request, schedule)
    assert not any(week[Day.FRIDAY] for week in schedule.values())
    # The hours of the day come off the week: the other days stay as they are.
    for employee_id, week in GOLDEN.reference.items():
        for day in Day:
            if day is not Day.FRIDAY:
                assert schedule[employee_id][day] == week.get(day, [])


def test_a_whole_week_can_be_closed() -> None:
    schedule = schedule_of(solve(changed(closed_days=list(Day))))
    assert not any(shifts for week in schedule.values() for shifts in week.values())
