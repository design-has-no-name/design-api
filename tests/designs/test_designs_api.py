"""HTTP tests for the designs API."""

from uuid import uuid4

from fastapi.testclient import TestClient


def test_create_get_and_update_design_canvas(api_client: TestClient) -> None:
    create_response = api_client.post("/api/v1/designs", json={"title": "URL shortener"})

    assert create_response.status_code == 201
    created = create_response.json()
    assert created["title"] == "URL shortener"
    assert created["canvas"]["root_board_id"] == "root"
    assert created["canvas"]["boards"] == [
        {
            "id": "root",
            "name": "System",
            "mode": "architecture",
            "modules": [],
            "boundaries": [],
            "bounded_contexts": [],
            "artifacts": [],
            "connections": [],
        }
    ]

    design_id = created["id"]
    get_response = api_client.get(f"/api/v1/designs/{design_id}")

    assert get_response.status_code == 200
    assert get_response.json()["id"] == design_id

    canvas = {
        "root_board_id": "root",
        "boards": [
            {
                "id": "root",
                "name": "System",
                "modules": [
                    {
                        "id": "api",
                        "name": "Public API",
                        "responsibility": "Owns external HTTP contracts.",
                        "kind": "gateway",
                        "position": {"x": 100.0, "y": 200.0},
                        "status": "accepted",
                        "plugs": [
                            {
                                "id": "requests",
                                "name": "Requests",
                                "side": "left",
                                "role": "provided",
                                "status": "defined",
                                "interface_kind": "http",
                                "offset": 0.5,
                                "contract": {
                                    "inputs": "HTTP request",
                                    "outputs": "HTTP response",
                                    "errors": "4xx, 5xx",
                                    "invariants": "Validated HTTP requests",
                                },
                            }
                        ],
                    }
                ],
                "bounded_contexts": [
                    {
                        "id": "api-context",
                        "name": "API Context",
                        "position": {"x": 80.0, "y": 180.0},
                        "size": {"width": 260.0, "height": 160.0},
                        "opacity": 0.2,
                        "collapsed": True,
                        "child_ids": ["api"],
                    }
                ],
                "artifacts": [
                    {
                        "id": "figma-flow",
                        "name": "Figma flow",
                        "kind": "link",
                        "target_type": "interface",
                        "target_id": "requests",
                        "url": "https://example.com/flow",
                        "description": "Attached flow artifact.",
                        "position": {"x": 420.0, "y": 120.0},
                    }
                ],
                "connections": [],
            }
        ],
    }
    patch_response = api_client.patch(
        f"/api/v1/designs/{design_id}/canvas",
        json={"canvas": canvas},
    )

    assert patch_response.status_code == 200
    patched_canvas = patch_response.json()["canvas"]
    module = patched_canvas["boards"][0]["modules"][0]
    plug = module["plugs"][0]
    assert patched_canvas["root_board_id"] == canvas["root_board_id"]
    assert module["id"] == "api"
    assert module["kind"] == "gateway"
    assert module["position"] == {"x": 100.0, "y": 200.0}
    assert module["nested_board_id"] is None
    assert plug["side"] == "left"
    assert plug["role"] == "provided"
    assert plug["interface_kind"] == "http"
    assert plug["contract"]["invariants"] == "Validated HTTP requests"
    assert patched_canvas["boards"][0]["bounded_contexts"][0]["child_ids"] == ["api"]
    assert patched_canvas["boards"][0]["artifacts"][0]["target_id"] == "requests"


def test_design_contract_exports(api_client: TestClient) -> None:
    canvas = {
        "root_board_id": "root",
        "boards": [
            {
                "id": "root",
                "name": "System",
                "modules": [
                    {
                        "id": "api",
                        "name": "Public API",
                        "responsibility": "Owns external HTTP contracts.",
                        "position": {"x": 100.0, "y": 200.0},
                        "plugs": [
                            {
                                "id": "requests",
                                "name": "Requests",
                                "side": "left",
                                "role": "provided",
                                "interface_kind": "http",
                                "contract": {
                                    "inputs": "POST /api/v1/widgets { name }",
                                    "outputs": "201 { id, name }",
                                    "errors": "400 invalid",
                                    "invariants": "Request is validated.",
                                },
                            }
                        ],
                    }
                ],
                "connections": [],
            }
        ],
    }
    create_response = api_client.post(
        "/api/v1/designs",
        json={"title": "Widget API", "canvas": canvas},
    )
    design_id = create_response.json()["id"]

    openapi = api_client.get(f"/api/v1/designs/{design_id}/exports/openapi")
    postman = api_client.get(f"/api/v1/designs/{design_id}/exports/postman")
    mock_kit = api_client.get(f"/api/v1/designs/{design_id}/exports/mock-kit")

    assert openapi.status_code == 200
    assert "/api/v1/widgets" in openapi.json()["paths"]
    assert postman.status_code == 200
    assert postman.json()["item"][0]["request"]["method"] == "POST"
    assert mock_kit.status_code == 200
    assert "mock_0" in mock_kit.json()["script"]


def test_list_designs_returns_bounded_items(api_client: TestClient) -> None:
    api_client.post("/api/v1/designs", json={"title": "First design"})
    api_client.post("/api/v1/designs", json={"title": "Second design"})

    response = api_client.get("/api/v1/designs", params={"limit": 1})

    assert response.status_code == 200
    body = response.json()
    assert len(body["items"]) == 1
    assert "id" in body["items"][0]
    assert body["items"][0]["title"] in {"First design", "Second design"}
    assert body["next_cursor"] is None


def test_update_design_canvas_rejects_bad_connection(api_client: TestClient) -> None:
    create_response = api_client.post("/api/v1/designs", json={"title": "Ledger"})
    design_id = create_response.json()["id"]
    canvas = {
        "root_board_id": "root",
        "boards": [
            {
                "id": "root",
                "name": "System",
                "modules": [],
                "connections": [
                    {
                        "id": "missing-edge",
                        "source_module_id": "api",
                        "source_plug_id": "out",
                        "target_module_id": "db",
                        "target_plug_id": "in",
                    }
                ],
            }
        ],
    }

    response = api_client.patch(f"/api/v1/designs/{design_id}/canvas", json={"canvas": canvas})

    assert response.status_code == 422
    assert response.json() == {
        "code": "request_validation_failed",
        "message": "Request validation failed.",
        "detail": "One or more request fields are invalid.",
    }


def test_get_design_returns_not_found_error(api_client: TestClient) -> None:
    response = api_client.get(f"/api/v1/designs/{uuid4()}")

    assert response.status_code == 404
    assert response.json() == {
        "code": "design_not_found",
        "message": "Design not found.",
    }
