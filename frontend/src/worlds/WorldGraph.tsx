import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Globe2, Plus } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import type { RelationshipEdge, WorldEvent } from '../types/null';

export const WorldGraph: React.FC = () => {
  const { setSelectedObservationId, navigate } = useInvestigation();
  const [events, setEvents] = useState<WorldEvent[]>([]);
  const [observations, setObservations] = useState<
    Array<{ id: string; title: string; data_type: string; epistemic_stage: string; origin_class: string }>
  >([]);
  const [relationships, setRelationships] = useState<RelationshipEdge[]>([]);
  const [filterType, setFilterType] = useState('all');

  const [title, setTitle] = useState('');
  const [entityType, setEntityType] = useState('publication');
  const [domain, setDomain] = useState('physics');
  const [summary, setSummary] = useState('');

  const loadGraph = useCallback(async () => {
    const res = await api.getWorldGraph(filterType);
    setEvents(res.world_events);
    setObservations(res.observations);
    setRelationships(res.relationships);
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

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-indigo-300">
            World 7 · The World Graph
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Global Scientific Context & Local Observation Linkages
          </h1>
        </div>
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
      </div>

      <GraphContainer
        title="Connected Scientific Universe"
        subtitle="Indigo = publications, technologies & organizations · Cyan = local NULL observations"
        heightClass="h-[430px]"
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
          <ResearchCard title="Registered Entities & Provenance" subtitle="Database-backed (live connectors arrive in Prompt 3)">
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
    </div>
  );
};
