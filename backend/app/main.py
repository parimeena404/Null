"""PROJECT NULL FastAPI application entrypoint."""

from __future__ import annotations

import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.config import DB_PATH, ensure_directories
from app.db.migrate import apply_migrations
from app.db.seed import seed_initial_world
from app.routers import (
    datasets,
    discovery_engine,
    experiments,
    observer,
    observations,
    structure,
    system,
    universes,
    vault,
    world_graph,
)

_INIT_LOCK = threading.Lock()
_INIT_DB_PATH: str | None = None


def ensure_initialized() -> None:
    """Idempotently migrate & seed DB (works in both ASGI lifespan and serverless cold starts)."""
    global _INIT_DB_PATH
    target = str(DB_PATH)
    if _INIT_DB_PATH == target and DB_PATH.exists():
        return
    with _INIT_LOCK:
        if _INIT_DB_PATH == target and DB_PATH.exists():
            return
        ensure_directories()
        apply_migrations()
        seed_initial_world()
        _INIT_DB_PATH = target


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_initialized()
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="PROJECT NULL Scientific Engine",
        version="0.1.0",
        description="Local-first scientific exploration, mathematical inspection, parallel universes, and reproducible experiments.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
        allow_origin_regex=r"https://.*\.vercel\.app",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def lazy_db_init_middleware(request: Request, call_next):
        ensure_initialized()
        return await call_next(request)

    prefix = "/api/v1"
    app.include_router(system.router, prefix=prefix)
    app.include_router(observations.router, prefix=prefix)
    app.include_router(datasets.router, prefix=prefix)
    app.include_router(structure.router, prefix=prefix)
    app.include_router(universes.router, prefix=prefix)
    app.include_router(experiments.router, prefix=prefix)
    app.include_router(vault.router, prefix=prefix)
    app.include_router(observer.router, prefix=prefix)
    app.include_router(world_graph.router, prefix=prefix)
    app.include_router(discovery_engine.router, prefix=prefix)

    return app


app = create_app()
