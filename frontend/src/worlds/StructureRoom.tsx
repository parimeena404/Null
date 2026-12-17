import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { BookmarkPlus, EyeOff, GitCompare, Layers, MessageSquarePlus, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge, OriginBadge } from '../components/common/EpistemicBadge';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import { UPlotChart } from '../components/common/UPlotChart';
import type { ComparisonResult, InvariantCheckResult, PipelineStageInfo } from '../types/null';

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
  saved_representation_id?: string;
}

type StructureTab = 'inspect' | 'converter' | 'compare' | 'invariants';

export const StructureRoom: React.FC = () => {
  const { observations, selectedObservationId, selectedObservation, selectedInvestigationId, navigate, refreshAll } =
    useInvestigation();
  const [tab, setTab] = useState<StructureTab>('inspect');
  const [data, setData] = useState<StructurePayload | null>(null);
  const [pipeline, setPipeline] = useState<PipelineStageInfo[]>([]);
  const [representations, setRepresentations] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Comparison state
  const [cmpMethods, setCmpMethods] = useState<Array<{ id: string; label: string; targets: string[] }>>([]);
  const [cmpMethod, setCmpMethod] = useState('pearson_correlation');
  const [cmpRightId, setCmpRightId] = useState('');
  const [cmpResult, setCmpResult] = useState<ComparisonResult | null>(null);
  const [cmpErr, setCmpErr] = useState<string | null>(null);

  // Invariant Explorer state
  const [invGroups, setInvGroups] = useState<Array<{ id: string; label: string; targets: string[] }>>([]);
  const [invGroup, setInvGroup] = useState('scale_group');
  const [tolerance, setTolerance] = useState(0.001);
  const [invResult, setInvResult] = useState<InvariantCheckResult | null>(null);
  const [invHistory, setInvHistory] = useState<InvariantCheckResult[]>([]);

  const loadStructure = useCallback(
    async (save = false) => {
      if (!selectedObservationId) return;
      setLoading(true);
      setErr(null);
      try {
        const [res, pipeRes, repRes, methods, groups, invHist] = await Promise.all([
          api.inspectStructure(selectedObservationId, save) as Promise<unknown>,
          api.getPipeline(selectedObservationId),
          api.getRepresentations(selectedObservationId),
          api.listComparisonMethods(),
          api.listInvariantGroups(),
          api.listInvariantChecks(selectedObservationId),
        ]);
        const sPayload = res as StructurePayload;
        setData(sPayload);
        setPipeline(pipeRes.stages);
        setRepresentations(repRes as unknown as Record<string, unknown>);
        setCmpMethods(methods);
        setInvGroups(groups);
        setInvHistory(invHist);
        if (sPayload.saved_representation_id) {
          setSavedNotice(`Saved representation ${sPayload.saved_representation_id}`);
        }
        if (!cmpRightId && observations.length > 1) {
          const other = observations.find((o) => o.id !== selectedObservationId);
          if (other) setCmpRightId(other.id);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Unable to analyze observation structure');
        setData(null);
      } finally {
        setLoading(false);
      }
    },
    [cmpRightId, observations, selectedObservationId]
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

  const handleCompare = async () => {
    if (!selectedObservationId || !cmpRightId) return;
    setCmpErr(null);
    try {
      const res = await api.runComparison({
        left_type: 'observation',
        left_id: selectedObservationId,
        right_type: 'observation',
        right_id: cmpRightId,
        method: cmpMethod,
        investigation_id: selectedInvestigationId,
        save: true,
      });
      setCmpResult(res);
    } catch (e) {
      setCmpErr(e instanceof Error ? e.message : 'Comparison failed assumption check');
    }
  };

  const handleInvariantCheck = async () => {
    if (!selectedObservationId) return;
    const res = await api.checkInvariants({
      observation_id: selectedObservationId,
      transformation_group: invGroup,
      tolerance,
    });
    setInvResult(res);
    const hist = await api.listInvariantChecks(selectedObservationId);
    setInvHistory(hist);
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

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'inspect', label: 'Math & 12-Stage Pipeline', icon: Layers },
          { id: 'converter', label: 'Converter & Anonymous View', icon: EyeOff },
          { id: 'compare', label: 'Structural Comparison', icon: GitCompare },
          { id: 'invariants', label: 'Invariant Explorer', icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as StructureTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700/70 bg-[#0b1326] text-[#9fb0cc] hover:text-[#eef4ff]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {savedNotice && (
        <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {savedNotice}
        </div>
      )}
      {loading && <div className="null-card p-6 text-xs text-cyan-200">Computing mathematical invariants…</div>}
      {err && <div className="null-card p-6 text-xs text-rose-300">{err}</div>}

      {/* TAB 1: Math Inspection + 12-Stage Pipeline */}
      {tab === 'inspect' && data && !loading && (
        <>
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

          <ResearchCard title="12-Stage Observation-to-Discovery Pipeline" subtitle="Every transformation & validation stage independently inspectable">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {pipeline.map((st) => (
                <div key={st.stage} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] text-cyan-300">STAGE {st.stage}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                        st.status === 'complete'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-700/40 text-slate-300'
                      }`}
                    >
                      {st.status}
                    </span>
                  </div>
                  <div className="mt-1 font-medium text-[#eef4ff]">{st.name}</div>
                  <div className="mt-1 font-mono text-[10px] text-[#64748b]">{st.artifact_count} artifacts</div>
                </div>
              ))}
            </div>
          </ResearchCard>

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

      {/* TAB 2: Universal Converter & Anonymous View */}
      {tab === 'converter' && representations && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ResearchCard title="Metadata-Hidden Anonymous View" subtitle="Semantic labels masked for blind structural comparison">
            <pre className="max-h-72 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-cyan-200">
              {JSON.stringify(representations.metadata_hidden, null, 2)}
            </pre>
          </ResearchCard>
          <ResearchCard title="Normalized Representation" subtitle="Mean-centered / distribution normalized">
            <pre className="max-h-72 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-indigo-200">
              {JSON.stringify(representations.normalized, null, 2)}
            </pre>
          </ResearchCard>
          <ResearchCard title="Alternative Structural Projection" subtitle="Cross-paradigm representation (e.g. quartile graph)">
            <pre className="max-h-72 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-violet-200">
              {JSON.stringify(representations.alternative, null, 2)}
            </pre>
          </ResearchCard>
          <ResearchCard title="Original Provenance (Preserved Independently)" subtitle="Never overwritten by representations">
            <pre className="max-h-72 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-emerald-200">
              {JSON.stringify(representations.provenance, null, 2)}
            </pre>
          </ResearchCard>
        </div>
      )}

      {/* TAB 3: Structural Comparison Engine */}
      {tab === 'compare' && (
        <div className="space-y-4">
          <div className="null-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Compare Against</label>
              <select
                value={cmpRightId}
                onChange={(e) => setCmpRightId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-2 text-xs text-[#eef4ff]"
              >
                {observations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title} ({o.data_type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Comparison Algorithm</label>
              <select
                value={cmpMethod}
                onChange={(e) => setCmpMethod(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-2 text-xs text-[#eef4ff]"
              >
                {cmpMethods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => void handleCompare()}
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30"
            >
              Run Structural Comparison
            </button>
          </div>

          {cmpErr && <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-200">{cmpErr}</div>}

          {cmpResult && (
            <ResearchCard
              title={`${cmpResult.left_label} vs ${cmpResult.right_label}`}
              subtitle={`Method: ${cmpResult.method}`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded bg-[#050914] p-3 font-mono text-cyan-200">
                  <div className="text-[10px] text-[#64748b] uppercase mb-1">Numerical Result</div>
                  <pre>{JSON.stringify(cmpResult.result, null, 2)}</pre>
                </div>
                <div className="space-y-2">
                  <div className="rounded border border-slate-800 bg-[#070d1d] p-2.5">
                    <div className="text-[10px] font-mono uppercase text-emerald-300">Interpretation</div>
                    <p className="mt-1 text-[#c8d6ee]">{cmpResult.interpretation}</p>
                  </div>
                  <div className="rounded border border-amber-500/30 bg-amber-500/10 p-2.5">
                    <div className="text-[10px] font-mono uppercase text-amber-300">Limitations</div>
                    <p className="mt-1 text-amber-100/90">{cmpResult.limitations}</p>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#070d1d] p-2.5 font-mono text-[11px]">
                    <span className="text-[#64748b]">Transformation Sensitivity:</span>{' '}
                    {JSON.stringify(cmpResult.sensitivity)}
                  </div>
                </div>
              </div>
            </ResearchCard>
          )}
        </div>
      )}

      {/* TAB 4: Invariant Explorer */}
      {tab === 'invariants' && (
        <div className="space-y-4">
          <div className="null-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Transformation Group</label>
              <select
                value={invGroup}
                onChange={(e) => setInvGroup(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-2 text-xs text-[#eef4ff]"
              >
                {invGroups
                  .filter((g) => (selectedObservation.data_type === 'graph' ? g.targets.includes('graph') : g.targets.includes('1d')))
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Floating-Point Tolerance</label>
              <input
                type="number"
                step="0.0001"
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value) || 0.001)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-2 text-xs font-mono text-[#eef4ff]"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleInvariantCheck()}
              className="rounded-lg border border-violet-400/50 bg-violet-500/20 px-4 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/30"
            >
              Probe Invariants
            </button>
          </div>

          {invResult && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ResearchCard title="Survived Properties (Invariant Under Group)" subtitle={invResult.group_label}>
                <div className="space-y-1.5 font-mono text-xs">
                  {invResult.survived_properties.map((p) => (
                    <div key={p.property} className="flex justify-between rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5">
                      <span className="text-emerald-200">{p.property}</span>
                      <span className="text-[#c8d6ee]">Δ={p.abs_delta}</span>
                    </div>
                  ))}
                  {invResult.survived_properties.length === 0 && <div className="text-[#64748b]">No invariants survived within tolerance.</div>}
                </div>
              </ResearchCard>
              <ResearchCard title="Destroyed / Changed Properties" subtitle={`Tolerance = ${invResult.tolerance}`}>
                <div className="space-y-1.5 font-mono text-xs">
                  {invResult.lost_properties.map((p) => (
                    <div key={p.property} className="flex justify-between rounded border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5">
                      <span className="text-rose-200">{p.property}</span>
                      <span className="text-[#c8d6ee]">
                        {p.before} → {p.after}
                      </span>
                    </div>
                  ))}
                </div>
              </ResearchCard>
            </div>
          )}

          {invHistory.length > 0 && (
            <ResearchCard title="Saved Invariant Audits" subtitle="Persisted per transformation group">
              <div className="space-y-1.5 text-xs font-mono">
                {invHistory.slice(0, 5).map((h) => (
                  <div key={h.id} className="flex justify-between border-b border-slate-800/60 py-1">
                    <span className="text-cyan-200">{h.transformation_group}</span>
                    <span className="text-[#9fb0cc]">
                      survived={h.survived_properties.length} · lost={h.lost_properties.length} (tol={h.tolerance})
                    </span>
                  </div>
                ))}
              </div>
            </ResearchCard>
          )}
        </div>
      )}
    </div>
  );
};
