import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AlertTriangle, GitBranch, Play, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import { UPlotChart } from '../components/common/UPlotChart';
import type { TransformationUniverse, WhatIfSimulation } from '../types/null';

export const ParallelUniverses: React.FC = () => {
  const { selectedObservationId, selectedUniverseId, setSelectedUniverseId, navigate } = useInvestigation();
  const [tab, setTab] = useState<'universes' | 'whatif'>('universes');
  const [parentTitle, setParentTitle] = useState('');
  const [dataType, setDataType] = useState('sequence');
  const [rawPayload, setRawPayload] = useState<Record<string, unknown>>({});
  const [universes, setUniverses] = useState<TransformationUniverse[]>([]);
  const [operations, setOperations] = useState<Array<{ id: string; label: string; targets: string[]; params: string[] }>>([]);

  const [parentTxId, setParentTxId] = useState<string>('');
  const [operation, setOperation] = useState<string>('permute');
  const [universeName, setUniverseName] = useState<string>('Permuted Surrogate Universe');
  const [seed, setSeed] = useState<number>(42);
  const [paramStr, setParamStr] = useState<string>('{}');
  const [creating, setCreating] = useState(false);
  const [compareView, setCompareView] = useState<'overlay' | 'side_by_side'>('overlay');
  const [animating, setAnimating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [simType, setSimType] = useState('noise_sweep');
  const [scenarioName, setScenarioName] = useState('Sensor Noise 2x Stress Simulation');
  const [simParams, setSimParams] = useState('{"noise_std_multiplier": 0.75}');
  const [simulations, setSimulations] = useState<WhatIfSimulation[]>([]);
  const [activeSim, setActiveSim] = useState<WhatIfSimulation | null>(null);

  const loadData = useCallback(async () => {
    if (!selectedObservationId) return;
    try {
      const [uRes, ops, wi] = await Promise.all([
        api.getObservationUniverses(selectedObservationId),
        api.listOperations(),
        api.listWhatIf(selectedObservationId),
      ]);
      setParentTitle(uRes.observation.title);
      setDataType(uRes.observation.data_type);
      setRawPayload(uRes.observation.raw_payload);
      setUniverses(uRes.universes);
      setOperations(ops);
      setSimulations(wi);
      if (wi.length > 0 && !activeSim) setActiveSim(wi[0]);
      const compatible = ops.filter((o) =>
        uRes.observation.data_type === 'graph' ? o.targets.includes('graph') : !o.targets.includes('graph')
      );
      if (compatible.length > 0 && !compatible.some((c) => c.id === operation)) {
        setOperation(compatible[0].id);
      }
      if (uRes.universes.length > 0 && !uRes.universes.some((u) => u.id === selectedUniverseId)) {
        setSelectedUniverseId(uRes.universes[uRes.universes.length - 1].id);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load parallel universes');
    }
  }, [activeSim, operation, selectedObservationId, selectedUniverseId, setSelectedUniverseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!animating || universes.length === 0) return;
    let idx = 0;
    const timer = window.setInterval(() => {
      setSelectedUniverseId(universes[idx].id);
      idx += 1;
      if (idx >= universes.length) {
        setAnimating(false);
        window.clearInterval(timer);
      }
    }, 1100);
    return () => window.clearInterval(timer);
  }, [animating, setSelectedUniverseId, universes]);

  const compatibleOps = useMemo(
    () => operations.filter((o) => (dataType === 'graph' ? o.targets.includes('graph') : !o.targets.includes('graph'))),
    [dataType, operations]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObservationId) return;
    setCreating(true);
    setErr(null);
    try {
      const parsedParams = JSON.parse(paramStr || '{}') as Record<string, unknown>;
      const created = await api.createUniverse({
        observation_id: selectedObservationId,
        parent_transformation_id: parentTxId || null,
        universe_name: universeName.trim() || `${operation} branch`,
        operation,
        params: parsedParams,
        seed,
      });
      setSelectedUniverseId(created.id);
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Transformation failed');
    } finally {
      setCreating(false);
    }
  };

  const handleRunWhatIf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObservationId) return;
    setErr(null);
    try {
      const parsed = JSON.parse(simParams || '{}') as Record<string, unknown>;
      const res = await api.runWhatIf({
        observation_id: selectedObservationId,
        scenario_name: scenarioName.trim() || simType,
        simulation_type: simType,
        parameters: parsed,
        seed,
      });
      setActiveSim(res);
      await loadData();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Simulation failed');
    }
  };

  const lineageGraph = useMemo(() => {
    const nodes: Node[] = [
      {
        id: 'root',
        position: { x: 40, y: 140 },
        data: { label: `ORIGINAL: ${parentTitle}` },
        style: {
          background: '#082f49',
          color: '#e0f2fe',
          border: '1px solid #22d3ee',
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 210,
        },
      },
    ];
    const edges: Edge[] = [];
    const byDepth: Record<number, number> = {};
    universes.forEach((u) => {
      const idxAtDepth = byDepth[u.lineage_depth] ?? 0;
      byDepth[u.lineage_depth] = idxAtDepth + 1;
      const isSelected = u.id === selectedUniverseId;
      nodes.push({
        id: u.id,
        position: { x: 40 + u.lineage_depth * 260, y: 40 + idxAtDepth * 95 },
        data: { label: `${u.universe_name} [${u.operation}]` },
        style: {
          background: isSelected ? '#1e1b4b' : '#0b1326',
          color: '#eef4ff',
          border: isSelected ? '2px solid #a78bfa' : '1px solid #475569',
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 220,
        },
      });
      edges.push({
        id: `e-${u.id}`,
        source: u.parent_transformation_id || 'root',
        target: u.id,
        animated: true,
        style: { stroke: '#8b5cf6' },
      });
    });
    return { nodes, edges };
  }, [parentTitle, selectedUniverseId, universes]);

  const activeUniverse = universes.find((u) => u.id === selectedUniverseId) ?? null;

  const origVals = Array.isArray(rawPayload.values) ? (rawPayload.values as number[]) : [];
  const compVals =
    activeUniverse?.output_payload && Array.isArray(activeUniverse.output_payload.values)
      ? (activeUniverse.output_payload.values as number[])
      : [];
  const simVals =
    activeSim?.simulated_payload && Array.isArray(activeSim.simulated_payload.values)
      ? (activeSim.simulated_payload.values as number[])
      : [];

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-violet-300">
            World 3 · Parallel Universes & What-If Simulator
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">{parentTitle || 'Select an Observation'}</h1>
          <p className="text-xs text-[#9fb0cc]">
            Transformations branch immutably from original data; What-If scenarios simulate hypothetical perturbations.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('universes')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === 'universes'
                ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
            }`}
          >
            Parallel Universes
          </button>
          <button
            type="button"
            onClick={() => setTab('whatif')}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
              tab === 'whatif'
                ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
            }`}
          >
            What-If Universe
          </button>
          <button
            type="button"
            onClick={() => navigate('experiment_chamber')}
            className="rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
          >
            Test in Experiment Chamber →
          </button>
        </div>
      </div>

      {err && <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{err}</div>}

      {tab === 'universes' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form onSubmit={handleCreate} className="null-card p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-violet-200">
                <GitBranch className="h-4 w-4" />
                Spawn Parallel Universe
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Parent Branch</label>
                <select
                  value={parentTxId}
                  onChange={(e) => setParentTxId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
                >
                  <option value="">Original Raw Observation</option>
                  {universes.map((u) => (
                    <option key={u.id} value={u.id}>
                      L{u.lineage_depth}: {u.universe_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Mathematical Operation</label>
                <select
                  value={operation}
                  onChange={(e) => {
                    setOperation(e.target.value);
                    setUniverseName(`${e.target.value.replace(/_/g, ' ')} branch`);
                  }}
                  className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
                >
                  {compatibleOps.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Universe Name</label>
                <input
                  value={universeName}
                  onChange={(e) => setUniverseName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Seed</label>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 0)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs font-mono text-[#eef4ff]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Params JSON</label>
                  <input
                    value={paramStr}
                    onChange={(e) => setParamStr(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs font-mono text-[#eef4ff]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-500/25 border border-violet-400/50 py-2 text-xs font-semibold text-violet-100 hover:bg-violet-500/35"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {creating ? 'Transforming…' : 'Create Parallel Universe'}
              </button>
            </form>

            <div className="lg:col-span-2">
              <GraphContainer
                title="Transformation Lineage Tree"
                subtitle="Click any branch or animate traversal across transformations"
                heightClass="h-[340px]"
                actions={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCompareView((v) => (v === 'overlay' ? 'side_by_side' : 'overlay'))}
                      className="rounded border border-slate-700 px-2 py-1 text-[11px] text-[#c8d6ee]"
                    >
                      View: {compareView === 'overlay' ? 'Overlay' : 'Side-by-Side'}
                    </button>
                    <button
                      type="button"
                      disabled={universes.length === 0}
                      onClick={() => setAnimating((a) => !a)}
                      className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/15 px-2 py-1 text-[11px] text-violet-200 disabled:opacity-40"
                    >
                      <Play className="h-3 w-3" />
                      {animating ? 'Playing…' : 'Animate Branches'}
                    </button>
                  </div>
                }
              >
                <ReactFlow
                  nodes={lineageGraph.nodes}
                  edges={lineageGraph.edges}
                  onNodeClick={(_, node) => {
                    if (node.id !== 'root') setSelectedUniverseId(node.id);
                  }}
                  fitView
                >
                  <Background color="#1e293b" gap={20} />
                  <Controls />
                </ReactFlow>
              </GraphContainer>
            </div>
          </div>

          {activeUniverse && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                {origVals.length > 0 && compVals.length > 0 ? (
                  compareView === 'overlay' ? (
                    <UPlotChart
                      title={`Overlay: Original vs ${activeUniverse.universe_name}`}
                      xData={Array.from({ length: Math.min(origVals.length, compVals.length) }, (_, i) => i)}
                      yData={origVals.slice(0, compVals.length)}
                      yCompare={compVals.slice(0, origVals.length)}
                      yLabel="Original"
                      compareLabel={activeUniverse.universe_name}
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <UPlotChart
                        title="Original Observation"
                        xData={Array.from({ length: origVals.length }, (_, i) => i)}
                        yData={origVals}
                        yLabel="Original"
                      />
                      <UPlotChart
                        title={activeUniverse.universe_name}
                        xData={Array.from({ length: compVals.length }, (_, i) => i)}
                        yData={compVals}
                        yLabel={activeUniverse.operation}
                        color="#a78bfa"
                      />
                    </div>
                  )
                ) : (
                  <ResearchCard title={activeUniverse.universe_name} subtitle={`Operation: ${activeUniverse.operation}`}>
                    <pre className="max-h-48 overflow-auto font-mono text-[11px] text-cyan-200">
                      {JSON.stringify(activeUniverse.output_summary, null, 2)}
                    </pre>
                  </ResearchCard>
                )}
              </div>
              <ResearchCard title="Structural Delta & Preserved Info" subtitle={`Lineage Depth ${activeUniverse.lineage_depth}`}>
                <div className="space-y-1.5 font-mono text-xs">
                  {Object.entries(activeUniverse.output_summary.delta ?? {}).map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between border-b border-slate-800/60 py-1">
                      <span className="text-[#9fb0cc]">{k}</span>
                      <span className="text-violet-200">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </ResearchCard>
            </div>
          )}
        </>
      )}

      {/* TAB 2: What-If Controlled Simulator */}
      {tab === 'whatif' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            All What-If outputs are explicitly marked hypothetical simulations under ceteris paribus assumptions—never empirical observations.
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form onSubmit={handleRunWhatIf} className="null-card p-4 space-y-3">
              <div className="text-xs font-semibold text-amber-200">Configure Hypothetical Scenario</div>
              <input
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="Scenario name"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              />
              <select
                value={simType}
                onChange={(e) => {
                  const v = e.target.value;
                  setSimType(v);
                  if (v === 'noise_sweep') setSimParams('{"noise_std_multiplier": 0.75}');
                  else if (v === 'hub_and_edge_ablation') setSimParams('{"remove_top_hubs": 2}');
                  else if (v === 'clamp_variable_constant') setSimParams('{"from_fraction": 0.5}');
                  else if (v === 'single_condition_perturbation') setSimParams('{"gain": 1.35, "offset": 0.2}');
                  else setSimParams('{}');
                }}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              >
                <option value="noise_sweep">What if measurement noise changes?</option>
                <option value="sampling_interval_double">What if observation interval doubles?</option>
                <option value="clamp_variable_constant">What if variable stays constant after midpoint?</option>
                <option value="single_condition_perturbation">What if single condition gain/offset shifts?</option>
                <option value="hub_and_edge_ablation">What if network loses top hubs? (Graphs)</option>
              </select>
              <input
                value={simParams}
                onChange={(e) => setSimParams(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs font-mono text-[#eef4ff]"
              />
              <button
                type="submit"
                className="w-full rounded-lg border border-amber-400/50 bg-amber-500/20 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                Run Hypothetical Simulation
              </button>
              <div className="space-y-1.5 pt-2 border-t border-slate-800 max-h-40 overflow-y-auto">
                {simulations.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSim(s)}
                    className={`w-full text-left rounded border px-2 py-1 text-[11px] ${
                      activeSim?.id === s.id ? 'border-amber-400 bg-amber-500/15' : 'border-slate-800 bg-[#070d1d]'
                    }`}
                  >
                    [SIM] {s.scenario_name}
                  </button>
                ))}
              </div>
            </form>

            <div className="lg:col-span-2 space-y-4">
              {activeSim ? (
                <>
                  {origVals.length > 0 && simVals.length > 0 && (
                    <UPlotChart
                      title={`[SIMULATION] Original vs ${activeSim.scenario_name}`}
                      xData={Array.from({ length: Math.min(origVals.length, simVals.length) }, (_, i) => i)}
                      yData={origVals.slice(0, simVals.length)}
                      yCompare={simVals.slice(0, origVals.length)}
                      yLabel="Original"
                      compareLabel="Simulated"
                      compareColor="#f59e0b"
                    />
                  )}
                  <ResearchCard title={`Simulation Report: ${activeSim.scenario_name}`} subtitle="Hypothetical assumptions & limitations">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="font-mono text-[10px] uppercase text-amber-300">Assumptions</div>
                        <ul className="mt-1 list-disc list-inside text-[#c8d6ee] space-y-1">
                          {activeSim.assumptions.map((a, idx) => (
                            <li key={idx}>{a}</li>
                          ))}
                        </ul>
                        <div className="mt-2 font-mono text-[10px] uppercase text-rose-300">Limitations</div>
                        <p className="mt-0.5 text-[#9fb0cc]">{activeSim.limitations}</p>
                      </div>
                      <pre className="rounded bg-[#050914] p-2.5 font-mono text-[11px] text-amber-200 overflow-auto max-h-44">
                        {JSON.stringify({ original: activeSim.original_summary, simulated: activeSim.simulated_summary }, null, 2)}
                      </pre>
                    </div>
                  </ResearchCard>
                </>
              ) : (
                <div className="null-card p-6 text-xs text-[#9fb0cc]">Run a hypothetical scenario on the left to inspect simulated outcomes.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
