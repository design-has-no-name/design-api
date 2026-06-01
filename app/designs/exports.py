"""Contract export builders for persisted designs."""

from dataclasses import dataclass

from app.canvas.schemas import CanvasGraph, InterfacePlug, ModuleNode
from app.designs.schemas import (
    MockEndpoint,
    MockKitExportResponse,
    OpenApiExportResponse,
    OpenApiInfo,
    OpenApiOperation,
    OpenApiPathItem,
    OpenApiRequestBody,
    OpenApiResponseObject,
    PostmanExportResponse,
    PostmanInfo,
    PostmanItem,
    PostmanRequest,
)

HTTP_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE"}


@dataclass(frozen=True)
class ExportEndpoint:
    """Normalized export endpoint derived from one interface."""

    name: str
    method: str
    path: str
    inputs: str
    outputs: str
    errors: str


def build_openapi_export(title: str, canvas: CanvasGraph) -> OpenApiExportResponse:
    """Build a minimal OpenAPI document from HTTP interfaces."""
    paths: dict[str, OpenApiPathItem] = {}
    for endpoint in _http_endpoints(canvas):
        item = paths.setdefault(endpoint.path, OpenApiPathItem())
        operation = OpenApiOperation(
            summary=endpoint.name,
            request_body=OpenApiRequestBody(description=endpoint.inputs),
            responses={
                "200": OpenApiResponseObject(description=endpoint.outputs or "Success"),
                "400": OpenApiResponseObject(description=endpoint.errors or "Client error"),
            },
        )
        _set_path_operation(item, endpoint.method, operation)
    return OpenApiExportResponse(info=OpenApiInfo(title=title), paths=paths)


def build_postman_export(title: str, canvas: CanvasGraph) -> PostmanExportResponse:
    """Build a Postman collection from HTTP interfaces."""
    return PostmanExportResponse(
        info=PostmanInfo(
            name=title,
            schema_url="https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        ),
        item=[
            PostmanItem(
                name=endpoint.name,
                request=PostmanRequest(
                    method=endpoint.method,
                    url=f"{{{{baseUrl}}}}{endpoint.path}",
                    description=endpoint.inputs,
                ),
            )
            for endpoint in _http_endpoints(canvas)
        ],
    )


def build_mock_kit_export(canvas: CanvasGraph) -> MockKitExportResponse:
    """Build copyable mock-server source from all mockable interfaces."""
    endpoints = [
        MockEndpoint(
            name=endpoint.name,
            method=endpoint.method,
            path=endpoint.path,
            inputs=endpoint.inputs,
            outputs=endpoint.outputs,
            errors=endpoint.errors,
        )
        for endpoint in _mockable_endpoints(canvas)
    ]
    return MockKitExportResponse(endpoints=endpoints, script=_mock_script(endpoints))


def _http_endpoints(canvas: CanvasGraph) -> list[ExportEndpoint]:
    endpoints = [
        _endpoint_for(module, plug)
        for module in _modules(canvas)
        for plug in module.plugs
        if plug.interface_kind == "http" and plug.role == "provided"
    ]
    return endpoints


def _mockable_endpoints(canvas: CanvasGraph) -> list[ExportEndpoint]:
    return [
        _endpoint_for(module, plug)
        for module in _modules(canvas)
        for plug in module.plugs
        if plug.role == "provided"
    ]


def _modules(canvas: CanvasGraph) -> list[ModuleNode]:
    return [module for board in canvas.boards for module in board.modules]


def _endpoint_for(module: ModuleNode, plug: InterfacePlug) -> ExportEndpoint:
    method, path = _method_and_path(module, plug)
    return ExportEndpoint(
        name=f"{module.name} - {plug.name}",
        method=method,
        path=path,
        inputs=plug.contract.inputs,
        outputs=plug.contract.outputs,
        errors=plug.contract.errors,
    )


def _method_and_path(module: ModuleNode, plug: InterfacePlug) -> tuple[str, str]:
    for line in plug.contract.inputs.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and parts[0].upper() in HTTP_METHODS and parts[1].startswith("/"):
            return parts[0].upper(), parts[1]
    return "POST", f"/mock/{module.id}/{plug.id}"


def _set_path_operation(
    item: OpenApiPathItem,
    method: str,
    operation: OpenApiOperation,
) -> None:
    method_name = method.lower()
    if method_name == "get":
        item.get = operation
    elif method_name == "put":
        item.put = operation
    elif method_name == "patch":
        item.patch = operation
    elif method_name == "delete":
        item.delete = operation
    else:
        item.post = operation


def _mock_script(endpoints: list[MockEndpoint]) -> str:
    lines = [
        "from fastapi import FastAPI",
        "",
        "app = FastAPI(title='design mock server')",
        "",
    ]
    for index, endpoint in enumerate(endpoints):
        lines.extend(
            [
                f"@app.{endpoint.method.lower()}('{endpoint.path}')",
                f"async def mock_{index}() -> dict[str, str]:",
                f"    return {{'name': {endpoint.name!r}, 'example': {endpoint.outputs!r}}}",
                "",
            ]
        )
    return "\n".join(lines)
