import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Globe2, Network, Plus, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import type { Constellation, RelationshipEdge, WorldEvent } from '../types/null';

export const WorldGraph: React.FC = () => {
  const { setSelectedObservationId, selectedInvestigationId, navigate } = useInvestigation();
  const [tab, setTab] = useState<'graph' | 'constellations'>('graph');
  const [events, setEvents] = useState<WorldEvent[]>([]);
  const [observations, setObservations] = useState<
    Array<{ id: string; title: string; data_type: string; epistemic_stage: string; origin_class: string }>
  >([]);
  const [relationships, setRelationships] = useState<RelationshipEdge[]>([]);
  const [constellations, setConstellations] = useState<Constellation[]>([]);
  const [filterType, setFilterType] = useState('all');

  const [title, setTitle] = useState('');
  const [entityType, setEntityType] = useState('publication');
  const [domain, setDomain] = useState('physics');
  const [summary, setSummary] = useState('');

  // Manual constellation creation
  const [constTitle, setConstTitle] = useState('');
  const [constExp, setConstExp] = useState('');
  const [selectedObsForConst, setSelectedObsForConst] = useState<string[]>([]);

  const loadGraph = useCallback(async () => {
    const [res, consts] = await Promise.all([api.getWorldGraph(filterType), api.listConstellations()]);
    setEvents(res.world_events);
    setObservations(res.observations);
    setRelationships(res.relationships);
    setConstellations(consts);
  }, [filterType]);

  useEffect(() => {
    void loadGraph();
  }, [loadGraph]);

  const flowData = useMemo(() => {
    const nodes: Node[] = [];
    events.forEach((ev, i) => {
      nodes.push({
        id: ev.id,
        position: { x: 40 + (i % 3) * 260, y: 35 + Math.floor(i / 3) * 115 },
        data: { label: `[${ev.entity_type}] ${ev.title}` },
        style: {
          background: '#0f172a',
          color: '#e0e7ff',
          border: '1px solid #6366f1',
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 230,
        },
      });
    });

    observations.slice(0, 6).forEach((obs, i) => {
      nodes.push({
        id: obs.id,
        position: { x: 80 + (i % 3) * 260, y: 310 + Math.floor(i / 3) * 95 },
        data: { label: `OBS: ${obs.title}` },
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
      .map((r) => ({
        id: r.id,
        source: r.source_id,
        target: r.target_id,
        label: r.relation_type,
        style: { stroke: '#22d3ee' },
        labelStyle: { fill: '#9fb0cc', fontSize: 10 },
      }));

    return { nodes, edges };
  }, [events, observations, relationships]);

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createWorldEvent({ title: title.trim(), entity_type: entityType, domain, summary });
    setTitle('');
    setSummary('');
    await loadGraph();
  };

  const handleAutoConstellations = async () => {
    await api.autoClusterConstellations(selectedInvestigationId ?? undefined);
    await loadGraph();
  };

  const handleCreateManualConstellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!constTitle.trim() || selectedObsForConst.length === 0) return;
    await api.createConstellation({
      investigation_id: selectedInvestigationId,
      title: constTitle.trim(),
      explanation: constExp.trim() || 'Manual researcher grouping (inferred relationship; not an established causal claim).',
      members: selectedObsForConst.map((id) => ({ member_type: 'observation', member_id: id })),
    });
    setConstTitle('');
    setConstExp('');
    setSelectedObsForConst([]);
    await loadGraph();
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
            World 7 · The World Graph & Knowledge Constellations
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Global Scientific Context & Structural Concept Clusters
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('graph')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === 'graph' ? 'border-indigo-400 bg-indigo-500/20 text-indigo-100' : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
            }`}
          >
            Global Entity Graph
          </button>
          <button
            type="button"
            onClick={() => setTab('constellations')}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === 'constellations'
                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Knowledge Constellations ({constellations.length})
          </button>
        </div>
      </div>

      {tab === 'graph' && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'publication', 'technology', 'organization', 'mathematical_finding'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`rounded-full px-2.5 py-1 text-xs border ${
                  filterType === t
                    ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100'
                    : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <GraphContainer
            title="Connected Scientific Universe"
            subtitle="Indigo = publications, technologies & organizations · Cyan = local NULL observations"
            heightClass="h-[420px]"
          >
            <ReactFlow
              nodes={flowData.nodes}
              edges={flowData.edges}
              onNodeClick={(_, node) => {
                if (observations.some((o) => o.id === node.id)) {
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

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form onSubmit={handleAddEvent} className="null-card p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-200">
                <Plus className="h-4 w-4" />
                Record Scientific / Global Entity
              </div>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title (e.g., Paper, Tech, Organization)"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={entityType}
                  onChange={(e) => setEntityType(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#070d1d] px-2 py-1.5 text-xs text-[#eef4ff]"
                >
                  <option value="publication">publication</option>
                  <option value="technology">technology</option>
                  <option value="organization">organization</option>
                  <option value="mathematical_finding">mathematical_finding</option>
                  <option value="global_event">global_event</option>
                </select>
                <input
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="Domain"
                  className="rounded-lg border border-slate-700 bg-[#070d1d] px-2 py-1.5 text-xs text-[#eef4ff]"
                />
              </div>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Context summary…"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
              />
              <button
                type="submit"
                className="w-full rounded-lg border border-indigo-400/50 bg-indigo-500/20 py-1.5 text-xs font-semibold text-indigo-100"
              >
                Add to World Graph
              </button>
            </form>

            <div className="lg:col-span-2">
              <ResearchCard title="Registered Entities & Provenance" subtitle="Database-backed (live external connectors arrive in Prompt 3)">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
                  {events.map((ev) => (
                    <div key={ev.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] text-indigo-300">
                        <Globe2 className="h-3 w-3" />
                        {ev.entity_type} · {ev.occurred_at}
                      </div>
                      <div className="mt-1 font-semibold text-[#eef4ff]">{ev.title}</div>
                      <p className="mt-0.5 text-[11px] text-[#9fb0cc] line-clamp-2">{ev.summary}</p>
                    </div>
                  ))}
                </div>
              </ResearchCard>
            </div>
          </div>
        </>
      )}

      {tab === 'constellations' && (
        <div className="space-y-4">
          <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#eef4ff]">Knowledge Constellations</h2>
              <p className="text-xs text-[#9fb0cc]">
                Candidate structural clusters are heuristic groupings—never presented as established causal facts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAutoConstellations()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100"
            >
              <Sparkles className="h-4 w-4" />
              Auto-Group Entropy Constellations
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form onSubmit={handleCreateManualConstellation} className="null-card p-4 space-y-2.5">
              <div className="text-xs font-semibold text-cyan-200">Create Manual Constellation</div>
              <input
                value={constTitle}
                onChange={(e) => setConstTitle(e.target.value)}
                placeholder="Cluster title"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              />
              <textarea
                rows={2}
                value={constExp}
                onChange={(e) => setConstExp(e.target.value)}
                placeholder="Relationship explanation & caveats…"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              />
              <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-800 rounded p-2 bg-[#070d1d]">
                {observations.map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-[11px] text-[#c8d6ee] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedObsForConst.includes(o.id)}
                      onChange={(e) =>
                        setSelectedObsForConst((prev) =>
                          e.target.checked ? [...prev, o.id] : prev.filter((x) => x !== o.id)
                        )
                      }
                    />
                    <span className="truncate">{o.title}</span>
                  </label>
                ))}
              </div>
              <button
                type="submit"
                className="w-full rounded-lg border border-cyan-400/45 bg-cyan-500/15 py-1.5 text-xs font-semibold text-cyan-100"
              >
                Save Manual Constellation
              </button>
            </form>

            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
              {constellations.map((c) => (
                <ResearchCard
                  key={c.id}
                  title={c.title}
                  subtitle={`Mode: ${c.grouping_mode} · ${c.members.length} members`}
                >
                  <p className="text-xs text-[#c8d6ee]">{c.explanation}</p>
                  <div className="mt-2 space-y-1 font-mono text-[11px]">
                    {c.members.map((m) => (
                      <div key={m.id} className="flex justify-between rounded border border-slate-800 bg-[#070d1d] px-2 py-1">
                        <span className="text-cyan-200">{m.member_id}</span>
                        <span className="text-[#9fb0cc]">{m.role_note || m.member_type}</span>
                      </div>
                    ))}
                  </div>
                </ResearchCard>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
