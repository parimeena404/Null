"""Tests for SQLite migrations, seeding, integrity checks, backup, and archive export/import."""

from __future__ import annotations


def test_health_and_migrations(client):
    res = client.get("/api/v1/system/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["counts"]["observations"] >= 7
    assert any(m["version"] == "001_initial_schema" for m in body["migrations"])


def test_hardware_detection(client):
    res = client.get("/api/v1/system/hardware")
    assert res.status_code == 200
    hw = res.json()
    assert hw["logical_cores"] >= 1
    assert hw["recommended_tier"] in ("low_resource", "balanced", "high")


def test_integrity_backup_and_export(client):
    integ = client.get("/api/v1/system/integrity")
    assert integ.status_code == 200
    assert integ.json()["healthy"] is True

    bak = client.post("/api/v1/system/backups?label=pytest")
    assert bak.status_code == 200
    bfile = bak.json()["backup_file"]

    listed = client.get("/api/v1/system/backups")
    assert any(b["backup_file"] == bfile for b in listed.json())

    exported = client.get("/api/v1/system/export")
    assert exported.status_code == 200
    archive = exported.json()
    assert archive["schema_format"] == "project-null-archive-v1"
    assert len(archive["tables"]["observations"]) >= 7

    imp = client.post("/api/v1/system/import", json=archive)
    assert imp.status_code == 200

    rest = client.post(f"/api/v1/system/restore/{bfile}")
    assert rest.status_code == 200
    assert rest.json()["restored_from"] == bfile
