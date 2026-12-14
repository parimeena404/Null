# PROJECT NULL

A local-first, offline-capable scientific exploration and discovery environment built around epistemic honesty: preserving raw observations independently of interpretations, supporting multiple coexisting hypotheses, tracking mathematical transformations as branching parallel universes, and running reproducible computational experiments.

## Architecture Highlights
- **Seven Interconnected Worlds**: Observatory (3D/2D), Structure Room, Parallel Universes, Experiment Chamber, Memory Vault, Observer, and World Graph — plus Discovery Wall (default landing) and Settings.
- **Local-First Storage**: Normalized SQLite (`WAL` mode + foreign keys + versioned migrations) paired with local Parquet/JSON artifact storage and full export/backup/restore/integrity verification.
- **Scientific Compute**: Python 3.12 + FastAPI + NumPy + SciPy + NetworkX + Pandas + PyArrow.
- **Frontend**: React 18 + TypeScript + Vite + Tailwind CSS + React Three Fiber + React Flow + uPlot.

## Quick Start
See [ARCHITECTURE.md](docs/ARCHITECTURE.md) and [MILESTONES.md](docs/MILESTONES.md).
