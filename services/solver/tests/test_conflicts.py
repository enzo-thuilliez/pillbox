"""The web app's warnings about contradictory rules agree with the solver, on the same cases."""

import json
from pathlib import Path
from typing import Any

import pytest
from test_solver import changed

from pillbox_solver.schemas import Status
from pillbox_solver.solver import WeekModel

CASES = json.loads((Path(__file__).parents[3] / "packages/schema/test/conflicts.json").read_text())


class _AnySchedule(WeekModel):
    def _add_wishes(self) -> None:
        """Only whether a schedule exists matters here."""


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["name"])
def test_a_warning_means_no_schedule(case: dict[str, Any]) -> None:
    rules = [
        {"id": f"R{index}", "priority": "mandatory", **rule}
        for index, rule in enumerate(case["rules"])
    ]
    status = _AnySchedule(changed(rules=rules)).solve(time_limit=20).status
    assert status is (Status.INFEASIBLE if case["conflicts"] else Status.OPTIMAL)
