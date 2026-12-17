import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Archive, CheckCircle2, Clock, Dna, Download, Play, Search, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge, OriginBadge } from '../components/common/EpistemicBadge';
import { GraphContainer, ResearchCard } from '../components/common/ResearchCard';

export const MemoryVault: React.FC = () => {
  const { discoveries, selectedObservationId, setSelectedObservationId, navigate } = useInvestigation();
  const [tab, setTab] = useState<'vault' | 'genome' | 'temporal'>('vault');
  const [query, setQuery] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [results, setResults] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [replayMsg, setReplayMsg] = useState<string | null>(null);
  const [integrityStatus, setIntegrityStatus] = useState<string | null>(null);

  // Discovery Genome state
  const [selectedDiscoveryId, setSelectedDiscoveryId] = useState<string>('');
  const [genome, setGenome] = useState<Awaited<ReturnType<typeof api.getDiscoveryGenome>> | null>(null);

  // Temporal Observatory state
  const [temporal, setTemporal] = useState<Awaited<ReturnType<typeof api.getTemporalObservatory>> | null>(null);

  const runSearch = useCallback(async () => {
    const res = await api.searchVault(query, entityType);
    setResults(res.results);
  }, [entityType, query]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  useEffect(() => {
    if (!selectedDiscoveryId && discoveries.length > 0) {
      setSelectedDiscoveryId(discoveries[0].id);
    }
  }, [discoveries, selectedDiscoveryId]);

  useEffect(() => {
    if (tab === 'genome' && selectedDiscoveryId) {
      void api.getDiscoveryGenome(selectedDiscoveryId).then(setGenome).catch(() => {});
    }
    if (tab === 'temporal') {
      void api.getTemporalObservatory(selectedObservationId ?? undefined).then(setTemporal).catch(() => {});
    }
  }, [selectedDiscoveryId, selectedObservationId, tab]);

  const genomeFlow = useMemo(() => {
    if (!genome) return { nodes: [] as Node[], edges: [] as Edge[] };
    const colX: Record<string, number> = {
      observation: 20,
      transformation: 260,
      hypothesis: 500,
      experiment: 740,
      discovery: 980,
      branch: 1200,
    };
    const countByKind: Record<string, number> = {};
    const nodes: Node[] = genome.genealogy_graph.nodes.map((n) => {
      const rowIdx = countByKind[n.kind] ?? 0;
      countByKind[n.kind] = rowIdx + 1;
      const borderMap: Record<string, string> = {
        observation: '#22d3ee',
        transformation: '#8b5cf6',
        hypothesis: '#f59e0b',
        experiment: '#3b82f6',
        discovery: '#10b981',
        branch: '#ec4899',
      };
      return {
        id: n.id,
        position: { x: colX[n.kind] ?? 200, y: 30 + rowIdx * 90 },
        data: { label: `[${n.kind.toUpperCase()}] ${n.label}` },
        style: {
          background: '#0b1326',
          color: '#eef4ff',
          border: `1px solid ${borderMap[n.kind] ?? '#64748b'}`,
          borderRadius: 8,
          fontSize: 11,
          padding: 8,
          width: 210,
        },
      };
    });
    const ids = new Set(nodes.map((n) => n.id));
    const edges: Edge[] = genome.genealogy_graph.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e, idx) => ({
        id: `gg-${idx}`,
        source: e.source,
        target: e.target,
        label: e.relation,
        style: { stroke: '#38bdf8' },
        labelStyle: { fill: '#9fb0cc', fontSize: 10 },
      }));
    return { nodes, edges };
  }, [genome]);

  const handleReplay = async (expId: string) => {
    const res = await api.replayExperiment(expId);
    setReplayMsg(
      res.exact_reproduction
        ? `Experiment ${expId} reproduced identically (${res.replayed_outcome}).`
        : `Experiment ${expId} differed on replay (${res.replayed_outcome}).`
    );
  };

  const handleExportJson = async () => {
    const data = await api.exportArchive();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `project_null_archive_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCheckIntegrity = async () => {
    const res = await api.checkIntegrity();
    setIntegrityStatus(
      res.healthy
        ? `SQLite integrity OK (${res.sqlite_integrity.join(', ')}) · ${(res.db_size_bytes / 1024).toFixed(1)} KB`
        : `Integrity issue detected!`
    );
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
            World 5 · The Memory Vault, Discovery Genome & Temporal Observatory
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Searchable Provenance, Navigable Genealogy & Multi-Clock History
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'vault', label: 'Archive & Replay', icon: Archive },
            { id: 'genome', label: 'Discovery Genome', icon: Dna },
            { id: 'temporal', label: 'Temporal Observatory', icon: Clock },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as 'vault' | 'genome' | 'temporal')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  tab === t.id
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void handleCheckIntegrity()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-100"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify Integrity
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {integrityStatus && (
        <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          {integrityStatus}
        </div>
      )}
      {replayMsg && (
        <div className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
          {replayMsg}
        </div>
      )}

      {/* TAB 1: Archive & Replay */}
      {tab === 'vault' && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch();
            }}
            className="null-card p-3 flex flex-wrap items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748b]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search observations, universes, hypotheses, experiments, annotations…"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] pl-8 pr-3 py-1.5 text-xs text-[#eef4ff]"
              />
            </div>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
            >
              <option value="all">All Records</option>
              <option value="observations">Observations</option>
              <option value="transformations">Parallel Universes</option>
              <option value="hypotheses">Hypotheses</option>
              <option value="experiments">Experiments</option>
              <option value="discoveries">Discoveries</option>
              <option value="annotations">Annotations</option>
              <option value="datasets">Datasets</option>
            </select>
            <button
              type="submit"
              className="rounded-lg border border-cyan-400/45 bg-cyan-500/20 px-4 py-1.5 text-xs font-semibold text-cyan-100"
            >
              Search Vault
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {Object.entries(results).map(([section, items]) => (
              <ResearchCard
                key={section}
                title={section.toUpperCase()}
                subtitle={`${items.length} matching records`}
                badge={<Archive className="h-4 w-4 text-cyan-300/70" />}
              >
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {items.map((item) => (
                    <div
                      key={String(item.id)}
                      className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#eef4ff] truncate">
                          {String(item.title ?? item.universe_name ?? item.name ?? item.content ?? item.id)}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#64748b] truncate">
                          id={String(item.id)}
                          {item.checksum_sha256 ? ` · sha=${String(item.checksum_sha256).slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {typeof item.origin_class === 'string' && <OriginBadge origin={item.origin_class} />}
                        {typeof item.outcome === 'string' && <EpistemicBadge value={item.outcome} />}
                        {section === 'observations' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedObservationId(String(item.id));
                              navigate('structure_room');
                            }}
                            className="rounded border border-cyan-400/40 px-2 py-0.5 text-[10px] text-cyan-200"
                          >
                            Inspect
                          </button>
                        )}
                        {section === 'discoveries' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDiscoveryId(String(item.id));
                              setTab('genome');
                            }}
                            className="rounded border border-emerald-400/40 px-2 py-0.5 text-[10px] text-emerald-200"
                          >
                            Genome
                          </button>
                        )}
                        {section === 'experiments' && (
                          <button
                            type="button"
                            onClick={() => void handleReplay(String(item.id))}
                            className="inline-flex items-center gap-1 rounded border border-emerald-400/40 px-2 py-0.5 text-[10px] text-emerald-200"
                          >
                            <Play className="h-2.5 w-2.5" />
                            Replay
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && <div className="text-xs text-[#64748b]">No matching entries.</div>}
                </div>
              </ResearchCard>
            ))}
          </div>
        </>
      )}

      {/* TAB 2: Discovery Genome */}
      {tab === 'genome' && (
        <div className="space-y-4">
          <div className="null-card p-3 flex flex-wrap items-center gap-3">
            <span className="text-xs font-mono text-cyan-300">Select Discovery Genome:</span>
            <select
              value={selectedDiscoveryId}
              onChange={(e) => setSelectedDiscoveryId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
            >
              {discoveries.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.verification_status})
                </option>
              ))}
            </select>
          </div>

          {genome && (
            <>
              <GraphContainer
                title={`Discovery Genealogy: ${genome.discovery.title}`}
                subtitle="Observations → Transformations → Competing Hypotheses → Experiments → Discoveries → Branches"
                heightClass="h-[380px]"
              >
                <ReactFlow nodes={genomeFlow.nodes} edges={genomeFlow.edges} fitView>
                  <Background color="#1e293b" gap={20} />
                  <Controls />
                </ReactFlow>
              </GraphContainer>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ResearchCard title="Provenance & Failed Experiments" subtitle="Includes refuted & negative control runs">
                  <pre className="max-h-56 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-cyan-200">
                    {JSON.stringify(
                      { provenance: genome.provenance, failed_experiments: genome.failed_experiments },
                      null,
                      2
                    )}
                  </pre>
                </ResearchCard>
                <ResearchCard title="Reproduction Instructions" subtitle="Deterministic audit steps">
                  <pre className="max-h-56 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-emerald-200">
                    {JSON.stringify(genome.reproduction_instructions, null, 2)}
                  </pre>
                </ResearchCard>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: Temporal Observatory */}
      {tab === 'temporal' && temporal && (
        <div className="space-y-4">
          <div className="rounded-lg border border-indigo-400/35 bg-indigo-500/10 p-3 text-xs text-indigo-100">
            {temporal.clock_note}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2">
              <ResearchCard title="Multi-Clock Chronology" subtitle="Event Time vs Publication Time vs Local Retrieval Time">
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="text-[#64748b] border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-3">Kind</th>
                        <th className="py-2 pr-3">Title</th>
                        <th className="py-2 pr-3">Event Time</th>
                        <th className="py-2 pr-3">Publication</th>
                        <th className="py-2 pr-3">Retrieval</th>
                      </tr>
                    </thead>
                    <tbody>
                      {temporal.timeline.map((item) => (
                        <tr key={`${item.kind}-${item.id}`} className="border-b border-slate-800/50 text-[#c8d6ee]">
                          <td className="py-1.5 pr-3 text-cyan-300">{item.kind}</td>
                          <td className="py-1.5 pr-3 font-sans text-[#eef4ff]">{item.title}</td>
                          <td className="py-1.5 pr-3">{item.event_time.slice(0, 10)}</td>
                          <td className="py-1.5 pr-3">{item.publication_time ? item.publication_time.slice(0, 10) : '—'}</td>
                          <td className="py-1.5 pr-3">{item.retrieval_time.slice(0, 10)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ResearchCard>
            </div>
            <ResearchCard title="Period Comparison & Change-Points" subtitle="Active observation regime shifts">
              <pre className="max-h-80 overflow-auto rounded bg-[#050914] p-3 font-mono text-[11px] text-violet-200">
                {JSON.stringify(temporal.regime_analysis, null, 2)}
              </pre>
            </ResearchCard>
          </div>
        </div>
      )}
    </div>
  );
};
