"""Why a week has no schedule: the least that has to give for one to exist.

Same model as the solver, but every hard constraint may be broken at a price. Rules give first,
since the pharmacist can change them; then contract hours; missing staff comes last.
"""

from ortools.sat.python import cp_model

from pillbox_solver.calendar import SLOT_MINUTES, Day, hours_to_slots, open_slots, to_time
from pillbox_solver.schemas import (
    BlockingHours,
    BlockingRule,
    Employee,
    ExplainResponse,
    MissingStaff,
    Priority,
    Rule,
    SolveRequest,
    StaffNeeded,
    Status,
)
from pillbox_solver.solver import WeekModel

# The most a person may work in one week, by French law: never suggest more.
MAX_WEEK_SLOTS = hours_to_slots(48)

RULE_PRICE = 1  # per day the rule gives
HOURS_PRICE = 50  # per half-hour off the contract
STAFF_PRICE = 1000  # per person missing during a half-hour


def explain(request: SolveRequest, time_limit: float = 15) -> ExplainResponse:
    mandatory = [rule for rule in request.rules if rule.priority is Priority.MANDATORY]
    return _RelaxedModel(request.model_copy(update={"rules": mandatory})).explain(time_limit)


class _RelaxedModel(WeekModel):
    def __init__(self, request: SolveRequest) -> None:
        self.broken_rules: dict[tuple[str, Day], cp_model.IntVar] = {}
        self.hour_gaps: dict[str, tuple[cp_model.IntVar, cp_model.IntVar]] = {}
        self.missing: dict[tuple[StaffNeeded, Day, int], list[cp_model.IntVar]] = {}
        super().__init__(request)

    def _require_hours(self, employee: Employee, worked: cp_model.LinearExprT, due: int) -> None:
        short = self.model.new_int_var(0, due, "")
        over = self.model.new_int_var(0, max(0, MAX_WEEK_SLOTS - due), "")
        self.model.add(worked == due - short + over)
        self.hour_gaps[employee.id] = short, over
        self.cost += [HOURS_PRICE * short, HOURS_PRICE * over]

    def _require_staff(
        self, who: StaffNeeded, day: Day, slot: int, on_site: cp_model.LinearExprT, minimum: int
    ) -> None:
        missing = self.model.new_int_var(0, minimum, "")
        self.model.add(on_site >= minimum - missing)
        # Several minimums may apply to the same slot: closing time, peaks.
        self.missing.setdefault((who, day, slot), []).append(missing)
        self.cost.append(STAFF_PRICE * missing)

    def _require_rule(self, rule: Rule, day: Day, terms: list[cp_model.LinearExprT]) -> None:
        broken = self.broken_rules[rule.id, day] = self.model.new_bool_var("")
        for term in terms:
            self.model.add(term == 0).only_enforce_if(~broken)
        self.cost.append(RULE_PRICE * broken)

    def _add_wishes(self) -> None:
        """Only whether a schedule exists matters here, not how good it is."""

    def explain(self, time_limit: float) -> ExplainResponse:
        solver, status = self._run(time_limit)
        if status not in (Status.OPTIMAL, Status.FEASIBLE):
            return ExplainResponse(status=status)
        rules: dict[str, list[Day]] = {}
        for (rule_id, day), broken in self.broken_rules.items():
            if solver.value(broken):
                rules.setdefault(rule_id, []).append(day)
        extra = {
            employee_id: solver.value(over) - solver.value(short)
            for employee_id, (short, over) in self.hour_gaps.items()
        }
        return ExplainResponse(
            status=status,
            rules=[BlockingRule(rule_id=rule_id, days=days) for rule_id, days in rules.items()],
            hours=[
                BlockingHours(employee_id=employee_id, extra_hours=slots * SLOT_MINUTES / 60)
                for employee_id, slots in extra.items()
                if slots
            ],
            staff=self._missing_staff(solver),
        )

    def _missing_staff(self, solver: cp_model.CpSolver) -> list[MissingStaff]:
        """Consecutive half-hours that miss as many people become one period."""
        periods: list[MissingStaff] = []
        for who in StaffNeeded:
            for day in Day:
                for slot in open_slots(day):
                    missing = max(
                        (solver.value(var) for var in self.missing.get((who, day, slot), [])),
                        default=0,
                    )
                    if not missing:
                        continue
                    start, end = to_time(slot), to_time(slot + SLOT_MINUTES)
                    last = periods[-1] if periods else None
                    if last and (last.who, last.day, last.end, last.missing) == (
                        who,
                        day,
                        start,
                        missing,
                    ):
                        periods[-1] = last.model_copy(update={"end": end})
                    else:
                        periods.append(
                            MissingStaff(who=who, day=day, start=start, end=end, missing=missing)
                        )
        return periods
