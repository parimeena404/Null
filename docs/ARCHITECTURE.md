# PROJECT NULL — Architecture Plan

## 1. Hardware & Resource Baseline (Observed)
Inspected on target Windows 11 host:
- OS: Windows 11 (AMD64)
- Logical CPUs: 12
- Total Physical RAM: 7.75 GB (available RAM observed ~0.81 GB under active desktop load)
- Disk Free: ~244 GB on `C:`
- Installed Runtimes: Python 3.12.6 (with NumPy 2.2.0, SciPy 1.14.1, NetworkX 3.4.2, Pandas 2.2.3, PyArrow 20.0.0, Pydantic 2.10.4, Pytest 9.1.1), Node.js v22.12.0, npm 10.9.0.

### Resource Optimization Strategy
1. Reuse existing global scientific Python packages via `.venv --system-site-packages` (only adding `fastapi`, `uvicorn`, `python-multipart`, `httpx` — < 20 MB additional disk footprint).
2. Keep frontend bundle minimal (< 180 MB `node_modules`, ~350–500 KB gzipped production bundle) using React 18, Vite, Tailwind CSS, uPlot (~45 KB), React Flow, and Three.js / React Three Fiber with adaptive DPR (`[1, 1.5]`), low-triangle geometry, instanced meshes, and automatic 2D tactical fallback when `low_resource` mode is active or WebGL is constrained.
3. Offload quick client-side sequence previews to a Web Worker and run authoritative, reproducible NumPy/SciPy/NetworkX computations in FastAPI.
4. Use SQLite in WAL mode with foreign keys enabled, parameterized queries, explicit transaction boundaries, and filesystem storage (`data/artifacts/`) for larger tabular Parquet/JSON payloads.

## 2. Epistemic Architecture
NULL never forces an observation into a premature category. Every scientific object tracks its epistemic stage:
1. `raw_observation` — Immutable raw payload, source, timestamp, coordinates, units, uncertainty.
2. `mathematical_representation` — Sequences, time-series, matrices, graphs, or event logs derived without altering raw data.
3. `extracted_feature` — Computed invariants, spectra, centralities, entropy, eigenvalues.
4. `candidate_pattern` — Detected periodicity, power-law signature, trend, or structural motif.
5. `hypothesis` — Testable, coexisting explanatory statement (`proposed`, `testing`, `supported`, `refuted`, `inconclusive`, `coexisting`).
6. `experiment` — Parameterized, seeded computational test bound to hypothesis + observation/universe.
7. `validated_result` — Independently reproduced and logged empirical outcome.
8. `unresolved_question` — Open anomaly or conflicting evidence preserved for investigation.

## 3. System Layers
- **Storage Layer (`backend/app/db/`)**: Versioned SQL migrations (`schema_migrations`), normalized 20-table SQLite schema, SHA-256 artifact registry, backup/restore/integrity verification.
- **Scientific Compute Layer (`backend/app/engines/`)**:
  - `hardware.py`: Live CPU, RAM, disk, and runtime probe + adaptive tier recommendation.
  - `ingestion.py`: CSV, JSON, sequence, matrix, graph, and event log parser with uncertainty/unit/provenance preservation.
  - `math_structure.py`: Spectral FFT, autocorrelation, permutation entropy, trend estimation, matrix SVD/eigendecomposition/rank, NetworkX topology/centrality/Laplacian metrics.
  - `parallel_universe.py`: Deterministic, lineage-tracked counterfactual transformations (normalization, reversal, scaling, seeded permutation, SNR-controlled noise, resampling, slicing, graph rewiring/thresholding).
  - `experiments.py`: Reproducible statistical & dynamical tests (periodicity peak test, Mann-Kendall trend test, Shapiro-Wilk normality, permutation-entropy vs surrogate chaos test, Pearson/Spearman correlation, linear/polynomial residual F-test, small-world/scale-free graph test).
  - `synthetic_datasets.py`: Explicit mathematically generated benchmarks (periodic, logistic/Lorenz chaotic, Brownian/Gaussian random, noisy chirp, Fibonacci-mod/Thue-Morse, Barabási–Albert/Watts–Strogatz graphs, prime gaps).
  - `observer_engine.py`: User-governed companion command router, permission gatekeeper, audit logger, and modular local LLM provider interface.
- **API Layer (`backend/app/routers/`)**: Typed FastAPI endpoints with Pydantic v2 contracts under `/api/v1`.
- **Frontend Layer (`frontend/src/`)**: 9 interconnected destinations (`Discovery Wall`, `Observatory`, `World Graph`, `Structure Room`, `Parallel Universes`, `Experiment Chamber`, `Memory Vault`, `Observer`, `Settings`) unified by `InvestigationContext` and `OnboardingContext`.

## 4. Estimated Dependency & Installation Size
| Component | Packages | Estimated Disk Footprint |
|---|---|---|
| Python Virtualenv (reusing system site-packages) | `fastapi`, `uvicorn[standard]`, `python-multipart`, `httpx` | ~18 MB |
| Frontend Dependencies (`node_modules`) | `react`, `react-dom`, `lucide-react`, `three`, `@react-three/fiber`, `@react-three/drei`, `@xyflow/react`, `uplot`, `vite`, `tailwindcss`, `typescript`, `vitest` | ~145–180 MB |
| Runtime Data & Seeds | SQLite DB + verified open benchmark seeds + synthetic caches | ~2–5 MB |
| **Total Additional Footprint** | | **~170–205 MB** (well under 0.2% of 128 GB target) |
