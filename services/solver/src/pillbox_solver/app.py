import os
import secrets
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException

from pillbox_solver.explain import explain
from pillbox_solver.schemas import ExplainResponse, SolveRequest, SolveResponse
from pillbox_solver.solver import solve


def require_token(authorization: Annotated[str, Header()] = "") -> None:
    """Refuses strangers when SOLVER_TOKEN is set: the Space has a public address."""
    token = os.environ.get("SOLVER_TOKEN")
    if token and not secrets.compare_digest(authorization.encode(), f"Bearer {token}".encode()):
        raise HTTPException(401)


# No interactive docs: only the API calls this service.
app = FastAPI(title="pillbox solver", docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/solve", dependencies=[Depends(require_token)])
def solve_week(request: SolveRequest) -> SolveResponse:
    return solve(request)


@app.post("/explain", dependencies=[Depends(require_token)])
def explain_week(request: SolveRequest) -> ExplainResponse:
    return explain(request)
