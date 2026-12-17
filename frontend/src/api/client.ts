const API_BASE = '/api/v1';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<{ status: string; counts: Record<string, number>; migrations: Array<{ version: string }> }>('/system/health'),
  getHardware: () => request<import('../types/null').HardwareProfile>('/system/hardware'),
  getSettings: () => request<Record<string, unknown>>('/system/settings'),
  updateSetting: (key: string, value: unknown) =>
    request(`/system/settings/${key}`, { method: 'PUT', body: JSON.stringify({ value }) }),
  checkIntegrity: () => request<{ healthy: boolean; sqlite_integrity: string[]; db_size_bytes: number; checked_at: string }>('/system/integrity'),
  listBackups: () => request<Array<{ backup_file: string; size_bytes: number; modified_at: string }>>('/system/backups'),
  createBackup: (label = 'manual') => request<{ backup_file: string; size_bytes: number }>(`/system/backups?label=${encodeURIComponent(label)}`, { method: 'POST' }),
  restoreBackup: (file: string) => request<{ restored_from: string }>(`/system/restore/${encodeURIComponent(file)}`, { method: 'POST' }),
  exportArchive: () => request<Record<string, unknown>>('/system/export'),
  importArchive: (payload: Record<string, unknown>, replace = false) =>
    request(`/system/import?replace_existing=${replace}`, { method: 'POST', body: JSON.stringify(payload) }),

  getDiscoveryOverview: () =>
    request<{
      investigations: import('../types/null').Investigation[];
      observations: import('../types/null').Observation[];
      discoveries: import('../types/null').Discovery[];
      hypotheses: import('../types/null').Hypothesis[];
      experiments: import('../types/null').Experiment[];
      collections: Array<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_type?: string; item_id: string }> }>;
      world_events: import('../types/null').WorldEvent[];
      transformations?: import('../types/null').TransformationUniverse[];
      candidates?: import('../types/null').CandidatePattern[];
      suggestions?: import('../types/null').ObserverSuggestion[];
      relationships?: import('../types/null').RelationshipEdge[];
    }>('/discovery/overview'),
  createCollection: (body: { title: string; description?: string; color_token?: string }) =>
    request<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_id: string }> }>('/collections', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  addCollectionItem: (collectionId: string, item_type: string, item_id: string) =>
    request(`/collections/${collectionId}/items`, {
      method: 'POST',
      body: JSON.stringify({ item_type, item_id }),
    }),
  exportCollection: (collectionId: string) => request<Record<string, unknown>>(`/collections/${collectionId}/export`),

  listObservations: (investigationId?: string) =>
    request<import('../types/null').Observation[]>(
      `/observations${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`
    ),
  createObservation: (body: Record<string, unknown>) =>
    request<import('../types/null').Observation>('/observations', { method: 'POST', body: JSON.stringify(body) }),
  uploadObservation: (form: FormData) =>
    request<import('../types/null').Observation>('/observations/upload', { method: 'POST', body: form }),
  updateObservation: (id: string, body: Record<string, unknown>) =>
    request<import('../types/null').Observation>(`/observations/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  createAnnotation: (body: { target_type: string; target_id: string; content: string; epistemic_tag?: string }) =>
    request('/annotations', { method: 'POST', body: JSON.stringify(body) }),

  listSyntheticCatalog: () => request<Array<{ id: string; doc: string }>>('/datasets/synthetic/catalog'),
  generateSynthetic: (generator_id: string, investigation_id?: string | null) =>
    request<{ observation_id: string; title: string }>('/datasets/synthetic/generate', {
      method: 'POST',
      body: JSON.stringify({ generator_id, investigation_id }),
    }),

  inspectStructure: (observationId: string, save = false) =>
    request<Record<string, unknown>>(`/structure/${observationId}?save_representation=${save}`),

  listOperations: () => request<Array<{ id: string; label: string; targets: string[]; params: string[] }>>('/universes/operations'),
  getObservationUniverses: (observationId: string) =>
    request<{ observation: { id: string; title: string; data_type: string; raw_payload: Record<string, unknown> }; universes: import('../types/null').TransformationUniverse[] }>(
      `/universes/observation/${observationId}`
    ),
  createUniverse: (body: {
    observation_id: string;
    parent_transformation_id?: string | null;
    universe_name: string;
    operation: string;
    params?: Record<string, unknown>;
    seed?: number | null;
  }) => request<import('../types/null').TransformationUniverse>('/universes', { method: 'POST', body: JSON.stringify(body) }),
  inspectUniverse: (txId: string) => request<{ transformation: import('../types/null').TransformationUniverse; analysis: Record<string, unknown> }>(`/universes/${txId}/inspect`),

  listHypotheses: (investigationId?: string) =>
    request<import('../types/null').Hypothesis[]>(
      `/hypotheses${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`
    ),
  createHypothesis: (body: Record<string, unknown>) =>
    request<import('../types/null').Hypothesis>('/hypotheses', { method: 'POST', body: JSON.stringify(body) }),
  listExperimentMethods: () =>
    request<Array<{ id: string; label: string; description: string; default_params: Record<string, unknown> }>>('/experiments/methods'),
  listExperiments: (investigationId?: string) =>
    request<import('../types/null').Experiment[]>(
      `/experiments${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`
    ),
  runExperiment: (body: Record<string, unknown>) =>
    request<import('../types/null').Experiment>('/experiments/run', { method: 'POST', body: JSON.stringify(body) }),
  createDiscovery: (body: Record<string, unknown>) =>
    request<import('../types/null').Discovery>('/discoveries', { method: 'POST', body: JSON.stringify(body) }),

  searchVault: (q: string, entityType = 'all') =>
    request<{ query: string; results: Record<string, Array<Record<string, unknown>>> }>(
      `/vault/search?q=${encodeURIComponent(q)}&entity_type=${encodeURIComponent(entityType)}`
    ),
  replayExperiment: (id: string) =>
    request<{ exact_reproduction: boolean; original_outcome: string; replayed_outcome: string; original_metrics: Record<string, unknown>; replayed_metrics: Record<string, unknown> }>(
      `/vault/experiments/${id}/replay`,
      { method: 'POST' }
    ),

  getObserverState: () =>
    request<{
      state: import('../types/null').ObserverRuntimeState;
      permissions: import('../types/null').ObserverPermission[];
      sessions: Array<{ id: string; title: string; provider: string; messages: Array<{ role: string; content: string; timestamp: string }>; recommendations: Array<Record<string, string>> }>;
      suggestions: import('../types/null').ObserverSuggestion[];
      audit_log: Array<{ id: string; command: string; permission_key: string; allowed: boolean; created_at: string }>;
      preferences: Array<{ id: string; pref_key: string; pref_value: unknown; source_type: string; updated_at: string }>;
      scientific_memory: Record<string, number>;
      modules: string[];
    }>('/observer/state'),
  setObserverMode: (mode: 'PASSIVE' | 'ASSIST' | 'WATCH' | 'RESEARCH') =>
    request<import('../types/null').ObserverRuntimeState>('/observer/mode', {
      method: 'PUT',
      body: JSON.stringify({ mode }),
    }),
  pauseObserver: () => request<import('../types/null').ObserverRuntimeState>('/observer/pause', { method: 'POST' }),
  resumeObserver: () => request<import('../types/null').ObserverRuntimeState>('/observer/resume', { method: 'POST' }),
  runObserverWatch: (observationId?: string | null, investigationId?: string | null) =>
    request<{ ran: boolean; reason?: string; suggestions: import('../types/null').ObserverSuggestion[] }>(
      `/observer/watch/run?${new URLSearchParams({
        ...(observationId ? { observation_id: observationId } : {}),
        ...(investigationId ? { investigation_id: investigationId } : {}),
      }).toString()}`,
      { method: 'POST' }
    ),
  invokeObserverModule: (moduleName: string, observationId?: string | null, investigationId?: string | null) =>
    request<{ diagnostic: Record<string, unknown>; suggestion: import('../types/null').ObserverSuggestion | null }>(
      `/observer/modules/${encodeURIComponent(moduleName)}?${new URLSearchParams({
        ...(observationId ? { observation_id: observationId } : {}),
        ...(investigationId ? { investigation_id: investigationId } : {}),
      }).toString()}`,
      { method: 'POST' }
    ),
  decideObserverSuggestion: (id: string, decision: 'accepted' | 'rejected', execute = true) =>
    request<import('../types/null').ObserverSuggestion>(`/observer/suggestions/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, execute_if_accepted: execute }),
    }),
  exportObserverPreferences: () => request<Record<string, unknown>>('/observer/preferences/export'),
  deleteObserverPreference: (key: string) =>
    request(`/observer/preferences/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  upsertObserverPreference: (pref_key: string, pref_value: unknown) =>
    request('/observer/preferences', { method: 'PUT', body: JSON.stringify({ pref_key, pref_value }) }),
  toggleObserverPermission: (key: string, enabled: boolean) =>
    request(`/observer/permissions/${key}`, { method: 'PUT', body: JSON.stringify({ enabled }) }),
  sendObserverCommand: (body: { command: string; observation_id?: string | null; investigation_id?: string | null }) =>
    request<{
      allowed: boolean;
      reply: string;
      recommendations: Array<Record<string, string>>;
      suggestions?: import('../types/null').ObserverSuggestion[];
      messages: Array<{ role: string; content: string; timestamp: string }>;
      state?: import('../types/null').ObserverRuntimeState;
    }>('/observer/command', { method: 'POST', body: JSON.stringify(body) }),

  getWorldGraph: (entityType = 'all', topic = 'all', q = '', investigationId?: string | null) =>
    request<{
      world_events: import('../types/null').WorldEvent[];
      observations: Array<{ id: string; title: string; data_type: string; epistemic_stage: string; origin_class: string }>;
      relationships: import('../types/null').RelationshipEdge[];
      topics: import('../types/null').WorldTopic[];
      sources: import('../types/null').ExternalSourceConfig[];
      retrieval_history: Array<{ id: string; external_source_id: string; status: string; items_fetched: number; items_new: number; duplicates_skipped: number; error_message: string; retrieved_at: string }>;
      claims: import('../types/null').ExtractedClaim[];
      entities: Array<{ id: string; name: string; entity_type: string; country: string | null }>;
      global_patterns: import('../types/null').GlobalPatternCandidate[];
      relevance_preferences: Record<string, unknown>;
      relevance_links: import('../types/null').RelevanceLink[];
    }>(
      `/world-graph?${new URLSearchParams({
        entity_type: entityType,
        topic,
        q,
        ...(investigationId ? { investigation_id: investigationId } : {}),
      }).toString()}`
    ),
  createWorldTopic: (name: string, description = '') =>
    request<import('../types/null').WorldTopic>('/world-graph/topics', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  updateWorldSource: (sourceId: string, body: { enabled?: boolean; schedule_interval_min?: number }) =>
    request<import('../types/null').ExternalSourceConfig>(`/world-graph/sources/${sourceId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  refreshWorldSource: (sourceId: string, query = 'complex networks dynamical systems', max_items = 5) =>
    request<Record<string, unknown>>(`/world-graph/sources/${sourceId}/refresh`, {
      method: 'POST',
      body: JSON.stringify({ query, max_items }),
    }),
  refreshAllWorldSources: (query = 'complex networks dynamical systems', max_items = 4) =>
    request<Record<string, unknown>>('/world-graph/sources/refresh-all', {
      method: 'POST',
      body: JSON.stringify({ query, max_items }),
    }),
  analyzeGlobalPatterns: () => request<Record<string, unknown>>('/world-graph/patterns/analyze', { method: 'POST' }),
  decideRelevanceLink: (linkId: string, decision: 'accepted' | 'rejected' | 'saved', addToInv?: string | null) =>
    request<import('../types/null').RelevanceLink>(`/world-graph/relevance/${linkId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, add_to_investigation_id: addToInv }),
    }),
  updateRelevancePreferences: (body: Record<string, unknown>) =>
    request('/world-graph/relevance/preferences', { method: 'PUT', body: JSON.stringify(body) }),
  createWorldEvent: (body: Record<string, unknown>) =>
    request<import('../types/null').WorldEvent>('/world-graph/events', { method: 'POST', body: JSON.stringify(body) }),
  createRelationship: (body: Record<string, unknown>) =>
    request<import('../types/null').RelationshipEdge>('/world-graph/relationships', { method: 'POST', body: JSON.stringify(body) }),

  // Master Prompt 02 Scientific Discovery Engine endpoints
  getPipeline: (observationId: string) =>
    request<{ observation_id: string; title: string; stages: import('../types/null').PipelineStageInfo[] }>(
      `/engine/pipeline/${observationId}`
    ),
  getRepresentations: (observationId: string) =>
    request<{
      observation_id: string;
      provenance: Record<string, unknown>;
      original: Record<string, unknown>;
      normalized: Record<string, unknown> | null;
      alternative: Record<string, unknown> | null;
      metadata_hidden: Record<string, unknown>;
    }>(`/engine/representations/${observationId}`),
  listComparisonMethods: () =>
    request<Array<{ id: string; label: string; targets: string[] }>>('/engine/compare/methods'),
  listComparisons: () => request<import('../types/null').ComparisonResult[]>('/engine/comparisons'),
  runComparison: (body: Record<string, unknown>) =>
    request<import('../types/null').ComparisonResult>('/engine/compare', { method: 'POST', body: JSON.stringify(body) }),
  listInvariantGroups: () =>
    request<Array<{ id: string; label: string; targets: string[] }>>('/engine/invariants/groups'),
  listInvariantChecks: (observationId: string) =>
    request<import('../types/null').InvariantCheckResult[]>(`/engine/invariants/${observationId}`),
  checkInvariants: (body: Record<string, unknown>) =>
    request<import('../types/null').InvariantCheckResult>('/engine/invariants/check', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listCandidates: (investigationId?: string) =>
    request<import('../types/null').CandidatePattern[]>(
      `/engine/candidates${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`
    ),
  scanCandidates: (investigationId?: string) =>
    request<import('../types/null').CandidatePattern[]>(
      `/engine/candidates/scan${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`,
      { method: 'POST' }
    ),
  updateCandidateStage: (id: string, lifecycle_stage: string) =>
    request<import('../types/null').CandidatePattern>(`/engine/candidates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ lifecycle_stage }),
    }),
  getDiscoveryGenome: (discoveryId: string) =>
    request<{
      discovery: import('../types/null').Discovery;
      provenance: Record<string, unknown>;
      transformations: Array<Record<string, unknown>>;
      hypotheses: Array<Record<string, unknown>>;
      experiments: Array<Record<string, unknown>>;
      failed_experiments: Array<Record<string, unknown>>;
      branches: Array<Record<string, unknown>>;
      genealogy_graph: {
        nodes: Array<{ id: string; kind: string; label: string; stage: string }>;
        edges: Array<{ source: string; target: string; relation: string }>;
      };
      reproduction_instructions: Record<string, unknown>;
    }>(`/engine/genome/${discoveryId}`),
  listWhatIf: (observationId: string) =>
    request<import('../types/null').WhatIfSimulation[]>(`/engine/whatif/${observationId}`),
  runWhatIf: (body: Record<string, unknown>) =>
    request<import('../types/null').WhatIfSimulation>('/engine/whatif', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getTemporalObservatory: (observationId?: string) =>
    request<{
      timeline: Array<{ id: string; kind: string; title: string; event_time: string; publication_time: string | null; retrieval_time: string }>;
      regime_analysis: Record<string, unknown>;
      clock_note: string;
    }>(`/engine/temporal${observationId ? `?observation_id=${encodeURIComponent(observationId)}` : ''}`),
  listConstellations: () => request<import('../types/null').Constellation[]>('/engine/constellations'),
  autoClusterConstellations: (investigationId?: string) =>
    request<import('../types/null').Constellation[]>(
      `/engine/constellations/auto${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`,
      { method: 'POST' }
    ),
  createConstellation: (body: Record<string, unknown>) =>
    request<import('../types/null').Constellation>('/engine/constellations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listMissions: () => request<import('../types/null').ResearchMission[]>('/engine/missions'),
  generateMissions: (investigationId?: string) =>
    request<import('../types/null').ResearchMission[]>(
      `/engine/missions/generate${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ''}`,
      { method: 'POST' }
    ),
  actOnMission: (id: string, status: 'accepted' | 'rejected' | 'completed') =>
    request<import('../types/null').ResearchMission>(`/engine/missions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  runQaBenchmark: () =>
    request<{
      total_cases: number;
      passed_cases: number;
      accuracy: number;
      false_positive_rate: number;
      computational_cost_ms: number;
      cases: Array<{ case: string; expected: string; observed: string; passed: boolean; metric: unknown }>;
      epistemic_note: string;
    }>('/engine/qa/run', { method: 'POST' }),
};
