"""The CP-SAT model: one week, one schedule.

Hard constraints always hold. The objective stays close to the reference schedule and meets
as many preferences as possible, weighted by priority.
"""

from collections.abc import Iterable

from ortools.sat.python import cp_model

from pillbox_solver.calendar import (
    NOON_CLOSURE,
    SLOT_MINUTES,
    Day,
    hours_to_slots,
    open_slots,
    to_minutes,
    to_time,
)
from pillbox_solver.rules import (
    MIN_SHIFT_SLOTS,
    PRIORITY_WEIGHTS,
    applies,
    blocks,
    can_come,
    explain_unmet,
    in_moment,
    is_away,
    is_covered,
    slots_to_work,
    with_closures,
)
from pillbox_solver.schemas import (
    Employee,
    MaxDailyHours,
    MustBePresent,
    Objective,
    Priority,
    Role,
    Rule,
    Shift,
    SolveRequest,
    SolveResponse,
    StaffNeeded,
    Status,
    UnmetPreference,
)

SHIFTS_PER_DAY = (0, 1)
MAX_SHIFT_SLOTS = hours_to_slots(6.5)

STABILITY_WEIGHT = 100
THREE_AT_OPENING_WEIGHT = 5
PEAK_WEIGHT = 1
MEETING_WEIGHT = 10
REST_WEIGHT = 20
MOST_CHANGED_WEIGHT = 500
# More than the preferences can add up to in practice: they only choose between schedules that
# change as few days.
CHANGED_DAY_WEIGHT = 100_000
# Moving one half-hour is two changes: worth it only when it shortens a longest day by itself.
LONGEST_DAY_WEIGHT = 250

WEEKDAYS = [day for day in Day if day is not Day.SATURDAY]
CLOSING_FROM = to_minutes("19:00")
THREE_PEOPLE_SLOTS = (to_minutes("08:30"), to_minutes("13:00"))
MEETING_SLOTS = (to_minutes("12:30"), to_minutes("13:00"))
PEAK_DAYS = (Day.MONDAY, Day.TUESDAY)
PEAKS = ((to_minutes("10:00"), to_minutes("12:30")), (to_minutes("16:00"), to_minutes("18:30")))

_STATUSES = {
    cp_model.OPTIMAL: Status.OPTIMAL,
    cp_model.FEASIBLE: Status.FEASIBLE,
    cp_model.INFEASIBLE: Status.INFEASIBLE,
    cp_model.UNKNOWN: Status.TIMEOUT,
}


def solve(request: SolveRequest, time_limit: float = 25) -> SolveResponse:
    return WeekModel(request).solve(time_limit)


class WeekModel:
    def __init__(self, request: SolveRequest) -> None:
        self.request = request = with_closures(request)
        self.employees = {employee.id: employee for employee in request.employees}
        self.model = cp_model.CpModel()
        self.cost: list[cp_model.LinearExprT] = []
        self.present: dict[tuple[str, Day, int], cp_model.IntVar] = {}
        self.starts: dict[tuple[str, Day, int], cp_model.IntVar] = {}
        self.ends: dict[tuple[str, Day, int], cp_model.IntVar] = {}
        self.works: dict[tuple[str, Day, int], cp_model.IntVar] = {}
        self.changes: dict[str, dict[Day, list[cp_model.LinearExprT]]] = {}
        # Per preference and day, the terms that add up to its violation.
        self.unmet: dict[str, dict[Day, list[cp_model.LinearExprT]]] = {}

        for employee in request.employees:
            for day in Day:
                self._add_shifts(employee, day)
            self._add_contract_hours(employee)
        self._add_trades()
        self._add_coverage()
        for rule in request.rules:
            self._add_rule(rule)
        self._add_wishes()
        self.model.minimize(sum(self.cost))

    # Hard constraints

    def _add_shifts(self, employee: Employee, day: Day) -> None:
        """Up to two shifts a day, with a break in between, tied to one boolean per slot."""
        model, slots = self.model, open_slots(day)
        for k in SHIFTS_PER_DAY:
            key = (employee.id, day, k)
            present = self.present[key] = model.new_bool_var("")
            start = self.starts[key] = model.new_int_var(0, len(slots), "")
            end = self.ends[key] = model.new_int_var(0, len(slots), "")
            model.add(end - start >= MIN_SHIFT_SLOTS).only_enforce_if(present)
            model.add(end - start <= MAX_SHIFT_SLOTS).only_enforce_if(present)
            model.add(start == 0).only_enforce_if(~present)
            model.add(end == 0).only_enforce_if(~present)
            if not can_come(employee, day):
                model.add(present == 0)
            if day is Day.SATURDAY:
                # No shift spans the 13:00-14:00 closure.
                closure = sum(slot < NOON_CLOSURE for slot in slots)
                morning = model.new_bool_var("")
                model.add(end <= closure).only_enforce_if(morning)
                model.add(start >= closure).only_enforce_if(~morning)

        first, second = ((employee.id, day, k) for k in SHIFTS_PER_DAY)
        model.add_implication(self.present[second], self.present[first])
        # On Saturday the closure is the break: the slots around it are adjacent.
        gap = 0 if day is Day.SATURDAY else 1
        model.add(self.starts[second] >= self.ends[first] + gap).only_enforce_if(
            self.present[second]
        )

        for index, slot in enumerate(slots):
            in_shift = [self._shift_covers((employee.id, day, k), index) for k in SHIFTS_PER_DAY]
            works = self.works[employee.id, day, slot] = model.new_bool_var("")
            model.add_max_equality(works, in_shift)
            if is_away(employee, day, slot):
                model.add(works == 0)

    def _shift_covers(self, shift: tuple[str, Day, int], index: int) -> cp_model.IntVar:
        model = self.model
        started, not_ended, covers = (model.new_bool_var("") for _ in range(3))
        model.add(self.starts[shift] <= index).only_enforce_if(started)
        model.add(self.starts[shift] > index).only_enforce_if(~started)
        model.add(self.ends[shift] > index).only_enforce_if(not_ended)
        model.add(self.ends[shift] <= index).only_enforce_if(~not_ended)
        conditions = [self.present[shift], started, not_ended]
        model.add_bool_and(conditions).only_enforce_if(covers)
        model.add_bool_or([~condition for condition in conditions]).only_enforce_if(~covers)
        return covers

    def _add_contract_hours(self, employee: Employee) -> None:
        worked = sum(self.works[employee.id, day, slot] for day in Day for slot in open_slots(day))
        self._require_hours(employee, worked, slots_to_work(employee, self.request.reference))

    def _require_hours(self, employee: Employee, worked: cp_model.LinearExprT, due: int) -> None:
        self.model.add(worked == due)

    def _add_trades(self) -> None:
        for trade in self.request.trades:
            for k in SHIFTS_PER_DAY:
                self.model.add(self.present[trade.off, trade.day, k] == 0)
            if can_come(self.employees[trade.on], trade.day):  # else the absence wins
                self.model.add(self.present[trade.on, trade.day, 0] == 1)

    def _add_coverage(self) -> None:
        pharmacists = [e.id for e in self.request.employees if e.role is Role.PHARMACIST]
        for day in Day:
            if day in self.request.closed_days:
                continue
            for slot in open_slots(day):
                on_site = self._headcount(self.employees, day, slot)
                for peak in self.request.peaks:
                    if peak.day is day and to_minutes(peak.start) <= slot < to_minutes(peak.end):
                        self._require_staff(StaffNeeded.STAFF, day, slot, on_site, peak.staff)
                if day is not Day.SATURDAY and slot >= CLOSING_FROM:
                    self._require_staff(StaffNeeded.STAFF, day, slot, on_site, 3)
                # During the team meeting everyone is on site but not at the counter.
                if (
                    self.request.team_preferences.tuesday_meeting
                    and day is Day.TUESDAY
                    and slot in MEETING_SLOTS
                ):
                    continue
                self._require_staff(StaffNeeded.STAFF, day, slot, on_site, 2)
                pharmacists_on_site = self._headcount(pharmacists, day, slot)
                self._require_staff(StaffNeeded.PHARMACIST, day, slot, pharmacists_on_site, 1)

    def _require_staff(
        self, who: StaffNeeded, day: Day, slot: int, on_site: cp_model.LinearExprT, minimum: int
    ) -> None:
        self.model.add(on_site >= minimum)

    def _headcount(self, employee_ids: Iterable[str], day: Day, slot: int) -> cp_model.LinearExprT:
        return cp_model.LinearExpr.sum([self.works[e, day, slot] for e in employee_ids])

    # Individual rules, hard when mandatory

    def _add_rule(self, rule: Rule) -> None:
        by_day = {
            day: self._violation(rule, day) for day in Day if applies(rule, self.request.week, day)
        }
        if rule.priority is Priority.MANDATORY:
            for day, terms in by_day.items():
                self._require_rule(rule, day, terms)
        else:
            self.unmet[rule.id] = by_day
            self.cost += [
                PRIORITY_WEIGHTS[rule.priority] * term
                for terms in by_day.values()
                for term in terms
            ]

    def _require_rule(self, rule: Rule, day: Day, terms: list[cp_model.LinearExprT]) -> None:
        for term in terms:
            self.model.add(term == 0)

    def _violation(self, rule: Rule, day: Day) -> list[cp_model.LinearExprT]:
        """Terms that are all zero exactly when the rule is met that day."""
        works = {slot: self.works[rule.employee_id, day, slot] for slot in open_slots(day)}
        match rule:
            case MaxDailyHours():
                over = self.model.new_int_var(0, len(works), "")
                self.model.add(over >= sum(works.values()) - hours_to_slots(rule.hours))
                return [over]
            case MustBePresent() if not can_come(
                self.employees[rule.employee_id], day, rule.moment
            ):
                return []  # an absence wins
            case MustBePresent():
                wanted = [var for slot, var in works.items() if in_moment(slot, rule.moment)]
                return [1 - self._any(wanted)]
            case _:
                return [var for slot, var in works.items() if blocks(rule, slot)]

    def _any(self, variables: list[cp_model.IntVar]) -> cp_model.IntVar:
        result = self.model.new_bool_var("")
        self.model.add_max_equality(result, variables)
        return result

    # Soft objective

    def _add_wishes(self) -> None:
        self._add_team_preferences()
        self._add_stability()
        self._add_objective()

    def _add_team_preferences(self) -> None:
        model, wanted = self.model, self.request.team_preferences
        if wanted.three_at_opening:
            for day in WEEKDAYS:
                for slot in THREE_PEOPLE_SLOTS:
                    three = model.new_bool_var("")
                    model.add(self._headcount(self.employees, day, slot) >= 3).only_enforce_if(
                        three
                    )
                    self.cost.append(-THREE_AT_OPENING_WEIGHT * three)
        if wanted.peaks:
            self.cost += [
                -PEAK_WEIGHT * self.works[employee, day, slot]
                for employee in self.employees
                for day in PEAK_DAYS
                for slot in open_slots(day)
                if any(start <= slot < end for start, end in PEAKS)
            ]
        for employee in self.employees:
            if wanted.tuesday_meeting:
                attends = model.new_bool_var("")
                for slot in MEETING_SLOTS:
                    model.add_implication(attends, self.works[employee, Day.TUESDAY, slot])
                self.cost.append(-MEETING_WEIGHT * attends)
            if wanted.consecutive_rest:
                saturday, monday = (
                    self._any([self.works[employee, day, slot] for slot in open_slots(day)])
                    for day in (Day.SATURDAY, Day.MONDAY)
                )
                both = model.new_bool_var("")
                model.add(both >= saturday + monday - 1)
                self.cost.append(REST_WEIGHT * both)

    def _add_stability(self) -> None:
        current = self.request.reference if self.request.current is None else self.request.current
        for employee in self.request.employees:
            planned = current.get(employee.id, {})
            by_day = self.changes[employee.id] = {}
            for day in Day:
                changes = by_day[day] = []
                for slot in open_slots(day):
                    if is_away(employee, day, slot):
                        continue
                    works = self.works[employee.id, day, slot]
                    was_planned = is_covered(planned.get(day, []), slot)
                    changes.append(1 - works if was_planned else works)
                self.cost += [STABILITY_WEIGHT * change for change in changes]

    def _add_objective(self) -> None:
        """What sets this option apart from the others, on top of everything above."""
        model = self.model
        match self.request.objective:
            case Objective.SHARED_CHANGES:
                most_changed = model.new_int_var(0, sum(len(open_slots(day)) for day in Day), "")
                for by_day in self.changes.values():
                    model.add(most_changed >= sum(sum(changes) for changes in by_day.values()))
                self.cost.append(MOST_CHANGED_WEIGHT * most_changed)
            case Objective.EVEN_DAYS:
                for employee in self.employees:
                    longest_day = model.new_int_var(0, 2 * MAX_SHIFT_SLOTS, "")
                    for day in Day:
                        worked = sum(self.works[employee, day, slot] for slot in open_slots(day))
                        model.add(longest_day >= worked)
                    self.cost.append(LONGEST_DAY_WEIGHT * longest_day)
            case Objective.FEWEST_CHANGES:
                for by_day in self.changes.values():
                    for changes in by_day.values():
                        changed = model.new_bool_var("")
                        for change in changes:
                            model.add(changed >= change)
                        self.cost.append(CHANGED_DAY_WEIGHT * changed)

    # Solution

    def _run(self, time_limit: float) -> tuple[cp_model.CpSolver, Status]:
        solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = time_limit
        solver.parameters.num_workers = 4
        code = solver.solve(self.model)
        if code not in _STATUSES:
            raise RuntimeError(f"CP-SAT refused the model: {solver.status_name(code)}")
        return solver, _STATUSES[code]

    def solve(self, time_limit: float) -> SolveResponse:
        solver, status = self._run(time_limit)
        if status in (Status.INFEASIBLE, Status.TIMEOUT):
            return SolveResponse(status=status)

        unmet = [self._report(solver, rule) for rule in self.request.rules if rule.id in self.unmet]
        return SolveResponse(
            status=status,
            schedule={
                employee: {day: self._shifts(solver, employee, day) for day in Day}
                for employee in self.employees
            },
            met_preferences=[item.rule_id for item in unmet if item.amount == 0],
            unmet_preferences=[item for item in unmet if item.amount > 0],
            changed_slots=sum(
                solver.value(change)
                for by_day in self.changes.values()
                for changes in by_day.values()
                for change in changes
            ),
        )

    def _shifts(self, solver: cp_model.CpSolver, employee: str, day: Day) -> list[Shift]:
        slots = open_slots(day)
        shifts = []
        for k in SHIFTS_PER_DAY:
            key = (employee, day, k)
            if solver.value(self.present[key]):
                first = slots[solver.value(self.starts[key])]
                last = slots[solver.value(self.ends[key]) - 1]
                shifts.append(Shift(start=to_time(first), end=to_time(last + SLOT_MINUTES)))
        return shifts

    def _report(self, solver: cp_model.CpSolver, rule: Rule) -> UnmetPreference:
        amounts = {
            day: sum(solver.value(term) for term in terms)
            for day, terms in self.unmet[rule.id].items()
        }
        reason, overridden_by = explain_unmet(
            rule,
            self.employees[rule.employee_id],
            self.request.rules,
            self.request.week,
            self.request.reference,
        )
        return UnmetPreference(
            rule_id=rule.id,
            days=[day for day, amount in amounts.items() if amount],
            amount=sum(amounts.values()),
            reason=reason,
            overridden_by=overridden_by,
        )
