"""PROJECT NULL FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import ensure_directories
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


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_directories()
    apply_migrations()
    seed_initial_world()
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
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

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
