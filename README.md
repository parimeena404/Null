# PROJECT NULL

**A local-first, offline-capable scientific exploration and discovery environment** built around epistemic honesty: preserving raw observations independently of interpretation, representing structures mathematically, branching counterfactual Parallel Universes, running reproducible computational experiments, monitoring source-grounded global developments, and collaborating with a strictly user-governed research companion (**The Observer**).

---

## Core Visual Modes
- **Mode A — Infinite Discovery Wall** (default landing): A dense, multi-column responsive masonry grid displaying real observations, procedural scientific SVG visualizations, discoveries, experiments, parallel universes, emerging candidate patterns, global developments, and personal research boards (**My Universe**).
- **Mode B — Spatial Scientific Universe (3D Observatory)**: An interactive React Three Fiber / Three.js space connecting real stored objects around a central knowledge sphere with keyboard/mouse navigation and automatic 2D fallback for constrained GPUs.

Both modes operate over the exact same SQLite database and shared `InvestigationContext`—selecting an object in one mode keeps it synchronized in the other.

---

## The Seven Interconnected Worlds
1. **The Observatory** (`World 1`): 3D/2D spatial command environment with keyboard navigation (`←`/`→`, `R` reset), node inspection, and quick portals.
2. **The Structure Room** (`World 2`): Mathematical inspection (`uPlot` waveforms, FFT spectra, autocorrelation, phase-space delay embeddings, matrix SVD, NetworkX graph topology), 12-stage pipeline inspector, Universal Converter (Original / Normalized / Alternative / Metadata-Hidden views), Structural Comparison Engine, and Invariant Explorer.
3. **Parallel Universes & What-If Simulator** (`World 3`): Branching counterfactual transformations with full parent-child lineage, overlay/side-by-side comparison, animated branch traversal, and controlled What-If simulations explicitly marked as hypothetical.
4. **The Experiment Chamber** (`World 4`): Coexisting hypotheses, multi-trial seeded statistical experiments (`effect_size`, 95% CIs), Candidate Pattern Detector (negative controls + Benjamini–Hochberg FDR), and Research Mission Generator.
5. **The Memory Vault** (`World 5`): Full-text search, SQLite integrity checks, JSON export/import, deterministic experiment replay, interactive **Discovery Genome** genealogy viewer, and Multi-Clock **Temporal Observatory**.
6. **The Observer** (`World 6`): Floating + full-console bounded research companion with 4 modes (`PASSIVE`, `ASSIST`, `WATCH`, `RESEARCH`), 10 independent intelligence modules, 17 backend-enforced governance rules, and separated Scientific vs. User Preference memories.
7. **The World Graph** (`World 7`): 3D dark-blue Earth-like globe (with honest non-geographic abstract node panel), Knowledge Network (`documented` vs `algorithmic_inferred` edges), Temporal Pathway, Topic Constellations, Explainable Relevance links, and modular public connectors (`arXiv`, `Crossref`, `OpenAlex`, `World Bank`, `NASA RSS`).

---

## Quick Start (Windows 11)
```powershell
# Start FastAPI backend (127.0.0.1:8000) and Vite frontend (localhost:5173)
.\scripts\dev.ps1

# Run full backend pytest, Vitest, and Vite production build checks
.\scripts\verify.ps1
```

---

## Documentation Index
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Windows 11 Installation Guide](docs/WINDOWS_INSTALL.md)
- [Database Schema & Migrations](docs/DATABASE.md)
- [REST API Reference](docs/API.md)
- [Scientific Methodology & Epistemic Safeguards](docs/SCIENTIFIC_METHODOLOGY.md)
- [User Manual](docs/USER_MANUAL.md)
- [Testing, Performance Report & Known Limitations](docs/TESTING_AND_PERFORMANCE_REPORT.md)
- [Implementation Milestones](docs/MILESTONES.md)
