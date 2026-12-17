# PROJECT NULL — Database Architecture & Migrations

PROJECT NULL uses a single-user local-first **SQLite** database (`data/null.db`) configured with:
- `PRAGMA foreign_keys = ON`
- `PRAGMA journal_mode = WAL`
- `PRAGMA synchronous = NORMAL`
- Versioned SQL migrations tracked in `schema_migrations`.

Large CSV/JSON/Parquet payloads are written under `data/artifacts/` and referenced by relative path + SHA-256 checksum rather than stored as BLOBs inside SQLite.

## Migration History
1. **[001_initial_schema.sql](../backend/app/db/migrations/001_initial_schema.sql)**: Core 21 normalized tables (`profiles`, `projects`, `investigations`, `external_sources`, `datasets`, `observations`, `representations`, `transformations`, `hypotheses`, `experiments`, `discoveries`, `discovery_branches`, `relationships`, `research_collections`, `collection_items`, `annotations`, `app_settings`, `observer_sessions`, `observer_permissions`, `observer_audit_log`, `world_events`).
2. **[002_scientific_discovery_engine.sql](../backend/app/db/migrations/002_scientific_discovery_engine.sql)**: Adds `structural_comparisons`, `invariant_checks`, `candidate_patterns`, `whatif_simulations`, `constellations`, `constellation_members`, `research_missions`, `async_jobs`, plus multi-trial experiment columns (`expected_outcome`, `effect_size`, `confidence_interval_json`, `n_trials`) and `software_version_json` on `transformations`.
3. **[003_world_graph_and_observer.sql](../backend/app/db/migrations/003_world_graph_and_observer.sql)**: Adds source monitoring fields on `external_sources`, multi-clock & geographic fields on `world_events`, and new tables `topics`, `world_entities`, `world_event_entities`, `extracted_claims`, `source_retrieval_history`, `global_pattern_candidates`, `relevance_preferences`, `relevance_links`, `observer_state`, `observer_suggestions`, `observer_preferences`.

## Backup, Restore & Integrity
Managed in [backup.py](../backend/app/db/backup.py):
- **Integrity Check** (`GET /api/v1/system/integrity`): Runs `PRAGMA integrity_check`, `PRAGMA foreign_key_check`, observation `checksum_sha256` verification, and artifact presence checks.
- **Hot SQLite Backup** (`POST /api/v1/system/backups`): Uses `sqlite3.Connection.backup` into `data/backups/`.
- **Safe Restore** (`POST /api/v1/system/restore/{backup_file}`): Verifies backup integrity and creates a pre-restore snapshot before restoring.
- **Portable Archive** (`GET /api/v1/system/export`, `POST /api/v1/system/import`): Exports/imports all 32 tables in `project-null-archive-v1` JSON format.
