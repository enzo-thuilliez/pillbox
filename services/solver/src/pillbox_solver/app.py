from fastapi import FastAPI

from pillbox_solver.schemas import SolveRequest, SolveResponse
from pillbox_solver.solver import solve

app = FastAPI(title="pillbox solver")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/solve")
def solve_week(request: SolveRequest) -> SolveResponse:
    return solve(request)
