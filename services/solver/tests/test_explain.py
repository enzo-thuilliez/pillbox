"""What has to give when a week has no schedule, on the invented team of the golden week."""

from fastapi.testclient import TestClient
from test_solver import (
    GOLDEN,
    assert_hard_constraints,
    changed,
    schedule_of,
    with_absence,
    with_rule,
)

from pillbox_solver.app import app
from pillbox_solver.calendar import Day
from pillbox_solver.explain import explain
from pillbox_solver.schemas import Role, StaffNeeded, Status
from pillbox_solver.solver import solve

PHARMACISTS = [e.id for e in GOLDEN.employees if e.role is Role.PHARMACIST]


def test_nothing_has_to_give_when_a_schedule_exists() -> None:
    answer = explain(with_absence("E1", Day.MONDAY))
    assert (answer.rules, answer.hours, answer.staff) == ([], [], [])


def test_only_one_of_the_rules_that_clash_has_to_give() -> None:
    rules = [
        {
            "id": f"R{index}",
            "employee_id": employee_id,
            "type": "day_off",
            "priority": "mandatory",
            "days": ["tuesday"],
        }
        for index, employee_id in enumerate(PHARMACISTS)
    ]
    answer = explain(changed(rules=rules))
    assert answer.status is Status.OPTIMAL
    [rule] = answer.rules
    assert rule.days == [Day.TUESDAY]
    assert (answer.hours, answer.staff) == ([], [])


def test_missing_staff_is_named_when_no_rule_can_help() -> None:
    employees = [e.model_dump() for e in GOLDEN.employees]
    for employee in employees:
        if employee["id"] in PHARMACISTS:
            employee["absent_days"] = [Day.TUESDAY]
    answer = explain(changed(employees=employees))
    assert answer.rules == []
    # The team meeting, from 12:30 to 13:30, needs nobody at the counter.
    assert [(p.who, p.day, p.start, p.end, p.missing) for p in answer.staff] == [
        (StaffNeeded.PHARMACIST, Day.TUESDAY, "08:30", "12:30", 1),
        (StaffNeeded.PHARMACIST, Day.TUESDAY, "13:30", "19:30", 1),
    ]


def test_contract_hours_that_fit_no_shift_are_named() -> None:
    # One hour is shorter than the shortest shift.
    employees = [e.model_dump() for e in GOLDEN.employees]
    for employee in employees:
        if employee["id"] == "E8":
            employee["contract_hours"] = 1
    answer = explain(changed(employees=employees, rules=[]))
    [hours] = answer.hours
    assert hours.employee_id == "E8"
    assert abs(hours.extra_hours) == 1

    # Once accepted, they unblock the week.
    next(e for e in employees if e["id"] == "E8")["extra_hours"] = hours.extra_hours
    accepted = changed(employees=employees, rules=[])
    assert_hard_constraints(accepted, schedule_of(solve(accepted)))


def test_nobody_is_asked_to_work_more_than_the_law_allows() -> None:
    # One pharmacist alone would need far more than 48 hours to be there all week.
    employees = [e.model_dump() for e in GOLDEN.employees if e.id not in ("E2", "E3")]
    rules = [r.model_dump() for r in GOLDEN.rules if r.employee_id not in ("E2", "E3")]
    reference = {e: week for e, week in GOLDEN.reference.items() if e not in ("E2", "E3")}
    answer = explain(changed(employees=employees, rules=rules, reference=reference))
    assert all(35 + hours.extra_hours <= 48 for hours in answer.hours if hours.employee_id == "E1")
    assert any(period.who is StaffNeeded.PHARMACIST for period in answer.staff)


def test_post_explain() -> None:
    request = with_rule(employee_id="E4", type="day_off", priority="mandatory")
    response = TestClient(app).post("/explain", json=request.model_dump(mode="json"))
    assert response.status_code == 200
    assert [rule["rule_id"] for rule in response.json()["rules"]] == ["R99"]


def test_a_peak_larger_than_the_team_is_named() -> None:
    size = len(GOLDEN.employees)
    peak = {"day": "monday", "start": "10:00", "end": "12:00", "staff": size + 1}
    answer = explain(changed(peaks=[peak], rules=[]))
    [period] = answer.staff
    assert (period.who, period.start, period.end) == (StaffNeeded.STAFF, "10:00", "12:00")
