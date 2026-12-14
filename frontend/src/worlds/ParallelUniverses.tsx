import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GitBranch, Sparkles } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';
import { UPlotChart } from '../components/common/UPlotChart';
import type { TransformationUniverse } from '../types/null';

export const ParallelUniverses: React.FC = () => {
  const { selectedObservationId, selectedUniverseId, setSelectedUniverseId, navigate } = useInvestigation();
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
  const [err, setErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!selectedObservationId) return;
    try {
      const [uRes, ops] = await Promise.all([
        api.getObservationUniverses(selectedObservationId),
        api.listOperations(),
      ]);
      setParentTitle(uRes.observation.title);
      setDataType(uRes.observation.data_type);
      setRawPayload(uRes.observation.raw_payload);
      setUniverses(uRes.universes);
      setOperations(ops);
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
  }, [operation, selectedObservationId, selectedUniverseId, setSelectedUniverseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-violet-300">
            World 3 · Parallel Universes (Counterfactual Lineage)
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">{parentTitle || 'Select an Observation'}</h1>
          <p className="text-xs text-[#9fb0cc]">
            Transformations branch immutably from the original observation or any child universe.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('experiment_chamber')}
          className="rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
        >
          Test Universe in Experiment Chamber →
        </button>
      </div>

      {err && <div className="rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">{err}</div>}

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
            subtitle="Click a node in the list below to inspect its structural delta"
            heightClass="h-[340px]"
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

      {/* Comparison & Delta Readout */}
      {activeUniverse && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            {origVals.length > 0 && compVals.length > 0 ? (
              <UPlotChart
                title={`Original vs ${activeUniverse.universe_name}`}
                xData={Array.from({ length: Math.min(origVals.length, compVals.length) }, (_, i) => i)}
                yData={origVals.slice(0, compVals.length)}
                yCompare={compVals.slice(0, origVals.length)}
                yLabel="Original"
                compareLabel={activeUniverse.universe_name}
              />
            ) : (
              <ResearchCard title={activeUniverse.universe_name} subtitle={`Operation: ${activeUniverse.operation}`}>
                <pre className="max-h-48 overflow-auto font-mono text-[11px] text-cyan-200">
                  {JSON.stringify(activeUniverse.output_summary, null, 2)}
                </pre>
              </ResearchCard>
            )}
          </div>
          <ResearchCard title="Structural Delta vs Parent" subtitle={`Lineage Depth ${activeUniverse.lineage_depth}`}>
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
    </div>
  );
};
