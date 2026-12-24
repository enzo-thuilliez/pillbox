from fastapi import FastAPI

from pillbox_solver.explain import explain
from pillbox_solver.schemas import ExplainResponse, SolveRequest, SolveResponse
from pillbox_solver.solver import solve

app = FastAPI(title="pillbox solver")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/solve")
def solve_week(request: SolveRequest) -> SolveResponse:
    return solve(request)


@app.post("/explain")
def explain_week(request: SolveRequest) -> ExplainResponse:
    return explain(request)
