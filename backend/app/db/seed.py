"""Idempotent database seeding for PROJECT NULL initial research environment."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sklearn.datasets import load_iris

from app.config import ARTIFACTS_DIR, SEEDS_DIR, ensure_directories
from app.db.connection import db_transaction
from app.engines.experiments import run_experiment_trials
from app.engines.missions_engine import generate_research_missions
from app.engines.parallel_universe import apply_transformation
from app.engines.synthetic_datasets import (
    generate_chaotic_logistic_map,
    generate_noisy_chirp_signal,
    generate_periodic_coupled_oscillator,
    generate_prime_gap_sequence,
    generate_random_walk_brownian,
    generate_scale_free_network,
)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _write_iris_seed_csv() -> tuple[Path, str, int]:
    """Export the classic UCI Iris dataset (CC BY 4.0) locally with verified provenance."""
    ensure_directories()
    iris = load_iris(as_frame=True)
    df = iris.frame.copy()
    species_map = {i: name for i, name in enumerate(iris.target_names)}
    df["species"] = df["target"].map(species_map)
    csv_path = SEEDS_DIR / "uci_iris_fisher_1936.csv"
    df.to_csv(csv_path, index=False)
    digest = hashlib.sha256(csv_path.read_bytes()).hexdigest()
    return csv_path, digest, len(df)


def seed_initial_world(db_path: Path | None = None) -> dict[str, Any]:
    """Seed initial profile, sample investigation, datasets, observations, hypotheses, and world graph."""
    ensure_directories()
    now = _now()

    with db_transaction(db_path) as conn:
        existing_profiles = conn.execute("SELECT COUNT(*) FROM profiles").fetchone()[0]
        if existing_profiles > 0:
            return {"seeded": False, "reason": "database already initialized"}

        profile_id = "prof_primary"
        project_id = "proj_null_observatory"
        inv_sample_id = "inv_regime_transition"
        inv_unclassified_id = "inv_unknown_signals"

        conn.execute(
            "INSERT INTO profiles (id, name, role, preferences_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (profile_id, "Lead Researcher", "principal_investigator", json.dumps({"unit_system": "SI"}), now, now),
        )

        conn.execute(
            "INSERT INTO projects (id, profile_id, title, description, status, metadata_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                project_id,
                profile_id,
                "Foundational Dynamics & Structure",
                "Local-first research workspace exploring periodicity, deterministic chaos, stochasticity, and network topology.",
                "active",
                json.dumps({"domain": "interdisciplinary"}),
                now,
                now,
            ),
        )

        conn.execute(
            "INSERT INTO investigations (id, project_id, title, question, epistemic_stage, status, is_sample, metadata_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                inv_sample_id,
                project_id,
                "Harmonic vs Chaotic Regime Investigation",
                "How do spectral peaks and permutation entropy distinguish coupled oscillators, chaotic maps, and stochastic walks under controlled transformations?",
                "experiment",
                "active",
                1,
                json.dumps({"featured": True}),
                now,
                now,
            ),
        )

        conn.execute(
            "INSERT INTO investigations (id, project_id, title, question, epistemic_stage, status, is_sample, metadata_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                inv_unclassified_id,
                project_id,
                "Unclassified Structural Anomalies",
                "Preserve anomalous series and network motifs before assigning premature theoretical labels.",
                "raw_observation",
                "active",
                0,
                json.dumps({}),
                now,
                now,
            ),
        )

        # External source: UCI Machine Learning Repository (Iris)
        uci_src_id = "src_uci_iris"
        conn.execute(
            "INSERT INTO external_sources (id, name, source_type, url, license, citation, checksum_sha256, retrieved_at, metadata_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                uci_src_id,
                "UCI Machine Learning Repository — Iris Dataset",
                "public_repository",
                "https://archive.ics.uci.edu/dataset/53/iris",
                "CC BY 4.0",
                "Fisher, R. A. (1936). The use of multiple measurements in taxonomic problems. Annals of Eugenics, 7(2), 179-188.",
                "",
                now,
                json.dumps({"verified_offline_bundle": "scikit-learn.datasets.load_iris"}),
                now,
            ),
        )

        iris_csv_path, iris_sha, iris_rows = _write_iris_seed_csv()
        iris_ds_id = "ds_uci_iris"
        conn.execute(
            "INSERT INTO datasets (id, project_id, external_source_id, name, description, origin_class, format, license, provenance_json, artifact_path, checksum_sha256, row_count, column_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                iris_ds_id,
                project_id,
                uci_src_id,
                "Iris Botanical Measurements (1936)",
                "Real-world empirical botanical morphometrics (sepal/petal length & width across 150 specimens).",
                "real_world",
                "csv",
                "CC BY 4.0",
                json.dumps({"citation": "Fisher 1936", "source_url": "https://archive.ics.uci.edu/dataset/53/iris"}),
                str(iris_csv_path),
                iris_sha,
                iris_rows,
                6,
                now,
                now,
            ),
        )

        # Seed real-world observation extracted from Iris sepal length series
        iris_data = load_iris()
        sepal_lengths = [round(float(v), 3) for v in iris_data.data[:, 0]]
        iris_payload = json.dumps({"values": sepal_lengths, "feature": "sepal length (cm)", "sample_count": len(sepal_lengths)})
        obs_iris_id = "obs_iris_sepal"
        conn.execute(
            """INSERT INTO observations
               (id, investigation_id, dataset_id, title, data_type, epistemic_stage, classification_status,
                origin_class, source, observed_at, coordinates_json, units, uncertainty_json,
                raw_payload_json, artifact_path, checksum_sha256, metadata_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                obs_iris_id,
                inv_sample_id,
                iris_ds_id,
                "Iris Sepal Length Empirical Distribution",
                "sequence",
                "raw_observation",
                "empirical_morphometric",
                "real_world",
                "UCI ML Repository (Fisher 1936)",
                "1936-09-01T00:00:00Z",
                None,
                "cm",
                json.dumps({"measurement_resolution": 0.1}),
                iris_payload,
                str(iris_csv_path),
                _sha256(iris_payload),
                json.dumps({"license": "CC BY 4.0", "n_species": 3}),
                now,
                now,
            ),
        )

        # Synthetic benchmark observations (clearly tagged synthetic!)
        synthetic_specs = [
            ("obs_oscillator", inv_sample_id, "validated_result", "periodic_system", generate_periodic_coupled_oscillator()),
            ("obs_logistic", inv_sample_id, "candidate_pattern", "unclassified", generate_chaotic_logistic_map()),
            ("obs_brownian", inv_sample_id, "raw_observation", "unclassified", generate_random_walk_brownian()),
            ("obs_chirp", inv_unclassified_id, "raw_observation", "unclassified", generate_noisy_chirp_signal()),
            ("obs_network", inv_sample_id, "extracted_feature", "complex_network", generate_scale_free_network()),
            ("obs_prime_gaps", inv_unclassified_id, "unresolved_question", "unclassified", generate_prime_gap_sequence()),
        ]

        for obs_id, inv_id, stage, cls_status, gen in synthetic_specs:
            ds_id = f"ds_{obs_id}"
            payload_str = json.dumps(gen["payload"])
            digest = _sha256(payload_str)
            conn.execute(
                "INSERT INTO datasets (id, project_id, external_source_id, name, description, origin_class, format, license, provenance_json, artifact_path, checksum_sha256, row_count, column_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    ds_id,
                    project_id,
                    None,
                    gen["title"],
                    f"Synthetic mathematical generator: {gen['mechanism']}",
                    "synthetic",
                    "json",
                    "MIT / Local Generated",
                    json.dumps({"mechanism": gen["mechanism"], "parameters": gen["parameters"], "seed": gen["seed"]}),
                    "",
                    digest,
                    len(gen["payload"].get("values", gen["payload"].get("nodes", []))),
                    1,
                    now,
                    now,
                ),
            )
            conn.execute(
                """INSERT INTO observations
                   (id, investigation_id, dataset_id, title, data_type, epistemic_stage, classification_status,
                    origin_class, source, observed_at, coordinates_json, units, uncertainty_json,
                    raw_payload_json, artifact_path, checksum_sha256, metadata_json, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    obs_id,
                    inv_id,
                    ds_id,
                    gen["title"],
                    gen["data_type"],
                    stage,
                    cls_status,
                    "synthetic",
                    f"Synthetic Engine ({gen['mechanism']})",
                    now,
                    None,
                    gen["units"],
                    json.dumps({"numerical_precision": "float64"}),
                    payload_str,
                    None,
                    digest,
                    json.dumps({"mechanism": gen["mechanism"], "parameters": gen["parameters"], "seed": gen["seed"]}),
                    now,
                    now,
                ),
            )

        # Coexisting hypotheses (demonstrating competing explanations)
        hypotheses_seed = [
            (
                "hyp_periodic_peaks",
                inv_sample_id,
                "obs_oscillator",
                "Dual-Harmonic Spectral Dominance",
                "The coupled oscillator signal concentrates >85% of spectral energy within two narrow FFT frequency bands.",
                "hypothesis",
                "supported",
                0.92,
                "dynamics_regime",
                "Analytical expectation from dual-frequency superposition.",
            ),
            (
                "hyp_logistic_random_vs_chaos",
                inv_sample_id,
                "obs_logistic",
                "Low-Dimensional Deterministic Chaos vs IID Noise",
                "Although visually erratic, the logistic orbit exhibits substantially lower permutation entropy than a shuffled surrogate universe.",
                "hypothesis",
                "coexisting",
                0.76,
                "chaos_vs_noise",
                "Permuting the series destroys temporal determinism while preserving marginal distribution.",
            ),
            (
                "hyp_logistic_pure_random",
                inv_sample_id,
                "obs_logistic",
                "Null Hypothesis: Memoryless Stochastic Process",
                "The logistic orbit is indistinguishable from an independent identically distributed sequence.",
                "hypothesis",
                "coexisting",
                0.24,
                "chaos_vs_noise",
                "Maintained explicitly as an alternative falsifiable explanation.",
            ),
            (
                "hyp_prime_gap_drift",
                inv_unclassified_id,
                "obs_prime_gaps",
                "Prime Gap Non-Stationary Dispersion",
                "Average prime gaps grow slowly with index while remaining highly irregular locally.",
                "unresolved_question",
                "unresolved",
                0.55,
                "number_theory",
                "Open exploratory question for Structure Room inspection.",
            ),
        ]
        for row in hypotheses_seed:
            conn.execute(
                """INSERT INTO hypotheses
                   (id, investigation_id, observation_id, title, statement, epistemic_stage, status, confidence, competing_group, rationale, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (*row, now, now),
            )

        # Seed end-to-end Parallel Universes + Reproducible Experiments for Discovery Genome
        osc_gen = generate_periodic_coupled_oscillator()
        tx_z = apply_transformation(osc_gen["payload"], "time_series", "normalize_zscore", {}, seed=42)
        tx_z_json = json.dumps(tx_z["payload"])
        conn.execute(
            """INSERT INTO transformations
               (id, observation_id, parent_transformation_id, universe_name, operation, params_json,
                seed, lineage_depth, output_summary_json, output_payload_json, artifact_path, checksum_sha256, software_version_json, created_at)
               VALUES (?, ?, NULL, ?, 'normalize_zscore', '{}', 42, 1, ?, ?, NULL, ?, ?, ?)""",
            (
                "univ_osc_zscore",
                "obs_oscillator",
                "Oscillator Z-Normalized",
                json.dumps({"stats": tx_z["summary"], "delta": tx_z["delta"]}),
                tx_z_json,
                _sha256(tx_z_json),
                json.dumps(tx_z.get("software_version", {})),
                now,
            ),
        )

        tx_perm = apply_transformation(tx_z["payload"], "time_series", "permute", {}, seed=42)
        tx_perm_json = json.dumps(tx_perm["payload"])
        conn.execute(
            """INSERT INTO transformations
               (id, observation_id, parent_transformation_id, universe_name, operation, params_json,
                seed, lineage_depth, output_summary_json, output_payload_json, artifact_path, checksum_sha256, software_version_json, created_at)
               VALUES (?, ?, ?, ?, 'permute', '{}', 42, 2, ?, ?, NULL, ?, ?, ?)""",
            (
                "univ_osc_permuted",
                "obs_oscillator",
                "univ_osc_zscore",
                "Permuted Spectral Negative Control",
                json.dumps({"stats": tx_perm["summary"], "delta": tx_perm["delta"]}),
                tx_perm_json,
                _sha256(tx_perm_json),
                json.dumps(tx_perm.get("software_version", {})),
                now,
            ),
        )

        exp_fft = run_experiment_trials(
            "periodicity_fft_test", osc_gen["payload"], "time_series", {"min_peak_fraction": 0.20}, seed=42, n_trials=1
        )
        conn.execute(
            """INSERT INTO experiments
               (id, investigation_id, hypothesis_id, observation_id, transformation_id, title, method,
                variables_json, parameters_json, seed, status, outcome, metrics_json, comparison_json,
                reproducibility_json, notes, expected_outcome, effect_size, confidence_interval_json, n_trials, created_at)
               VALUES (?, ?, ?, ?, NULL, ?, 'periodicity_fft_test', '{}', ?, 42, ?, ?, ?, '{}', ?, ?, ?, ?, ?, 1, ?)""",
            (
                "exp_osc_fft_seed",
                inv_sample_id,
                "hyp_periodic_peaks",
                "obs_oscillator",
                "FFT Harmonic Peak Validation (Coupled Oscillator)",
                json.dumps({"min_peak_fraction": 0.20}),
                exp_fft["status"],
                exp_fft["outcome"],
                json.dumps(exp_fft["metrics"]),
                json.dumps(exp_fft["reproducibility"]),
                "Baseline positive validation before permutation negative control.",
                "validated",
                exp_fft.get("effect_size"),
                json.dumps(exp_fft.get("confidence_interval", {})),
                now,
            ),
        )

        exp_ctrl = run_experiment_trials(
            "periodicity_fft_test", tx_perm["payload"], "time_series", {"min_peak_fraction": 0.20}, seed=42, n_trials=1
        )
        conn.execute(
            """INSERT INTO experiments
               (id, investigation_id, hypothesis_id, observation_id, transformation_id, title, method,
                variables_json, parameters_json, seed, status, outcome, metrics_json, comparison_json,
                reproducibility_json, notes, expected_outcome, effect_size, confidence_interval_json, n_trials, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'periodicity_fft_test', '{}', ?, 42, ?, ?, ?, '{}', ?, ?, ?, ?, ?, 1, ?)""",
            (
                "exp_osc_perm_control",
                inv_sample_id,
                "hyp_periodic_peaks",
                "obs_oscillator",
                "univ_osc_permuted",
                "Negative Control: Permuted Surrogate FFT Test",
                json.dumps({"min_peak_fraction": 0.20}),
                exp_ctrl["status"],
                exp_ctrl["outcome"],
                json.dumps(exp_ctrl["metrics"]),
                json.dumps(exp_ctrl["reproducibility"]),
                "Confirms spectral peak disappears when temporal ordering is destroyed.",
                "refuted",
                exp_ctrl.get("effect_size"),
                json.dumps(exp_ctrl.get("confidence_interval", {})),
                now,
            ),
        )

        # Sample discoveries & collection
        conn.execute(
            """INSERT INTO discoveries
               (id, investigation_id, experiment_id, observation_id, title, summary, epistemic_stage, verification_status, importance_score, tags_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                "disc_spectral_signature",
                inv_sample_id,
                "exp_osc_fft_seed",
                "obs_oscillator",
                "Bimodal Frequency Lock in Coupled Oscillator",
                "FFT decomposition cleanly recovers the 1.20 Hz and 2.75 Hz modes and fails as expected on the permuted negative control.",
                "validated_result",
                "validated",
                0.88,
                json.dumps(["fft", "periodicity", "synthetic_benchmark", "replicated"]),
                now,
                now,
            ),
        )
        conn.execute(
            """INSERT INTO discovery_branches
               (id, investigation_id, parent_branch_id, discovery_id, name, rationale, status, created_at)
               VALUES (?, ?, NULL, ?, ?, ?, 'active', ?)""",
            (
                "branch_chaos_followup",
                inv_sample_id,
                "disc_spectral_signature",
                "Compare Spectral Lock Against Logistic Chaos",
                "Test whether permutation entropy separates deterministic chaos from coupled harmonic oscillation.",
                now,
            ),
        )
        conn.execute(
            """INSERT INTO discoveries
               (id, investigation_id, experiment_id, observation_id, title, summary, epistemic_stage, verification_status, importance_score, tags_json, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                "disc_prime_anomaly",
                inv_unclassified_id,
                None,
                "obs_prime_gaps",
                "Unresolved Local Burstiness in Prime Gaps",
                "Consecutive prime gaps show intermittent spikes alongside twin-prime minima; mechanism under investigation.",
                "unresolved_question",
                "unresolved",
                0.71,
                json.dumps(["number_theory", "unresolved"]),
                now,
                now,
            ),
        )

        col_id = "col_foundations"
        conn.execute(
            "INSERT INTO research_collections (id, project_id, title, description, color_token, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (col_id, project_id, "Core Dynamical Benchmarks", "Curated real-world and synthetic systems for comparative testing.", "cyan", now, now),
        )
        for oid in ("obs_iris_sepal", "obs_oscillator", "obs_logistic", "obs_network"):
            conn.execute(
                "INSERT INTO collection_items (id, collection_id, item_type, item_id, added_at) VALUES (?, ?, ?, ?, ?)",
                (f"ci_{oid}", col_id, "observation", oid, now),
            )

        # Conservative default Observer permissions (all user-controlled)
        perms = [
            ("can_read_observations", 1, "Allow Observer to inspect stored observations and computed mathematical features."),
            ("can_suggest_hypotheses", 1, "Allow Observer to propose candidate hypotheses and experiments for user approval."),
            ("can_propose_transformations", 1, "Allow Observer to recommend Parallel Universe transformations."),
            ("can_execute_safe_experiments", 0, "Allow Observer to run deterministic offline statistical tests automatically."),
            ("can_query_external_web", 0, "Allow Observer to query external internet sources when online."),
        ]
        for key, enabled, desc in perms:
            conn.execute(
                "INSERT INTO observer_permissions (permission_key, enabled, description, updated_at) VALUES (?, ?, ?, ?)",
                (key, enabled, desc, now),
            )

        conn.execute(
            "INSERT INTO observer_sessions (id, investigation_id, title, provider, status, messages_json, recommendations_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                "obsess_default",
                inv_sample_id,
                "Observatory Command Session",
                "local_rule_engine",
                "active",
                json.dumps([
                    {
                        "role": "observer",
                        "content": "Observer initialized in conservative local-only mode. Ask for structural diagnostics, permutation tests, or experiment suggestions.",
                        "timestamp": now,
                    }
                ]),
                json.dumps([]),
                now,
                now,
            ),
        )

        # Seed World Graph entities & relationships (verified historical/scientific landmarks)
        world_nodes = [
            ("we_uci_ml", uci_src_id, "UCI Machine Learning Repository", "organization", "data_science", "Open benchmark repository hosting curated empirical datasets for reproducible ML research.", "1987-01-01", "USA", "UC Irvine", ["open_data", "benchmarks"]),
            ("we_scipy", None, "SciPy Scientific Computing Ecosystem", "technology", "scientific_computing", "Open-source Python library stack (NumPy, SciPy, NetworkX) powering numerical reproducibility.", "2001-01-01", "Global", "NumFOCUS", ["open_source", "mathematics"]),
            ("we_lorenz_1963", None, "Deterministic Nonperiodic Flow (Lorenz 1963)", "publication", "chaos_theory", "Foundational discovery demonstrating sensitive dependence on initial conditions in low-dimensional ODEs.", "1963-03-01", "USA", "MIT", ["chaos", "attractor"]),
            ("we_shannon_1948", None, "A Mathematical Theory of Communication", "mathematical_finding", "information_theory", "Formalized information entropy and channel capacity.", "1948-07-01", "USA", "Bell Labs", ["entropy", "information"]),
            ("we_ba_network_1999", None, "Emergence of Scaling in Random Networks", "publication", "network_science", "Preferential attachment mechanism generating scale-free degree distributions.", "1999-10-15", "USA", "University of Notre Dame", ["networks", "power_law"]),
            ("we_sqlite", None, "SQLite Local-First Relational Engine", "technology", "systems", "Zero-configuration transactional embedded SQL database ideal for single-user scientific archives.", "2000-08-17", "Global", "Hwaci", ["local_first", "persistence"]),
        ]
        for wid, esrc, title, etype, domain, summary, occ, country, org, tags in world_nodes:
            conn.execute(
                """INSERT INTO world_events
                   (id, external_source_id, title, entity_type, domain, summary, occurred_at, country, organization, tags_json, metadata_json, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (wid, esrc, title, etype, domain, summary, occ, country, org, json.dumps(tags), json.dumps({"seeded": True}), now),
            )

        world_edges = [
            ("rel_wg_1", "world_event", "we_lorenz_1963", "observation", "obs_logistic", "conceptual_lineage", 0.9),
            ("rel_wg_2", "world_event", "we_ba_network_1999", "observation", "obs_network", "generates_model", 0.95),
            ("rel_wg_3", "world_event", "we_uci_ml", "observation", "obs_iris_sepal", "hosts_dataset", 1.0),
            ("rel_wg_4", "world_event", "we_shannon_1948", "world_event", "we_lorenz_1963", "informs_entropy_analysis", 0.85),
            ("rel_wg_5", "world_event", "we_scipy", "world_event", "we_sqlite", "complements_local_stack", 0.8),
        ]
        for rid, st, sid, tt, tid, rtype, w in world_edges:
            conn.execute(
                "INSERT INTO relationships (id, source_type, source_id, target_type, target_id, relation_type, weight, evidence_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (rid, st, sid, tt, tid, rtype, w, json.dumps({"source": "initial_seed"}), now),
            )

        # Default application settings including onboarding state
        default_settings = {
            "performance_tier": "auto",
            "onboarding": {"completed": False, "skipped": False, "current_step": 0},
            "observer_provider": {"active": "local_rule_engine", "ollama_url": "http://127.0.0.1:11434", "model": ""},
            "theme": {"reduced_motion": False, "show_3d_grid": True},
        }
        for k, v in default_settings.items():
            conn.execute(
                "INSERT INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
                (k, json.dumps(v), now),
            )

        generate_research_missions(conn, investigation_id=inv_sample_id)

        return {"seeded": True, "profile_id": profile_id, "project_id": project_id}
