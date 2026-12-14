"""Pytest fixtures for isolated temporary PROJECT NULL databases."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    data_dir = tmp_path / "data"
    db_path = data_dir / "null.db"
    monkeypatch.setenv("NULL_DATA_DIR", str(data_dir))
    monkeypatch.setenv("NULL_DB_PATH", str(db_path))

    # Reload config and modules using updated env paths
    import importlib
    import app.config as cfg
    importlib.reload(cfg)
    import app.db.connection as conn_mod
    importlib.reload(conn_mod)
    import app.db.migrate as mig_mod
    importlib.reload(mig_mod)
    import app.db.backup as bak_mod
    importlib.reload(bak_mod)
    import app.db.seed as seed_mod
    importlib.reload(seed_mod)
    import app.engines.ingestion as ing_mod
    importlib.reload(ing_mod)
    import app.main as main_mod
    importlib.reload(main_mod)

    with TestClient(main_mod.create_app()) as tc:
        yield tc
