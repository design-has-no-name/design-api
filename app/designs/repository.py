"""Design persistence: the only designs module that touches the database."""

from uuid import UUID

from sqlalchemy import select

from app.canvas.schemas import CanvasGraph
from app.database import get_session_factory
from app.designs.models import DesignRecord
from app.designs.schemas import DesignCreateRequest, DesignResponse


async def create_design(request: DesignCreateRequest) -> DesignResponse:
    """Persist a new design and return its public representation."""
    record = DesignRecord(
        title=request.title,
        canvas=_dump_canvas(request.canvas),
    )
    session_factory = get_session_factory()
    async with session_factory() as session:
        async with session.begin():
            session.add(record)
            await session.flush()
            await session.refresh(record)
        return _to_response(record)


async def get_design(design_id: UUID) -> DesignResponse | None:
    """Fetch one design by id."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        record = await session.get(DesignRecord, design_id)
        if record is None:
            return None
        return _to_response(record)


async def list_designs(limit: int) -> list[DesignResponse]:
    """Fetch a bounded list of recently updated designs."""
    statement = select(DesignRecord).order_by(DesignRecord.updated_at.desc()).limit(limit)
    session_factory = get_session_factory()
    async with session_factory() as session:
        records = (await session.scalars(statement)).all()
        return [_to_response(record) for record in records]


async def update_canvas(design_id: UUID, canvas: CanvasGraph) -> DesignResponse | None:
    """Replace a design's canvas graph."""
    session_factory = get_session_factory()
    async with session_factory() as session:
        async with session.begin():
            record = await session.get(DesignRecord, design_id)
            if record is None:
                return None
            record.canvas = _dump_canvas(canvas)
            await session.flush()
            await session.refresh(record)
        return _to_response(record)


def _to_response(record: DesignRecord) -> DesignResponse:
    return DesignResponse(
        id=record.id,
        title=record.title,
        canvas=CanvasGraph.model_validate(record.canvas),
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _dump_canvas(canvas: CanvasGraph) -> dict[str, object]:
    return {key: value for key, value in canvas.model_dump(mode="json").items()}
