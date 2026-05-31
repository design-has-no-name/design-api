"""Smoke tests for the application shell."""

from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint_returns_ok() -> None:
    """The health endpoint proves the API app is importable and routable."""
    response = TestClient(app).get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "design-api",
        "environment": "development",
    }
