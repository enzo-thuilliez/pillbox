import pytest
from fastapi.testclient import TestClient

from pillbox_solver.app import app


def test_health() -> None:
    response = TestClient(app).get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize("path", ["/solve", "/explain"])
def test_a_token_is_required_once_set(path: str, monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)
    assert client.post(path, json={}).status_code == 422  # no token set: straight to validation

    monkeypatch.setenv("SOLVER_TOKEN", "s3cret")
    assert client.post(path, json={}).status_code == 401
    assert client.post(path, json={}, headers={"Authorization": "Bearer no"}).status_code == 401
    right = {"Authorization": "Bearer s3cret"}
    assert client.post(path, json={}, headers=right).status_code == 422
