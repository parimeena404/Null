export type DestinationId =
  | 'discovery_wall'
  | 'observatory'
  | 'world_graph'
  | 'structure_room'
  | 'parallel_universes'
  | 'experiment_chamber'
  | 'memory_vault'
  | 'observer'
  | 'settings';

export type EpistemicStage =
  | 'raw_observation'
  | 'mathematical_representation'
  | 'extracted_feature'
  | 'candidate_pattern'
  | 'hypothesis'
  | 'experiment'
  | 'validated_result'
  | 'unresolved_question';

export type OriginClass = 'real_world' | 'synthetic' | 'hybrid' | 'unknown';

export interface Investigation {
  id: string;
  project_id: string;
  title: string;
  question: string;
  epistemic_stage: EpistemicStage;
  status: string;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

export interface Observation {
  id: string;
  investigation_id: string | null;
  dataset_id: string | null;
  title: string;
  data_type: string;
  epistemic_stage: EpistemicStage;
  classification_status: string;
  origin_class: OriginClass;
  source: string;
  observed_at: string;
  coordinates: Record<string, unknown> | null;
  units: string | null;
  uncertainty: Record<string, unknown> | null;
  raw_payload: Record<string, unknown>;
  artifact_path: string | null;
  checksum_sha256: string;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Hypothesis {
  id: string;
  investigation_id: string | null;
  observation_id: string | null;
  title: string;
  statement: string;
  epistemic_stage: string;
  status: 'proposed' | 'testing' | 'supported' | 'refuted' | 'inconclusive' | 'coexisting' | 'unresolved';
  confidence: number | null;
  competing_group: string | null;
  rationale: string;
  created_at: string;
  updated_at: string;
}

export interface Experiment {
  id: string;
  investigation_id: string | null;
  hypothesis_id: string | null;
  observation_id: string | null;
  transformation_id: string | null;
  title: string;
  method: string;
  variables: Record<string, unknown>;
  parameters: Record<string, unknown>;
  seed: number | null;
  status: string;
  outcome: 'validated' | 'refuted' | 'inconclusive' | 'failed' | 'error';
  metrics: Record<string, unknown>;
  comparison: Record<string, unknown>;
  reproducibility: Record<string, unknown>;
  notes: string;
  created_at: string;
}

export interface Discovery {
  id: string;
  investigation_id: string | null;
  experiment_id: string | null;
  observation_id: string | null;
  title: string;
  summary: string;
  epistemic_stage: EpistemicStage;
  verification_status: 'investigating' | 'validated' | 'refuted' | 'unresolved';
  importance_score: number;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface TransformationUniverse {
  id: string;
  observation_id: string;
  parent_transformation_id: string | null;
  universe_name: string;
  operation: string;
  params: Record<string, unknown>;
  seed: number | null;
  lineage_depth: number;
  output_summary: {
    stats?: Record<string, number>;
    delta?: Record<string, number>;
  };
  output_payload: Record<string, unknown> | null;
  checksum_sha256: string;
  created_at: string;
}

export interface HardwareProfile {
  os: string;
  architecture: string;
  processor: string;
  logical_cores: number;
  total_ram_gb: number | null;
  available_ram_gb: number | null;
  memory_load_pct: number | null;
  disk_free_gb: number;
  disk_total_gb: number;
  python_version: string;
  recommended_tier: 'low_resource' | 'balanced' | 'high';
  recommendation_reason: string;
}

export interface ObserverPermission {
  permission_key: string;
  enabled: boolean;
  description: string;
  updated_at: string;
}

export interface WorldEvent {
  id: string;
  external_source_id: string | null;
  title: string;
  entity_type: string;
  domain: string;
  summary: string;
  occurred_at: string;
  country: string | null;
  organization: string | null;
  tags: string[];
  topics?: string[];
  source_url?: string;
  source_kind?: string;
  publication_time?: string | null;
  retrieval_time?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  quality_score?: number;
}

export interface ExternalSourceConfig {
  id: string;
  name: string;
  source_type: string;
  url: string;
  license: string;
  citation: string;
  connector_type: string;
  enabled: boolean;
  rate_limit_rpm: number;
  attribution: string;
  schedule_interval_min: number;
  last_retrieved_at: string | null;
  last_status: string;
  last_error: string;
}

export interface WorldTopic {
  id: string;
  name: string;
  is_custom: number;
  description: string;
}

export interface ExtractedClaim {
  id: string;
  world_event_id: string;
  claim_text: string;
  source_url: string;
  claim_kind: string;
  confidence: number;
}

export interface GlobalPatternCandidate {
  id: string;
  pattern_type: string;
  title: string;
  description: string;
  supporting_event_ids: string[];
  sources: string[];
  sample_size: number;
  method: string;
  uncertainty: Record<string, unknown>;
  alternative_explanations: string[];
  validation_status: string;
}

export interface RelevanceLink {
  id: string;
  world_event_id: string;
  title: string;
  source_url: string;
  source_kind: string;
  occurred_at: string;
  investigation_id: string | null;
  score: number;
  explanation: {
    weights: Record<string, number>;
    factors: Record<string, unknown>;
    reason: string;
  };
  user_decision: 'pending' | 'accepted' | 'rejected' | 'saved';
}

export interface ObserverRuntimeState {
  id: string;
  mode: 'PASSIVE' | 'ASSIST' | 'WATCH' | 'RESEARCH';
  status: string;
  paused: boolean;
  monitoring_enabled: boolean;
  microphone_active: boolean;
  updated_at?: string;
}

export interface ObserverSuggestion {
  id: string;
  module_name: string;
  what_noticed: string;
  supporting_ids: string[];
  method_used: string;
  why_matters: string;
  proposed_action: string;
  action_payload: Record<string, unknown>;
  what_could_be_wrong: string;
  permission_required: string;
  decision: 'pending' | 'accepted' | 'rejected';
  executed: boolean;
  execution_result: Record<string, unknown>;
  created_at: string;
}

export type WallObjectKind =
  | 'observation'
  | 'discovery'
  | 'world_event'
  | 'experiment'
  | 'transformation'
  | 'candidate'
  | 'hypothesis'
  | 'collection';

export interface WallItemRef {
  uid: string;
  kind: WallObjectKind;
  recordId: string;
  title: string;
  subtitle: string;
  category: string;
  categories: string[];
  source: string;
  date: string;
  originClass?: string;
  observationId?: string;
  sourceUrl?: string;
  aspectRatio: 'tall' | 'medium' | 'compact' | 'wide';
  rawRecord: Record<string, unknown>;
}

export interface SavedSearch {
  id: string;
  name: string;
  query: string;
  category: string;
}

export interface RelationshipEdge {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  relation_type: string;
  weight: number;
}

export interface PipelineStageInfo {
  stage: number;
  name: string;
  status: string;
  artifact_count: number;
  detail: unknown;
}

export interface ComparisonResult {
  id: string;
  left_label?: string;
  right_label?: string;
  method: string;
  parameters: Record<string, unknown>;
  result: Record<string, unknown>;
  interpretation: string;
  limitations: string;
  sensitivity: Record<string, unknown>;
  created_at: string;
}

export interface InvariantCheckResult {
  id: string;
  observation_id: string;
  transformation_group: string;
  group_label?: string;
  tolerance: number;
  survived_properties: Array<{ property: string; before: number; after: number; abs_delta: number; rel_delta: number }>;
  lost_properties: Array<{ property: string; before: number; after: number; abs_delta: number; rel_delta: number }>;
  epistemic_statement?: string;
  created_at: string;
}

export interface CandidatePattern {
  id: string;
  investigation_id: string | null;
  pattern_type: string;
  title: string;
  description: string;
  lifecycle_stage: 'OBSERVED' | 'CANDIDATE' | 'INVESTIGATING' | 'TESTED' | 'REPLICATED' | 'REJECTED' | 'UNRESOLVED';
  source_ids: string[];
  statistical_evidence: Record<string, unknown>;
  uncertainty: Record<string, unknown>;
  negative_control: Record<string, unknown>;
  replication_count: number;
  created_at: string;
}

export interface ResearchMission {
  id: string;
  mission_type: string;
  title: string;
  why_exists: string;
  supporting_evidence: Record<string, unknown>;
  investigation_goal: string;
  required_data: string;
  expected_effort: string;
  limitations: string;
  status: 'proposed' | 'accepted' | 'rejected' | 'completed';
}

export interface WhatIfSimulation {
  id: string;
  observation_id: string;
  scenario_name: string;
  simulation_type: string;
  is_simulation: boolean;
  assumptions: string[];
  parameters: Record<string, unknown>;
  original_summary: Record<string, unknown>;
  simulated_summary: Record<string, unknown>;
  simulated_payload: Record<string, unknown>;
  uncertainty: Record<string, unknown>;
  limitations: string;
  created_at: string;
}

export interface Constellation {
  id: string;
  title: string;
  grouping_mode: 'auto_candidate' | 'manual';
  explanation: string;
  metrics: Record<string, unknown>;
  members: Array<{ id: string; member_type: string; member_id: string; role_note: string }>;
}
