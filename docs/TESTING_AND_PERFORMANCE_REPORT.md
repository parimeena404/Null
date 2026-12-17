# PROJECT NULL — Testing, Performance Report & Known Limitations

## 1. Inspected Target Hardware & Software Baseline
- **OS**: Windows 11 (AMD64, `Windows-11-10.0.26300-SP0`)
- **CPU**: 12 logical processors
- **RAM**: 7.75 GB total physical memory (observed ~0.81 GB available under active desktop load)
- **Storage**: ~244 GB free on `C:`
- **Python**: `3.12.6` (`backend/.venv` size: **21.4 MB** using `--system-site-packages`)
- **Node.js**: `v22.12.0` (`frontend/node_modules` size: **257.1 MB**)

## 2. Automated Test Results (Verified)
### Backend Test Suite (`pytest backend/tests -v`)
**16 / 16 tests passed** across 6 test modules:
- `test_db_migrations.py` (3 tests): health, migrations, hardware profile detection, SQLite integrity/backup/restore/export/import.
- `test_experiments_and_vault.py` (1 test): coexisting hypotheses, determinism surrogate test, failed-experiment logging, Memory Vault search, deterministic experiment replay.
- `test_ingestion_and_observations.py` (3 tests): unclassified raw payload immutability across metadata updates, CSV upload + Parquet artifact generation, synthetic generator endpoint.
- `test_math_and_universes.py` (2 tests): 1D spectral & graph Structure Room analysis, multi-depth Parallel Universe lineage & graph rewiring.
- `test_observer_and_world_graph.py` (2 tests): Observer permission gating/audit logging, World Graph entity/relationship CRUD.
- `test_scientific_discovery_engine.py` (3 tests): 12-stage pipeline, Converter & Metadata-Hidden view, Structural Comparison & assumption rejection, Invariant Explorer (`scale_group` vs `permutation_group`), Candidate scan + lifecycle, Discovery Genome, What-If simulation, Temporal Observatory, Constellations, Research Missions, multi-trial CI, and QA suite.
- `test_world_graph_and_observer_governance.py` (2 tests): All 17 Observer governance/security rules, pause/stop behavior, permanent rejection lock, all 10 Observer modules, mocked public connector retrieval + deduplication + offline error handling, and the full 14-step end-to-end acceptance workflow.

### Frontend Tests & Production Build (`npm test && npm run build`)
- **Vitest**: `1 / 1` passed (`onboarding.test.ts` verifying the 11-step onboarding tour).
- **TypeScript + Vite Production Build (`tsc -b && vite build`)**: 0 TypeScript errors; 2,208 modules transformed cleanly:
  - `dist/index.html`: `0.76 kB` (`gzip: 0.43 kB`)
  - `dist/assets/index-*.css`: `75.98 kB` (`gzip: 13.12 kB`)
  - `dist/assets/charts-*.js`: `52.36 kB` (`gzip: 23.33 kB`)
  - `dist/assets/xyflow-*.js`: `187.84 kB` (`gzip: 61.15 kB`)
  - `dist/assets/index-*.js`: `200.38 kB` (`gzip: 47.90 kB`)
  - `dist/assets/three-*.js`: `1,005.17 kB` (`gzip: 278.81 kB`)

### Live Scientific QA Benchmark & Server Probe
- `POST /api/v1/engine/qa/run` executed live against `uvicorn app.main:app`:
  - **Accuracy**: `1.0` (`100%` across positive controls, white noise & Erdős–Rényi negative controls, scale invariance, and deterministic reproducibility)
  - **False-Positive Rate on Negative Controls**: `0.0` (`0%`)
  - **Benchmark Latency**: `81.63 ms`
- Live `/api/v1/discovery/overview`, `/api/v1/collections`, `/api/v1/world-graph`, and `/api/v1/observer/state` probes all returned HTTP `200`.

## 3. Performance & Resource Safeguards
- Adaptive rendering defaults to `low_resource` when RAM ≤ 8 GB or free RAM < 1.5 GB, capping Three.js DPR to `[1, 1.2]` and star counts to `140` (with 2D tactical fallback).
- Banded Sakoe-Chiba DTW (`max_len <= 600`), bounded candidate scans (`max_observations = 20`), and multi-trial caps (`1..25`) prevent unbounded memory or CPU spikes.

## 4. Known Limitations
1. **External Connector Reachability**: Live public refreshes (`arXiv`, `Crossref`, `OpenAlex`, `World Bank`, `NASA RSS`) require active internet access outside sandboxed networks; when offline, connectors safely record `offline_or_error` without interrupting local exploration.
2. **Local LLM Integration**: The Observer uses a deterministic scoped command registry and 10 mathematical/provenance modules (`local_rule_engine`) rather than bundling a multi-gigabyte local LLM weight file; an Ollama endpoint slot is stored in `app_settings` for optional future connection.
3. **Browser E2E Visual Rendering**: Verification covered TypeScript compilation, Vite bundling, Vitest unit tests, and live FastAPI HTTP probes; interactive headless browser click-through was not separately executed.
4. **Three.js Chunk Size**: The code-split `three` chunk (`278.81 kB` gzipped) exceeds Vite's default 500 kB raw-asset warning threshold (`1,005.17 kB` minified) and loads for Mode B / Globe 3D scenes.
