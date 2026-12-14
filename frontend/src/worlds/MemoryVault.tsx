import React, { useCallback, useEffect, useState } from 'react';
import { Archive, CheckCircle2, Download, Play, Search, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge, OriginBadge } from '../components/common/EpistemicBadge';
import { ResearchCard } from '../components/common/ResearchCard';

export const MemoryVault: React.FC = () => {
  const { setSelectedObservationId, navigate } = useInvestigation();
  const [query, setQuery] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [results, setResults] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [replayMsg, setReplayMsg] = useState<string | null>(null);
  const [integrityStatus, setIntegrityStatus] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    const res = await api.searchVault(query, entityType);
    setResults(res.results);
  }, [entityType, query]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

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
            World 5 · The Memory Vault
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Searchable Scientific Provenance, Archive & Deterministic Replay
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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
            Export JSON Archive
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

      {/* Search Bar */}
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

      {/* Results Sections */}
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
    </div>
  );
};
