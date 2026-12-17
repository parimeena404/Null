# PROJECT NULL — REST API Reference (`/api/v1`)

All endpoints return JSON and validate payloads with Pydantic v2 schemas ([schemas/__init__.py](../backend/app/schemas/__init__.py)).

## System, Hardware & Persistence (`/system`)
- `GET /api/v1/system/health` — Database counts and applied migrations.
- `GET /api/v1/system/hardware` — Live CPU, RAM, disk probe and recommended render tier (`low_resource`, `balanced`, `high`).
- `GET /api/v1/system/settings` / `PUT /api/v1/system/settings/{key}` — Persist UI, onboarding, and tier settings.
- `GET /api/v1/system/integrity` — SQLite, FK, and SHA-256 integrity audit.
- `GET /api/v1/system/backups` / `POST /api/v1/system/backups` / `POST /api/v1/system/restore/{backup_file}`
- `GET /api/v1/system/export` / `POST /api/v1/system/import`

## Discovery Wall, Observations & Collections
- `GET /api/v1/discovery/overview` — Unified feed across investigations, observations, discoveries, hypotheses, experiments, transformations, candidates, suggestions, relationships, collections, and world events.
- `GET /api/v1/observations` / `POST /api/v1/observations` / `POST /api/v1/observations/upload` / `PATCH /api/v1/observations/{id}`
- `POST /api/v1/annotations`
- `POST /api/v1/collections` / `POST /api/v1/collections/{id}/items` / `GET /api/v1/collections/{id}/export`
- `GET /api/v1/datasets` / `GET /api/v1/datasets/synthetic/catalog` / `POST /api/v1/datasets/synthetic/generate`

## Structure Room, Parallel Universes & Experiments
- `GET /api/v1/structure/{observation_id}?save_representation=false`
- `GET /api/v1/universes/operations` / `GET /api/v1/universes/observation/{observation_id}` / `POST /api/v1/universes` / `GET /api/v1/universes/{tx_id}/inspect`
- `GET /api/v1/hypotheses` / `POST /api/v1/hypotheses`
- `GET /api/v1/experiments/methods` / `GET /api/v1/experiments` / `POST /api/v1/experiments/run`
- `GET /api/v1/discoveries` / `POST /api/v1/discoveries`
- `GET /api/v1/vault/search` / `POST /api/v1/vault/experiments/{id}/replay`

## Scientific Discovery Engine (`/engine`)
- `GET /api/v1/engine/pipeline/{observation_id}` — 12-stage pipeline status.
- `GET /api/v1/engine/representations/{observation_id}` — Original, normalized, alternative, and metadata-hidden views.
- `GET /api/v1/engine/compare/methods` / `POST /api/v1/engine/compare` / `GET /api/v1/engine/comparisons`
- `GET /api/v1/engine/invariants/groups` / `POST /api/v1/engine/invariants/check` / `GET /api/v1/engine/invariants/{observation_id}`
- `GET /api/v1/engine/candidates` / `POST /api/v1/engine/candidates/scan` / `PATCH /api/v1/engine/candidates/{id}`
- `GET /api/v1/engine/genome/{discovery_id}` — Complete Discovery Genome genealogy.
- `POST /api/v1/engine/whatif` / `GET /api/v1/engine/whatif/{observation_id}`
- `GET /api/v1/engine/temporal` — Multi-clock chronology & regime change-points.
- `GET /api/v1/engine/constellations` / `POST /api/v1/engine/constellations/auto` / `POST /api/v1/engine/constellations`
- `GET /api/v1/engine/missions` / `POST /api/v1/engine/missions/generate` / `PATCH /api/v1/engine/missions/{id}`
- `POST /api/v1/engine/qa/run` — Scientific QA benchmark suite.

## World Graph (`/world-graph`) & Governed Observer (`/observer`)
- `GET /api/v1/world-graph` / `POST /api/v1/world-graph/events` / `POST /api/v1/world-graph/relationships` / `POST /api/v1/world-graph/topics`
- `PATCH /api/v1/world-graph/sources/{source_id}` / `POST /api/v1/world-graph/sources/{source_id}/refresh` / `POST /api/v1/world-graph/sources/refresh-all`
- `POST /api/v1/world-graph/patterns/analyze` / `GET /api/v1/world-graph/relevance` / `POST /api/v1/world-graph/relevance/{link_id}/decision`
- `GET /api/v1/observer/state` / `PUT /api/v1/observer/mode` / `POST /api/v1/observer/pause` / `POST /api/v1/observer/resume`
- `POST /api/v1/observer/modules/{module_name}` / `POST /api/v1/observer/suggestions/{id}/decision`
- `PUT /api/v1/observer/permissions/{permission_key}` / `POST /api/v1/observer/command`
- `PUT /api/v1/observer/preferences` / `GET /api/v1/observer/preferences/export` / `DELETE /api/v1/observer/preferences/{pref_key}`
