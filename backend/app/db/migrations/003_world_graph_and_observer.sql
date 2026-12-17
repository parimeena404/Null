-- PROJECT NULL Migration v3: World Graph Global Intelligence & Governed Observer

PRAGMA foreign_keys = ON;

ALTER TABLE external_sources ADD COLUMN connector_type TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE external_sources ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE external_sources ADD COLUMN rate_limit_rpm INTEGER NOT NULL DEFAULT 10;
ALTER TABLE external_sources ADD COLUMN attribution TEXT NOT NULL DEFAULT '';
ALTER TABLE external_sources ADD COLUMN schedule_interval_min INTEGER NOT NULL DEFAULT 0;
ALTER TABLE external_sources ADD COLUMN last_retrieved_at TEXT;
ALTER TABLE external_sources ADD COLUMN last_status TEXT NOT NULL DEFAULT 'idle';
ALTER TABLE external_sources ADD COLUMN last_error TEXT NOT NULL DEFAULT '';

ALTER TABLE world_events ADD COLUMN source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE world_events ADD COLUMN source_kind TEXT NOT NULL DEFAULT 'primary_source';
ALTER TABLE world_events ADD COLUMN publication_time TEXT;
ALTER TABLE world_events ADD COLUMN retrieval_time TEXT;
ALTER TABLE world_events ADD COLUMN topics_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE world_events ADD COLUMN latitude REAL;
ALTER TABLE world_events ADD COLUMN longitude REAL;
ALTER TABLE world_events ADD COLUMN content_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE world_events ADD COLUMN quality_score REAL NOT NULL DEFAULT 0.7;

CREATE TABLE IF NOT EXISTS topics (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    is_custom INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS world_entities (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    country TEXT,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS world_event_entities (
    id TEXT PRIMARY KEY,
    world_event_id TEXT NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    entity_id TEXT NOT NULL REFERENCES world_entities(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'mentioned',
    UNIQUE(world_event_id, entity_id)
);

CREATE TABLE IF NOT EXISTS extracted_claims (
    id TEXT PRIMARY KEY,
    world_event_id TEXT NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    external_source_id TEXT REFERENCES external_sources(id) ON DELETE SET NULL,
    claim_text TEXT NOT NULL,
    source_url TEXT NOT NULL DEFAULT '',
    claim_kind TEXT NOT NULL DEFAULT 'extracted_claim' CHECK (
        claim_kind IN ('primary_source', 'secondary_reporting', 'research_abstract', 'extracted_claim', 'observer_interpretation')
    ),
    confidence REAL NOT NULL DEFAULT 0.6,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_retrieval_history (
    id TEXT PRIMARY KEY,
    external_source_id TEXT NOT NULL REFERENCES external_sources(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    items_fetched INTEGER NOT NULL DEFAULT 0,
    items_new INTEGER NOT NULL DEFAULT 0,
    duplicates_skipped INTEGER NOT NULL DEFAULT 0,
    error_message TEXT NOT NULL DEFAULT '',
    duration_ms REAL NOT NULL DEFAULT 0.0,
    retrieved_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS global_pattern_candidates (
    id TEXT PRIMARY KEY,
    pattern_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    supporting_event_ids_json TEXT NOT NULL DEFAULT '[]',
    sources_json TEXT NOT NULL DEFAULT '[]',
    time_period TEXT NOT NULL DEFAULT '',
    sample_size INTEGER NOT NULL DEFAULT 0,
    method TEXT NOT NULL,
    uncertainty_json TEXT NOT NULL DEFAULT '{}',
    alternative_explanations_json TEXT NOT NULL DEFAULT '[]',
    validation_status TEXT NOT NULL DEFAULT 'candidate' CHECK (
        validation_status IN ('candidate', 'investigating', 'validated', 'refuted', 'artifact_of_coverage')
    ),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relevance_preferences (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL DEFAULT 'prof_primary',
    active_investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    topics_json TEXT NOT NULL DEFAULT '[]',
    entities_json TEXT NOT NULL DEFAULT '[]',
    preferred_sources_json TEXT NOT NULL DEFAULT '[]',
    geographic_focus_json TEXT NOT NULL DEFAULT '[]',
    weights_json TEXT NOT NULL DEFAULT '{"topic": 0.35, "entity": 0.2, "investigation": 0.25, "recency": 0.1, "source_quality": 0.1}',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS relevance_links (
    id TEXT PRIMARY KEY,
    world_event_id TEXT NOT NULL REFERENCES world_events(id) ON DELETE CASCADE,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE CASCADE,
    score REAL NOT NULL,
    explanation_json TEXT NOT NULL DEFAULT '{}',
    user_decision TEXT NOT NULL DEFAULT 'pending' CHECK (user_decision IN ('pending', 'accepted', 'rejected', 'saved')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(world_event_id, investigation_id)
);

CREATE TABLE IF NOT EXISTS observer_state (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL DEFAULT 'ASSIST' CHECK (mode IN ('PASSIVE', 'ASSIST', 'WATCH', 'RESEARCH')),
    status TEXT NOT NULL DEFAULT 'idle' CHECK (
        status IN ('idle', 'awaiting_command', 'processing', 'watching', 'preparing_suggestion', 'waiting_permission', 'executing', 'paused', 'error')
    ),
    paused INTEGER NOT NULL DEFAULT 0,
    monitoring_enabled INTEGER NOT NULL DEFAULT 0,
    microphone_active INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observer_suggestions (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES observer_sessions(id) ON DELETE SET NULL,
    investigation_id TEXT REFERENCES investigations(id) ON DELETE SET NULL,
    module_name TEXT NOT NULL,
    what_noticed TEXT NOT NULL,
    supporting_ids_json TEXT NOT NULL DEFAULT '[]',
    method_used TEXT NOT NULL,
    why_matters TEXT NOT NULL,
    proposed_action TEXT NOT NULL,
    action_payload_json TEXT NOT NULL DEFAULT '{}',
    what_could_be_wrong TEXT NOT NULL,
    permission_required TEXT NOT NULL,
    decision TEXT NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'accepted', 'rejected')),
    executed INTEGER NOT NULL DEFAULT 0,
    execution_result_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    decided_at TEXT
);

CREATE TABLE IF NOT EXISTS observer_preferences (
    id TEXT PRIMARY KEY,
    pref_key TEXT NOT NULL UNIQUE,
    pref_value_json TEXT NOT NULL DEFAULT '{}',
    source_type TEXT NOT NULL DEFAULT 'explicit_user' CHECK (source_type IN ('explicit_user', 'feedback_history')),
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_we_content_hash ON world_events(content_hash);
CREATE INDEX IF NOT EXISTS idx_claims_event ON extracted_claims(world_event_id);
CREATE INDEX IF NOT EXISTS idx_retrieval_src ON source_retrieval_history(external_source_id);
CREATE INDEX IF NOT EXISTS idx_relevance_inv ON relevance_links(investigation_id);
CREATE INDEX IF NOT EXISTS idx_obs_sugg_decision ON observer_suggestions(decision);
