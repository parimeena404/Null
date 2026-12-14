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
