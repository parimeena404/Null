import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { BookmarkPlus, MessageSquarePlus } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge, OriginBadge } from '../components/common/EpistemicBadge';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import { UPlotChart } from '../components/common/UPlotChart';

interface StructurePayload {
  observation_id: string;
  title: string;
  data_type: string;
  origin_class: string;
  units: string | null;
  representation: string;
  summary: Record<string, unknown>;
  series?: Array<{ x: number; y: number }>;
  spectrum?: Array<{ frequency: number; power: number }>;
  autocorrelation?: Array<{ lag: number; correlation: number }>;
  phase_space?: Array<{ x: number; y: number }>;
  dominant_frequencies?: Array<{ frequency: number; power: number; power_fraction: number }>;
  nodes?: Array<{ id: string; degree: number }>;
  edges?: Array<{ source: string; target: string }>;
  top_nodes?: Array<{ id: string; degree: number; degree_centrality: number; betweenness: number }>;
  column_stats?: Array<{ column: string; mean: number; std: number; min: number; max: number }>;
  correlation_matrix?: number[][];
  saved_representation_id?: string;
}

export const StructureRoom: React.FC = () => {
  const { selectedObservationId, selectedObservation, navigate, refreshAll } = useInvestigation();
  const [data, setData] = useState<StructurePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const loadStructure = useCallback(
    async (save = false) => {
      if (!selectedObservationId) return;
      setLoading(true);
      setErr(null);
      try {
        const res = (await api.inspectStructure(selectedObservationId, save)) as unknown as StructurePayload;
        setData(res);
        if (res.saved_representation_id) {
          setSavedNotice(`Saved representation ${res.saved_representation_id}`);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Unable to analyze observation structure');
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [selectedObservationId]
  );

  useEffect(() => {
    setSavedNotice(null);
    void loadStructure(false);
  }, [loadStructure]);

  const graphFlow = useMemo(() => {
    if (!data?.nodes || !data?.edges) return { nodes: [] as Node[], edges: [] as Edge[] };
    const count = data.nodes.length;
    const nodes: Node[] = data.nodes.map((n, idx) => {
      const angle = (2 * Math.PI * idx) / Math.max(count, 1);
      const radius = 150 + (n.degree > 4 ? -45 : 35);
      return {
        id: n.id,
        position: { x: 260 + Math.cos(angle) * radius, y: 200 + Math.sin(angle) * radius },
        data: { label: `${n.id} (deg ${n.degree})` },
        style: {
          background: '#0b1326',
          color: '#eef4ff',
          border: n.degree >= 5 ? '1px solid #22d3ee' : '1px solid #475569',
          borderRadius: 8,
          fontSize: 11,
          padding: '4px 8px',
        },
      };
    });
    const edges: Edge[] = data.edges.map((e, idx) => ({
      id: `ge-${idx}`,
      source: e.source,
      target: e.target,
      style: { stroke: 'rgba(34,211,238,0.35)' },
    }));
    return { nodes, edges };
  }, [data]);

  const handleAddAnnotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObservationId || !noteText.trim()) return;
    await api.createAnnotation({
      target_type: 'observation',
      target_id: selectedObservationId,
      content: noteText.trim(),
      epistemic_tag: 'mathematical_note',
    });
    setNoteText('');
    setSavedNotice('Annotation preserved in Memory Vault.');
    await refreshAll();
  };

  if (!selectedObservation) {
    return <div className="null-card p-6 text-sm text-[#9fb0cc]">Select an observation first.</div>;
  }

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
              World 2 · The Structure Room
            </span>
            <OriginBadge origin={selectedObservation.origin_class} />
            <EpistemicBadge value={selectedObservation.epistemic_stage} />
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">{selectedObservation.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStructure(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Save Representation
          </button>
          <button
            type="button"
            onClick={() => navigate('parallel_universes')}
            className="rounded-lg border border-violet-400/45 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-100 hover:bg-violet-500/25"
          >
            Branch Parallel Universe →
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {savedNotice}
        </div>
      )}
      {loading && <div className="null-card p-6 text-xs text-cyan-200">Computing mathematical invariants…</div>}
      {err && <div className="null-card p-6 text-xs text-rose-300">{err}</div>}

      {data && !loading && (
        <>
          {/* Mathematical Invariants Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {Object.entries(data.summary).map(([k, v]) => (
              <div key={k} className="null-card p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#64748b]">{k.replace(/_/g, ' ')}</div>
                <div className="mt-1 text-sm font-mono font-semibold text-cyan-200 truncate">
                  {Array.isArray(v) ? v.slice(0, 3).join(', ') : String(v)}
                </div>
              </div>
            ))}
          </div>

          {/* 1D Signal / Time-Series Charts */}
          {data.series && data.series.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <UPlotChart
                title={`Observed Trajectory (${data.units ?? 'raw units'})`}
                xData={data.series.map((p) => p.x)}
                yData={data.series.map((p) => p.y)}
                yLabel="Value"
                color="#22d3ee"
              />
              {data.spectrum && data.spectrum.length > 0 && (
                <UPlotChart
                  title="FFT Spectral Power Density"
                  xData={data.spectrum.map((p) => p.frequency)}
                  yData={data.spectrum.map((p) => p.power)}
                  yLabel="Power"
                  color="#818cf8"
                />
              )}
              {data.autocorrelation && data.autocorrelation.length > 0 && (
                <UPlotChart
                  title="Autocorrelation Function (Lags 1..16)"
                  xData={data.autocorrelation.map((p) => p.lag)}
                  yData={data.autocorrelation.map((p) => p.correlation)}
                  yLabel="ACF"
                  color="#34d399"
                />
              )}
              {data.phase_space && data.phase_space.length > 0 && (
                <UPlotChart
                  title="Delay Phase-Space Embedding (x_t vs x_{t+1})"
                  xData={data.phase_space.map((p) => p.x)}
                  yData={data.phase_space.map((p) => p.y)}
                  yLabel="x_{t+1}"
                  color="#f472b6"
                  scatter
                />
              )}
            </div>
          )}

          {/* Graph Representation */}
          {data.representation === 'graph' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <GraphContainer title="Network Topology Map" subtitle="Hubs highlighted in electric cyan" heightClass="h-[400px]">
                  <ReactFlow nodes={graphFlow.nodes} edges={graphFlow.edges} fitView>
                    <Background color="#1e293b" gap={20} />
                    <Controls />
                  </ReactFlow>
                </GraphContainer>
              </div>
              <ResearchCard title="Top Centrality Nodes" subtitle="Degree & betweenness">
                <div className="space-y-2 max-h-[360px] overflow-y-auto">
                  {data.top_nodes?.map((n) => (
                    <div key={n.id} className="flex items-center justify-between rounded border border-slate-800 bg-[#070d1d] px-2.5 py-1.5 font-mono text-xs">
                      <span className="text-cyan-200">{n.id}</span>
                      <span className="text-[#9fb0cc]">deg={n.degree} · bet={n.betweenness}</span>
                    </div>
                  ))}
                </div>
              </ResearchCard>
            </div>
          )}

          {/* Matrix Representation */}
          {data.representation === 'matrix' && data.column_stats && (
            <ResearchCard title="Matrix Column Statistics" subtitle="Computed via NumPy / SVD">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="text-[#64748b] border-b border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Column</th>
                      <th className="py-2 pr-4">Mean</th>
                      <th className="py-2 pr-4">Std</th>
                      <th className="py-2 pr-4">Min</th>
                      <th className="py-2 pr-4">Max</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.column_stats.map((c) => (
                      <tr key={c.column} className="border-b border-slate-800/50 text-[#eef4ff]">
                        <td className="py-2 pr-4 text-cyan-300">{c.column}</td>
                        <td className="py-2 pr-4">{c.mean}</td>
                        <td className="py-2 pr-4">{c.std}</td>
                        <td className="py-2 pr-4">{c.min}</td>
                        <td className="py-2 pr-4">{c.max}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ResearchCard>
          )}

          {/* Annotation Form */}
          <form onSubmit={handleAddAnnotation} className="null-card p-4 flex flex-col sm:flex-row gap-3">
            <input
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Record a mathematical observation or unresolved question (raw data stays untouched)…"
              className="flex-1 rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-2 text-xs text-[#eef4ff]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Save Note
            </button>
          </form>
        </>
      )}
    </div>
  );
};
