"""Request and response of POST /solve.

They mirror packages/schema/src/solver.ts, the source of truth (ADR-004); tests/test_contract.py
fails when the two differ.

Unknown fields are rejected and IDs must look like `E3`, so a name or a free-text note cannot
reach the solver by mistake (ADR-007).
"""

from enum import StrEnum
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from pillbox_solver.calendar import Day, to_minutes

EmployeeId = Annotated[str, StringConstraints(pattern=r"^E[0-9]+$")]
RuleId = Annotated[str, StringConstraints(pattern=r"^R[0-9]+$")]
HalfHour = Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[03]0$")]
Week = Literal["A", "B"]


class Role(StrEnum):
    PHARMACIST = "pharmacist"
    TECHNICIAN = "technician"
    STUDENT = "student"


class Priority(StrEnum):
    MANDATORY = "mandatory"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class Moment(StrEnum):
    ALL_DAY = "all_day"
    MORNING = "morning"
    AFTERNOON = "afternoon"


class _Model(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        frozen=True,
        # The response always has every field: say so in the JSON Schema.
        json_schema_serialization_defaults_required=True,
    )


class Shift(_Model):
    start: HalfHour
    end: HalfHour

    @model_validator(mode="after")
    def _ends_after_it_starts(self) -> Self:
        if to_minutes(self.end) <= to_minutes(self.start):
            raise ValueError("a shift must end after it starts")
        return self


WeekSchedule = dict[EmployeeId, dict[Day, list[Shift]]]


class AbsentHours(_Model):
    """Part of a day away."""

    day: Day
    start: HalfHour
    end: HalfHour


class Employee(_Model):
    """Someone the solver places. Staff with fixed hours are not part of the problem."""

    id: EmployeeId
    role: Role
    contract_hours: float = Field(ge=0, le=60, multiple_of=0.5)
    extra_hours: float = Field(
        default=0,
        ge=-60,
        le=60,
        multiple_of=0.5,
        description="Accepted by the user for this week; negative for fewer hours.",
    )
    absent_days: frozenset[Day] = frozenset()
    absent_hours: list[AbsentHours] = Field(default=[], max_length=100)


class _Rule(_Model):
    id: RuleId
    employee_id: EmployeeId
    priority: Priority
    days: frozenset[Day] = Field(default=frozenset(), description="Empty means every day.")
    week: Week | None = Field(default=None, description="Null means both weeks.")


class Unavailable(_Rule):
    type: Literal["unavailable"]
    moment: Moment = Moment.ALL_DAY


class NotAfter(_Rule):
    type: Literal["not_after"]
    time: HalfHour


class NotBefore(_Rule):
    type: Literal["not_before"]
    time: HalfHour


class DayOff(_Rule):
    type: Literal["day_off"]


class MaxDailyHours(_Rule):
    type: Literal["max_daily_hours"]
    hours: float = Field(gt=0, le=12, multiple_of=0.5)


class MustBePresent(_Rule):
    type: Literal["must_be_present"]
    moment: Moment = Moment.ALL_DAY


Rule = Annotated[
    Unavailable | NotAfter | NotBefore | DayOff | MaxDailyHours | MustBePresent,
    Field(discriminator="type"),
]


class Peak(_Model):
    """A one-off need for more staff than the usual minimum. Always met."""

    day: Day
    start: HalfHour
    end: HalfHour
    staff: int = Field(ge=1, le=20)


class DayTrade(_Model):
    """One day of a swap: `off` gives it away and `on` works instead. Always met."""

    day: Day
    off: EmployeeId
    on: EmployeeId


class TeamPreferences(_Model):
    """Pharmacy-wide preferences. Hard constraints are deliberately not listed: they are
    always on."""

    three_at_opening: bool = True
    peaks: bool = True
    tuesday_meeting: bool = True
    consecutive_rest: bool = True


class Objective(StrEnum):
    """What an option favours. Hard constraints and preferences are the same for all."""

    FEWEST_CHANGES = "fewest_changes"
    SHARED_CHANGES = "shared_changes"
    EVEN_DAYS = "even_days"


class SolveRequest(_Model):
    week: Week
    objective: Objective = Objective.FEWEST_CHANGES
    employees: list[Employee] = Field(min_length=1, max_length=50)
    rules: list[Rule] = Field(default=[], max_length=500)
    reference: WeekSchedule = Field(
        default={},
        description="Usual schedule; tells how many hours an absence takes off the contract.",
    )
    current: WeekSchedule | None = Field(
        default=None,
        description="Schedule the result stays close to, when it is no longer the reference.",
    )
    closed_days: frozenset[Day] = Field(
        default=frozenset(),
        description="Nobody works, and the hours planned that day come off the contract.",
    )
    peaks: list[Peak] = Field(default=[], max_length=100)
    trades: list[DayTrade] = Field(default=[], max_length=100)
    team_preferences: TeamPreferences = TeamPreferences()

    @model_validator(mode="after")
    def _ids_are_consistent(self) -> Self:
        employee_ids = {employee.id for employee in self.employees}
        if len(employee_ids) != len(self.employees):
            raise ValueError("employee ids must be unique")
        if len({rule.id for rule in self.rules}) != len(self.rules):
            raise ValueError("rule ids must be unique")
        if not {rule.employee_id for rule in self.rules} <= employee_ids:
            raise ValueError("a rule targets an unknown employee")
        if not {id for trade in self.trades for id in (trade.off, trade.on)} <= employee_ids:
            raise ValueError("a trade has an unknown employee")
        if not self.reference.keys() <= employee_ids:
            raise ValueError("the reference schedule has an unknown employee")
        if self.current is not None and not self.current.keys() <= employee_ids:
            raise ValueError("the current schedule has an unknown employee")
        return self


class Status(StrEnum):
    OPTIMAL = "optimal"
    FEASIBLE = "feasible"
    INFEASIBLE = "infeasible"
    TIMEOUT = "timeout"


class Reason(StrEnum):
    """Most likely cause of an unmet preference: a heuristic, not a proof."""

    CONTRACT_HOURS = "contract_hours"
    PHARMACIST_COVERAGE = "pharmacist_coverage"
    HIGHER_PRIORITY_RULE = "higher_priority_rule"
    STAFFING = "staffing"


class UnmetPreference(_Model):
    rule_id: RuleId
    days: list[Day]
    amount: int = Field(description="Half-hours over the limit; missed days for must_be_present.")
    reason: Reason
    overridden_by: RuleId | None = None


class StaffNeeded(StrEnum):
    PHARMACIST = "pharmacist"
    STAFF = "staff"


class BlockingRule(_Model):
    rule_id: RuleId
    days: list[Day]


class BlockingHours(_Model):
    employee_id: EmployeeId
    extra_hours: float = Field(
        multiple_of=0.5, description="Hours to work over the contract; negative when under it."
    )


class MissingStaff(_Model):
    who: StaffNeeded
    day: Day
    start: HalfHour
    end: HalfHour
    missing: int = Field(ge=1)


class ExplainResponse(_Model):
    """The least that has to give for a schedule to exist. Another choice may work as well."""

    status: Status = Field(description="`feasible` when a smaller change may do.")
    rules: list[BlockingRule] = []
    hours: list[BlockingHours] = []
    staff: list[MissingStaff] = []


class SolveResponse(_Model):
    status: Status
    schedule: WeekSchedule | None = None
    met_preferences: list[RuleId] = []
    unmet_preferences: list[UnmetPreference] = []
    changed_slots: int = Field(default=0, description="Half-hours that differ from the reference.")
