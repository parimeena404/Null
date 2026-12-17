import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Activity,
  Check,
  Clock,
  ExternalLink,
  Globe2,
  Network,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import { WorldGlobe3D } from '../components/world/WorldGlobe3D';
import type {
  Constellation,
  ExternalSourceConfig,
  ExtractedClaim,
  GlobalPatternCandidate,
  RelationshipEdge,
  RelevanceLink,
  WorldEvent,
  WorldTopic,
} from '../types/null';

type WorldViewMode = 'geographic' | 'network' | 'temporal' | 'constellations' | 'relevance';

export const WorldGraph: React.FC = () => {
  const { setSelectedObservationId, selectedInvestigationId, navigate, performanceTier } = useInvestigation();
  const [viewMode, setViewMode] = useState<WorldViewMode>('geographic');

  const [events, setEvents] = useState<WorldEvent[]>([]);
  const [observations, setObservations] = useState<
    Array<{ id: string; title: string; data_type: string; epistemic_stage: string; origin_class: string }>
  >([]);
  const [relationships, setRelationships] = useState<RelationshipEdge[]>([]);
  const [topics, setTopics] = useState<WorldTopic[]>([]);
  const [sources, setSources] = useState<ExternalSourceConfig[]>([]);
  const [history, setHistory] = useState<
    Array<{ id: string; external_source_id: string; status: string; items_fetched: number; items_new: number; duplicates_skipped: number; error_message: string; retrieved_at: string }>
  >([]);
  const [claims, setClaims] = useState<ExtractedClaim[]>([]);
  const [globalPatterns, setGlobalPatterns] = useState<GlobalPatternCandidate[]>([]);
  const [relevanceLinks, setRelevanceLinks] = useState<RelevanceLink[]>([]);
  const [constellations, setConstellations] = useState<Constellation[]>([]);

  const [filterType, setFilterType] = useState('all');
  const [filterTopic, setFilterTopic] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceQuery, setSourceQuery] = useState('complex networks dynamical systems');
  const [selectedEvent, setSelectedEvent] = useState<WorldEvent | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Manual event / custom topic forms
  const [title, setTitle] = useState('');
  const [entityType, setEntityType] = useState('publication');
  const [domain, setDomain] = useState('Physics');
  const [summary, setSummary] = useState('');
  const [customTopic, setCustomTopic] = useState('');

  const loadGraph = useCallback(async () => {
    const [res, consts] = await Promise.all([
      api.getWorldGraph(filterType, filterTopic, searchQuery, selectedInvestigationId),
      api.listConstellations(),
    ]);
    setEvents(res.world_events);
    setObservations(res.observations);
    setRelationships(res.relationships);
    setTopics(res.topics);
    setSources(res.sources);
    setHistory(res.retrieval_history);
    setClaims(res.claims);
    setGlobalPatterns(res.global_patterns);
    setRelevanceLinks(res.relevance_links);
    setConstellations(consts);
    if (!selectedEvent && res.world_events.length > 0) {
      setSelectedEvent(res.world_events[0]);
    }
  }, [filterTopic, filterType, searchQuery, selectedEvent, selectedInvestigationId]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const flowData = useMemo(() => {
    const nodes: Node[] = [];
    events.slice(0, 18).forEach((ev, i) => {
      nodes.push({
        id: ev.id,
        position: { x: 35 + (i % 4) * 245, y: 30 + Math.floor(i / 4) * 105 },
        data: { label: `[${ev.entity_type}] ${ev.title.slice(0, 44)}` },
        style: {
          background: ev.id === selectedEvent?.id ? '#1e1b4b' : '#0f172a',
          color: '#e0e7ff',
          border: ev.id === selectedEvent?.id ? '2px solid #22d3ee' : '1px solid #6366f1',
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 220,
        },
      });
    });

    observations.slice(0, 6).forEach((obs, i) => {
      nodes.push({
        id: obs.id,
        position: { x: 70 + (i % 3) * 260, y: 420 + Math.floor(i / 3) * 90 },
        data: { label: `NULL OBS: ${obs.title}` },
        style: {
          background: '#082f49',
          color: '#cffafe',
          border: '1px solid #22d3ee',
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 220,
        },
      });
    });

    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges: Edge[] = relationships
      .filter((r) => nodeIds.has(r.source_id) && nodeIds.has(r.target_id))
      .map((r) => {
        const evStatus = String((r as unknown as { evidence?: { evidence_status?: string } }).evidence?.evidence_status ?? 'documented');
        const inferred = evStatus === 'algorithmic_inferred' || evStatus === 'unverified_candidate';
        return {
          id: r.id,
          source: r.source_id,
          target: r.target_id,
          label: `${r.relation_type} (${evStatus})`,
          animated: inferred,
          style: { stroke: inferred ? '#f59e0b' : '#22d3ee', strokeDasharray: inferred ? '5 4' : undefined },
          labelStyle: { fill: '#9fb0cc', fontSize: 9 },
        };
      });

    return { nodes, edges };
  }, [events, observations, relationships, selectedEvent?.id]);

  const handleRefreshSource = async (sourceId: string) => {
    setRefreshing(true);
    setStatusNotice(null);
    try {
      const res = await api.refreshWorldSource(sourceId, sourceQuery, 4);
      setStatusNotice(
        `Source ${sourceId}: status=${String(res.status)}, fetched=${String(res.items_fetched)}, new=${String(res.items_new)}, dups=${String(res.duplicates_skipped)}${
          res.error ? ` (${String(res.error)})` : ''
        }`
      );
      await loadGraph();
    } finally {
      setRefreshing(false);
    }
  };

  const handleRefreshAll = async () => {
    setRefreshing(true);
    setStatusNotice(null);
    try {
      const res = await api.refreshAllWorldSources(sourceQuery, 3);
      const list = (res.sources as Array<{ source_id: string; status: string; items_new: number }>) || [];
      const newCount = list.reduce((acc, s) => acc + (s.items_new || 0), 0);
      setStatusNotice(
        `Refreshed ${list.length} enabled public source(s); ${newCount} new items indexed, ${String(res.patterns_detected)} new pattern(s).`
      );
      await loadGraph();
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleSource = async (src: ExternalSourceConfig) => {
    await api.updateWorldSource(src.id, { enabled: !src.enabled });
    await loadGraph();
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createWorldEvent({ title: title.trim(), entity_type: entityType, domain, summary });
    setTitle('');
    setSummary('');
    await loadGraph();
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTopic.trim()) return;
    await api.createWorldTopic(customTopic.trim());
    setCustomTopic('');
    await loadGraph();
  };

  const handleRelevanceDecision = async (link: RelevanceLink, decision: 'accepted' | 'rejected' | 'saved') => {
    await api.decideRelevanceLink(link.id, decision, decision === 'accepted' ? selectedInvestigationId : null);
    setStatusNotice(`Marked "${link.title}" as ${decision}.`);
    await loadGraph();
  };

  const dpr: [number, number] = performanceTier === 'low_resource' ? [1, 1.2] : [1, 1.6];
  const selectedClaims = selectedEvent ? claims.filter((c) => c.world_event_id === selectedEvent.id) : [];

  return (
    <div className="space-y-5">
      {/* Header & 5 Visualization Modes */}
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
            World 7 · Source-Grounded Global Intelligence & World Graph
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Public Developments, Multi-Topic Knowledge & Investigation Relevance
          </h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'geographic', label: 'A. Geographic Globe', icon: Globe2 },
            { id: 'network', label: 'B. Knowledge Network', icon: Network },
            { id: 'temporal', label: 'C. Temporal Pathway', icon: Clock },
            { id: 'constellations', label: 'D. Topic Constellations', icon: Sparkles },
            { id: 'relevance', label: 'E. Investigation Relevance', icon: Activity },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id as WorldViewMode)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  viewMode === m.id
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
          {statusNotice}
        </div>
      )}

      {/* Search & Multi-Topic Filtering */}
      <div className="null-card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748b]" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search indexed events, papers, organizations…"
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] pl-8 pr-3 py-1.5 text-xs text-[#eef4ff]"
          />
        </div>
        <select
          value={filterTopic}
          onChange={(e) => setFilterTopic(e.target.value)}
          className="rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
        >
          <option value="all">All 19+ Topics</option>
          {topics.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
        >
          <option value="all">All Entity Types</option>
          <option value="publication">publication</option>
          <option value="technology">technology</option>
          <option value="organization">organization</option>
          <option value="mathematical_finding">mathematical_finding</option>
          <option value="global_event">global_event</option>
        </select>
      </div>

      {/* MODE A: 3D Geographic Globe */}
      {viewMode === 'geographic' && (
        <WorldGlobe3D events={events} selectedId={selectedEvent?.id ?? null} onSelect={setSelectedEvent} dpr={dpr} />
      )}

      {/* MODE B: Knowledge Network View */}
      {viewMode === 'network' && (
        <GraphContainer
          title="Knowledge Network (Documented vs Inferred)"
          subtitle="Solid cyan = documented/user edges · Dashed amber = algorithmically inferred (unverified)"
          heightClass="h-[430px]"
        >
          <ReactFlow
            nodes={flowData.nodes}
            edges={flowData.edges}
            onNodeClick={(_, node) => {
              const found = events.find((e) => e.id === node.id);
              if (found) setSelectedEvent(found);
              else if (observations.some((o) => o.id === node.id)) {
                setSelectedObservationId(node.id);
                navigate('structure_room');
              }
            }}
            fitView
          >
            <Background color="#1e293b" gap={22} />
            <Controls />
          </ReactFlow>
        </GraphContainer>
      )}

      {/* MODE C: Temporal Pathway */}
      {viewMode === 'temporal' && (
        <ResearchCard title="World Graph Multi-Clock Timeline" subtitle="Distinguishes event/publication date vs local retrieval date">
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs font-mono">
              <thead className="text-[#64748b] border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Published / Occurred</th>
                  <th className="py-2 pr-3">Retrieved</th>
                  <th className="py-2 pr-3">Source Kind</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Topics</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEvent(ev)}
                    className="border-b border-slate-800/50 cursor-pointer hover:bg-slate-800/30"
                  >
                    <td className="py-1.5 pr-3 text-cyan-300">{ev.publication_time || ev.occurred_at}</td>
                    <td className="py-1.5 pr-3 text-[#9fb0cc]">{ev.retrieval_time?.slice(0, 10) ?? 'seed'}</td>
                    <td className="py-1.5 pr-3 text-indigo-300">{ev.source_kind ?? 'primary_source'}</td>
                    <td className="py-1.5 pr-3 font-sans text-[#eef4ff]">{ev.title}</td>
                    <td className="py-1.5 pr-3">{(ev.topics ?? []).slice(0, 3).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ResearchCard>
      )}

      {/* MODE D: Topic Constellations */}
      {viewMode === 'constellations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="null-card p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-cyan-200">
              <Tag className="h-4 w-4" />
              Global Categories & Custom Topics
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
              {topics.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTopic(t.name)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] ${
                    filterTopic === t.name
                      ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <form onSubmit={handleAddTopic} className="flex gap-2 pt-2 border-t border-slate-800">
              <input
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="Add custom topic…"
                className="flex-1 rounded border border-slate-700 bg-[#070d1d] px-2.5 py-1 text-xs text-[#eef4ff]"
              />
              <button type="submit" className="rounded border border-cyan-400/50 bg-cyan-500/20 px-3 py-1 text-xs text-cyan-100">
                Add
              </button>
            </form>
          </div>
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-3">
            {constellations.map((c) => (
              <ResearchCard key={c.id} title={c.title} subtitle={`Mode: ${c.grouping_mode} · ${c.members.length} members`}>
                <p className="text-xs text-[#c8d6ee]">{c.explanation}</p>
              </ResearchCard>
            ))}
            {constellations.length === 0 && (
              <div className="null-card p-6 text-xs text-[#9fb0cc]">
                No structural constellations clustered yet. Auto-cluster from the Discovery Engine or filter topics on the left.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE E: Explainable Investigation Relevance */}
      {viewMode === 'relevance' && (
        <ResearchCard
          title="Explainable Investigation Relevance Links"
          subtitle="Every score decomposes topic, entity, investigation keyword, recency, and source quality weights"
        >
          <div className="space-y-3">
            {relevanceLinks.slice(0, 8).map((link) => (
              <div key={link.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#eef4ff]">{link.title}</div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <span className="rounded bg-cyan-500/15 border border-cyan-400/40 px-2 py-0.5 text-cyan-200">
                      Relevance: {(link.score * 100).toFixed(1)}%
                    </span>
                    <span className="text-[#9fb0cc]">{link.user_decision}</span>
                  </div>
                </div>
                <p className="mt-1 text-[#c8d6ee]">{link.explanation.reason}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {link.source_url && (
                    <a
                      href={link.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[11px] text-cyan-200 hover:border-cyan-400"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Source
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRelevanceDecision(link, 'accepted')}
                    className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-100"
                  >
                    <Check className="h-3 w-3" />
                    Add to Investigation
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('experiment_chamber')}
                    className="rounded border border-indigo-400/45 bg-indigo-500/15 px-2.5 py-1 text-[11px] text-indigo-100"
                  >
                    Create Experiment
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRelevanceDecision(link, 'rejected')}
                    className="inline-flex items-center gap-1 rounded border border-rose-400/45 bg-rose-500/10 px-2.5 py-1 text-[11px] text-rose-200"
                  >
                    <X className="h-3 w-3" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </ResearchCard>
      )}

      {/* Selected Event Inspector + Grounded Claims */}
      {selectedEvent && (
        <ResearchCard
          title={`Selected World Node: ${selectedEvent.title}`}
          subtitle={`${selectedEvent.source_kind ?? 'primary_source'} · Quality ${selectedEvent.quality_score ?? 0.8} · ${selectedEvent.occurred_at}`}
          badge={
            selectedEvent.source_url ? (
              <a
                href={selectedEvent.source_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-cyan-400/40 px-2.5 py-1 text-[11px] text-cyan-200"
              >
                <ExternalLink className="h-3 w-3" />
                Source URL
              </a>
            ) : undefined
          }
        >
          <p className="text-xs text-[#c8d6ee]">{selectedEvent.summary}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(selectedEvent.topics ?? []).map((t) => (
              <span key={t} className="rounded bg-indigo-500/15 border border-indigo-400/30 px-2 py-0.5 text-[10px] font-mono text-indigo-200">
                {t}
              </span>
            ))}
          </div>
          {selectedClaims.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-slate-800 pt-2.5">
              <div className="text-[10px] font-mono uppercase text-cyan-300">Extracted Source-Grounded Claims</div>
              {selectedClaims.map((c) => (
                <div key={c.id} className="rounded border border-slate-800 bg-[#070d1d] p-2 text-xs text-[#eef4ff]">
                  "{c.claim_text}" <span className="font-mono text-[10px] text-[#64748b]">[{c.claim_kind}]</span>
                </div>
              ))}
            </div>
          )}
        </ResearchCard>
      )}

      {/* Source Monitoring Console & Global Pattern Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ResearchCard
          title="Configured Public Information Sources"
          subtitle="User-controlled monitoring · Offline fallback preserves all stored data"
          badge={
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefreshAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3 py-1 text-xs font-semibold text-cyan-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh Enabled Sources
            </button>
          }
        >
          <div className="mb-3 flex gap-2">
            <input
              value={sourceQuery}
              onChange={(e) => setSourceQuery(e.target.value)}
              placeholder="Query topic for arXiv / Crossref / OpenAlex…"
              className="flex-1 rounded border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
            />
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {sources.map((s) => (
              <div key={s.id} className="rounded border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#eef4ff]">{s.name}</div>
                    <div className="font-mono text-[10px] text-[#64748b]">
                      {s.license} · {s.rate_limit_rpm} rpm · status={s.last_status}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleSource(s)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-mono ${
                        s.enabled ? 'border-emerald-400/50 text-emerald-200' : 'border-rose-400/40 text-rose-200'
                      }`}
                    >
                      {s.enabled ? 'ENABLED' : 'PAUSED'}
                    </button>
                    <button
                      type="button"
                      disabled={!s.enabled || refreshing}
                      onClick={() => void handleRefreshSource(s.id)}
                      className="rounded border border-cyan-400/40 px-2 py-0.5 text-[10px] text-cyan-200 disabled:opacity-40"
                    >
                      Refresh
                    </button>
                  </div>
                </div>
                {s.last_error && <div className="mt-1 text-[10px] text-amber-300">Notice: {s.last_error}</div>}
              </div>
            ))}
          </div>
          {history.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] font-mono text-[#9fb0cc]">
              Last Retrieval: {history[0].external_source_id} ({history[0].status}, +{history[0].items_new} new, {history[0].duplicates_skipped} dup skipped)
            </div>
          )}
        </ResearchCard>

        <div className="space-y-4">
          <ResearchCard
            title="Global Pattern Monitor"
            subtitle="Controls for source-coverage bias & duplicate reporting"
            badge={
              <button
                type="button"
                onClick={() => void api.analyzeGlobalPatterns().then(loadGraph)}
                className="rounded border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-xs text-indigo-100"
              >
                Analyze Patterns
              </button>
            }
          >
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {globalPatterns.map((gp) => (
                <div key={gp.id} className="rounded border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                  <div className="font-semibold text-[#eef4ff]">{gp.title}</div>
                  <p className="mt-0.5 text-[11px] text-[#c8d6ee]">{gp.description}</p>
                  <div className="mt-1 text-[10px] text-amber-200/80">
                    Alternative explanation: {gp.alternative_explanations[0]}
                  </div>
                </div>
              ))}
              {globalPatterns.length === 0 && (
                <div className="text-xs text-[#64748b]">Click "Analyze Patterns" or refresh sources to detect topic clusters.</div>
              )}
            </div>
          </ResearchCard>

          <form onSubmit={handleAddEvent} className="null-card p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
              <Plus className="h-3.5 w-3.5" />
              Record Local World Event
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event / paper title"
                className="col-span-2 rounded border border-slate-700 bg-[#070d1d] px-2.5 py-1 text-xs text-[#eef4ff]"
              />
              <select
                value={entityType}
                onChange={(e) => setEntityType(e.target.value)}
                className="rounded border border-slate-700 bg-[#070d1d] px-2 py-1 text-xs text-[#eef4ff]"
              >
                <option value="publication">publication</option>
                <option value="technology">technology</option>
                <option value="organization">organization</option>
                <option value="global_event">global_event</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="Topic"
                className="w-36 rounded border border-slate-700 bg-[#070d1d] px-2.5 py-1 text-xs text-[#eef4ff]"
              />
              <input
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Source-grounded summary…"
                className="flex-1 rounded border border-slate-700 bg-[#070d1d] px-2.5 py-1 text-xs text-[#eef4ff]"
              />
              <button type="submit" className="rounded border border-indigo-400/50 bg-indigo-500/20 px-3 py-1 text-xs text-indigo-100">
                Add
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
