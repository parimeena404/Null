-- PROJECT NULL Initial Normalized Schema (v1)
-- Preserves raw observations independently of mathematical representations,
-- branching transformations, coexisting hypotheses, and reproducible experiments.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'researcher',
    preferences_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS investigations (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    question TEXT NOT NULL DEFAULT '',
    epistemic_stage TEXT NOT NULL DEFAULT 'raw_observation',
    status TEXT NOT NULL DEFAULT 'active',
    is_sample INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS external_sources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    source_type TEXT NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    license TEXT NOT NULL DEFAULT 'unspecified',
    citation TEXT NOT NULL DEFAULT '',
    checksum_sha256 TEXT NOT NULL DEFAULT '',
    retrieved_at TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS datasets (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    external_source_id TEXT REFERENCES external_sources(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    origin_class TEXT NOT NULL CHECK (origin_class IN ('real_world', 'synthetic', 'hybrid', 'unknown')),
    format TEXT NOT NULL,
    license TEXT NOT NULL DEFAULT 'unspecified',
    provenance_json TEXT NOT NULL DEFAULT '{}',
    artifact_path TEXT NOT NULL DEFAULT '',
    checksum_sha256 TEXT NOT NULL DEFAULT '',
    row_count INTEGER NOT NULL DEFAULT 0,
    column_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observations (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    dataset_id TEXT REFERENCES datasets(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'unknown',
    epistemic_stage TEXT NOT NULL DEFAULT 'raw_observation',
    classification_status TEXT NOT NULL DEFAULT 'unclassified',
    origin_class TEXT NOT NULL DEFAULT 'unknown' CHECK (origin_class IN ('real_world', 'synthetic', 'hybrid', 'unknown')),
    source TEXT NOT NULL DEFAULT 'user_input',
    observed_at TEXT NOT NULL,
    coordinates_json TEXT,
    units TEXT,
    uncertainty_json TEXT,
    raw_payload_json TEXT NOT NULL,
    artifact_path TEXT,
    checksum_sha256 TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS representations (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
    rep_type TEXT NOT NULL,
    label TEXT NOT NULL,
    epistemic_stage TEXT NOT NULL DEFAULT 'mathematical_representation',
    summary_json TEXT NOT NULL DEFAULT '{}',
    features_json TEXT NOT NULL DEFAULT '{}',
    artifact_path TEXT,
    parameters_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transformations (
    id TEXT PRIMARY KEY,
    observation_id TEXT NOT NULL REFERENCES observations(id) ON DELETE CASCADE,
    parent_transformation_id TEXT REFERENCES transformations(id) ON DELETE CASCADE,
    universe_name TEXT NOT NULL,
    operation TEXT NOT NULL,
    params_json TEXT NOT NULL DEFAULT '{}',
    seed INTEGER,
    lineage_depth INTEGER NOT NULL DEFAULT 1,
    output_summary_json TEXT NOT NULL DEFAULT '{}',
    output_payload_json TEXT,
    artifact_path TEXT,
    checksum_sha256 TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hypotheses (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE CASCADE,
    observation_id TEXT REFERENCES observations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    statement TEXT NOT NULL,
    epistemic_stage TEXT NOT NULL DEFAULT 'hypothesis',
    status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'testing', 'supported', 'refuted', 'inconclusive', 'coexisting', 'unresolved')),
    confidence REAL,
    competing_group TEXT,
    rationale TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experiments (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE CASCADE,
    hypothesis_id TEXT REFERENCES hypotheses(id) ON DELETE SET NULL,
    observation_id TEXT REFERENCES observations(id) ON DELETE SET NULL,
    transformation_id TEXT REFERENCES transformations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    method TEXT NOT NULL,
    variables_json TEXT NOT NULL DEFAULT '{}',
    parameters_json TEXT NOT NULL DEFAULT '{}',
    seed INTEGER,
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    outcome TEXT NOT NULL DEFAULT 'inconclusive' CHECK (outcome IN ('validated', 'refuted', 'inconclusive', 'failed', 'error')),
    metrics_json TEXT NOT NULL DEFAULT '{}',
    comparison_json TEXT NOT NULL DEFAULT '{}',
    reproducibility_json TEXT NOT NULL DEFAULT '{}',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discoveries (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE CASCADE,
    experiment_id TEXT REFERENCES experiments(id) ON DELETE SET NULL,
    observation_id TEXT REFERENCES observations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    epistemic_stage TEXT NOT NULL DEFAULT 'candidate_pattern',
    verification_status TEXT NOT NULL DEFAULT 'investigating' CHECK (verification_status IN ('investigating', 'validated', 'refuted', 'unresolved')),
    importance_score REAL NOT NULL DEFAULT 0.5,
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discovery_branches (
    id TEXT PRIMARY KEY,
    investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
    parent_branch_id TEXT REFERENCES discovery_branches(id) ON DELETE SET NULL,
    discovery_id TEXT REFERENCES discoveries(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    rationale TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relationships (
    id TEXT PRIMARY KEY,
    source_type TEXT NOT NULL,
    source_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    relation_type TEXT NOT NULL,
    weight REAL NOT NULL DEFAULT 1.0,
    evidence_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS research_collections (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    color_token TEXT NOT NULL DEFAULT 'cyan',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collection_items (
    id TEXT PRIMARY KEY,
    collection_id TEXT NOT NULL REFERENCES research_collections(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL,
    item_id TEXT NOT NULL,
    added_at TEXT NOT NULL,
    UNIQUE(collection_id, item_type, item_id)
);

CREATE TABLE IF NOT EXISTS annotations (
    id TEXT PRIMARY KEY,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT 'researcher',
    content TEXT NOT NULL,
    epistemic_tag TEXT NOT NULL DEFAULT 'note',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observer_sessions (
    id TEXT PRIMARY KEY,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'local_rule_engine',
    status TEXT NOT NULL DEFAULT 'active',
    messages_json TEXT NOT NULL DEFAULT '[]',
    recommendations_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observer_permissions (
    permission_key TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observer_audit_log (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES observer_sessions(id) ON DELETE SET NULL,
    command TEXT NOT NULL,
    permission_key TEXT NOT NULL,
    allowed INTEGER NOT NULL,
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS world_events (
    id TEXT PRIMARY KEY,
    external_source_id TEXT REFERENCES external_sources(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    domain TEXT NOT NULL DEFAULT 'science',
    summary TEXT NOT NULL DEFAULT '',
    occurred_at TEXT NOT NULL,
    country TEXT,
    organization TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

-- Indexes for fast local queries across all 7 worlds
CREATE INDEX IF NOT EXISTS idx_observations_investigation ON observations(investigation_id);
CREATE INDEX IF NOT EXISTS idx_observations_stage ON observations(epistemic_stage);
CREATE INDEX IF NOT EXISTS idx_observations_type ON observations(data_type);
CREATE INDEX IF NOT EXISTS idx_representations_obs ON representations(observation_id);
CREATE INDEX IF NOT EXISTS idx_transformations_obs ON transformations(observation_id);
CREATE INDEX IF NOT EXISTS idx_transformations_parent ON transformations(parent_transformation_id);
CREATE INDEX IF NOT EXISTS idx_hypotheses_investigation ON hypotheses(investigation_id);
CREATE INDEX IF NOT EXISTS idx_experiments_investigation ON experiments(investigation_id);
CREATE INDEX IF NOT EXISTS idx_experiments_hypothesis ON experiments(hypothesis_id);
CREATE INDEX IF NOT EXISTS idx_experiments_obs ON experiments(observation_id);
CREATE INDEX IF NOT EXISTS idx_discoveries_investigation ON discoveries(investigation_id);
CREATE INDEX IF NOT EXISTS idx_relationships_source ON relationships(source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_relationships_target ON relationships(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_annotations_target ON annotations(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_world_events_type ON world_events(entity_type);
