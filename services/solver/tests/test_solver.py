"""Behaviour of the solver on an invented team (ADR-008)."""

from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from pillbox_solver.app import app
from pillbox_solver.calendar import Day, open_slots, to_minutes
from pillbox_solver.rules import is_covered, slots_to_work
from pillbox_solver.schemas import (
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


def with_rule(**rule: Any) -> SolveRequest:
    return changed(rules=[*GOLDEN.model_dump()["rules"], {"id": "R99", **rule}])


def schedule_of(response: SolveResponse) -> WeekSchedule:
    assert response.status is Status.OPTIMAL
    assert response.schedule is not None
    return response.schedule


def assert_hard_constraints(request: SolveRequest, schedule: WeekSchedule) -> None:
    pharmacists = {e.id for e in request.employees if e.role is Role.PHARMACIST}
    for day in Day:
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
            assert not (shifts and day in employee.absent_days)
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
        {"hard_constraints": {"pharmacist_present": False}},
    ],
    ids=["name as id", "name field", "unknown employee", "lifted hard constraint"],
)
def test_the_api_rejects(change: dict[str, Any]) -> None:
    body = GOLDEN.model_dump(mode="json") | change
    assert TestClient(app).post("/solve", json=body).status_code == 422


def test_post_solve_returns_a_schedule() -> None:
    response = TestClient(app).post("/solve", json=GOLDEN.model_dump(mode="json"))
    assert response.status_code == 200
    assert response.json()["status"] == "optimal"
