# PROJECT NULL — Scientific Methodology & Epistemic Safeguards

## 1. Epistemic Discipline
PROJECT NULL distinguishes raw empirical or synthetic observations from interpretations at every layer:
- **Raw data is immutable**: checksummed with SHA-256 at ingestion and stored independently of labels, units, or hypotheses.
- **Anonymization caveats**: metadata-hidden representations strip titles, sources, units, and calendar timestamps for blind structural comparison, but structural fingerprints (sample counts, value discretization, domain ranges) can still leak contextual clues.
- **Correlation vs. Mechanism**: a high Pearson, Spearman, cosine, DTW, spectral, or entropy similarity score indicates mathematical proximity under a specific metric—never proof of shared causation or physical mechanism.

## 2. Transformation Groups & Invariants
Invariance is never claimed unconditionally. The Invariant Explorer evaluates exact numerical deltas against a user-configured floating-point tolerance (`tolerance`) strictly under a named transformation group:
- **Scale group (`x -> c * x`)**: preserves permutation entropy, spectral entropy, skewness, kurtosis, and correlation structure; changes mean, std, and min/max.
- **Translation group (`x -> x + b`)**: preserves std, IQR, permutation entropy, spectral entropy, and trend slope; shifts mean and bounds.
- **Symmetric permutation group (`S_N`)**: preserves marginal distribution (mean, std, median, KS/Wasserstein distance) while destroying autocorrelation, spectral concentration, and ordinal determinism.
- **Graph node relabeling**: preserves degree distribution, clustering, path length, and Laplacian spectrum.

## 3. Multiple-Comparison & Negative-Control Protocol
- **Candidate Pattern Detector** evaluates each 1D series against seeded random permutation surrogates (`n=25` negative controls) before flagging ordinal determinism.
- Pairwise cross-system scans apply **Benjamini–Hochberg False Discovery Rate (FDR)** `q`-value adjustment to reduce spurious multi-comparison hits.
- Every detected item enters the `CANDIDATE` stage and must pass `INVESTIGATING -> TESTED -> REPLICATED` (or `REJECTED` / `UNRESOLVED`) before promotion.

## 4. What-If Simulations vs. Observations
Controlled simulations in the **What-If Universe** perturb one condition while holding others fixed under stated ceteris paribus assumptions. Every simulation payload is explicitly flagged `is_simulation: true` and cannot overwrite empirical observations.

## 5. Quality Assurance Benchmarks
The built-in QA suite (`/api/v1/engine/qa/run`) verifies detection accuracy, negative-control false-positive rate (white noise, permuted series, Erdős–Rényi random graphs), deterministic seed reproducibility, parameter sensitivity, and execution latency on low-resource hardware.
