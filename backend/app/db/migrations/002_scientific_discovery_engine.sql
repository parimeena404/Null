-- PROJECT NULL Scientific Discovery Engine Migration (v2)
-- Adds structural comparison logs, invariant checks, candidate pattern lifecycle,
-- multi-trial experiment metadata, What-If simulations, Knowledge Constellations,
-- Research Missions, and bounded background job tracking.

PRAGMA foreign_keys = ON;

ALTER TABLE experiments ADD COLUMN expected_outcome TEXT NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN effect_size REAL;
ALTER TABLE experiments ADD COLUMN confidence_interval_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE experiments ADD COLUMN n_trials INTEGER NOT NULL DEFAULT 1;

ALTER TABLE transformations ADD COLUMN software_version_json TEXT NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS structural_comparisons (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    method TEXT NOT NULL,
    left_type TEXT NOT NULL,
    left_id TEXT NOT NULL,
    right_type TEXT NOT NULL,
    right_id TEXT NOT NULL,
    parameters_json TEXT NOT NULL DEFAULT '{}',
    result_json TEXT NOT NULL DEFAULT '{}',
    interpretation TEXT NOT NULL DEFAULT '',
    limitations TEXT NOT NULL DEFAULT '',
    sensitivity_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invariant_checks (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
    transformation_id TEXT REFERENCES transformations(id) ON DELETE SET NULL,
    transformation_group TEXT NOT NULL,
    tolerance REAL NOT NULL DEFAULT 1e-3,
    survived_properties_json TEXT NOT NULL DEFAULT '[]',
    lost_properties_json TEXT NOT NULL DEFAULT '[]',
    delta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS candidate_patterns (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    pattern_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    lifecycle_stage TEXT NOT NULL DEFAULT 'CANDIDATE' CHECK (
        lifecycle_stage IN ('OBSERVED', 'CANDIDATE', 'INVESTIGATING', 'TESTED', 'REPLICATED', 'REJECTED', 'UNRESOLVED')
    ),
    source_ids_json TEXT NOT NULL DEFAULT '[]',
    statistical_evidence_json TEXT NOT NULL DEFAULT '{}',
    uncertainty_json TEXT NOT NULL DEFAULT '{}',
    negative_control_json TEXT NOT NULL DEFAULT '{}',
    replication_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS whatif_simulations (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
    scenario_name TEXT NOT NULL,
    simulation_type TEXT NOT NULL,
    assumptions_json TEXT NOT NULL DEFAULT '[]',
    parameters_json TEXT NOT NULL DEFAULT '{}',
    original_summary_json TEXT NOT NULL DEFAULT '{}',
    simulated_summary_json TEXT NOT NULL DEFAULT '{}',
    simulated_payload_json TEXT NOT NULL DEFAULT '{}',
    uncertainty_json TEXT NOT NULL DEFAULT '{}',
    limitations TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS constellations (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    grouping_mode TEXT NOT NULL DEFAULT 'manual' CHECK (grouping_mode IN ('auto_candidate', 'manual')),
    explanation TEXT NOT NULL DEFAULT '',
    metrics_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS constellation_members (
    id TEXT PRIMARY KEY,
    constellation_id TEXT NOT NULL REFERENCES constellations(id) ON DELETE CASCADE,
    member_type TEXT NOT NULL,
    member_id TEXT NOT NULL,
    role_note TEXT NOT NULL DEFAULT '',
    added_at TEXT NOT NULL,
    UNIQUE(constellation_id, member_type, member_id)
);

CREATE TABLE IF NOT EXISTS research_missions (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    mission_type TEXT NOT NULL,
    title TEXT NOT NULL,
    why_exists TEXT NOT NULL,
    supporting_evidence_json TEXT NOT NULL DEFAULT '{}',
    investigation_goal TEXT NOT NULL,
    required_data TEXT NOT NULL DEFAULT '',
    expected_effort TEXT NOT NULL DEFAULT 'low',
    limitations TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'rejected', 'completed')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS async_jobs (
    id TEXT PRIMARY KEY,
    job_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('pending', 'running', 'completed', 'cancelled', 'failed')),
    progress_pct REAL NOT NULL DEFAULT 0.0,
    cancel_requested INTEGER NOT NULL DEFAULT 0,
    result_json TEXT NOT NULL DEFAULT '{}',
    error_message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comparisons_obs ON structural_comparisons(left_id, right_id);
CREATE INDEX IF NOT EXISTS idx_invariants_obs ON invariant_checks(observation_id);
CREATE INDEX IF NOT EXISTS idx_candidates_stage ON candidate_patterns(lifecycle_stage);
CREATE INDEX IF NOT EXISTS idx_whatif_obs ON whatif_simulations(observation_id);
CREATE INDEX IF NOT EXISTS idx_constellation_members ON constellation_members(constellation_id);
CREATE INDEX IF NOT EXISTS idx_missions_status ON research_missions(status);
