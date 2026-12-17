import React, { useEffect, useState } from 'react';
import { Compass, Plus, Sparkles, Upload } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { DiscoveryObject } from '../components/common/DiscoveryObject';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ContextualPanel, ResearchCard, SourcePanel } from '../components/common/ResearchCard';

export const DiscoveryWall: React.FC = () => {
  const {
    observations,
    hypotheses,
    experiments,
    discoveries,
    collections,
    selectedInvestigationId,
    selectedObservationId,
    setSelectedObservationId,
    selectedObservation,
    navigate,
    refreshAll,
  } = useInvestigation();

  const [stageFilter, setStageFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<string>('all');
  const [showImportModal, setShowImportModal] = useState(false);
  const [syntheticCatalog, setSyntheticCatalog] = useState<Array<{ id: string; doc: string }>>([]);

  // Manual observation import form state
  const [title, setTitle] = useState('');
  const [rawInput, setRawInput] = useState('1.2, 2.5, 1.9, 3.8, 3.1, 4.9, 4.2, 6.1');
  const [units, setUnits] = useState('');
  const [originClass, setOriginClass] = useState<'unknown' | 'real_world' | 'synthetic'>('unknown');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void api.listSyntheticCatalog().then(setSyntheticCatalog).catch(() => {});
  }, []);

  const filteredObservations = observations.filter((o) => {
    if (selectedInvestigationId && o.investigation_id && o.investigation_id !== selectedInvestigationId) {
      return false;
    }
    if (stageFilter !== 'all' && o.epistemic_stage !== stageFilter) return false;
    if (originFilter !== 'all' && o.origin_class !== originFilter) return false;
    return true;
  });

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      let created;
      if (uploadFile) {
        const fd = new FormData();
        fd.append('file', uploadFile);
        fd.append('title', title.trim());
        if (selectedInvestigationId) fd.append('investigation_id', selectedInvestigationId);
        fd.append('origin_class', originClass);
        if (units.trim()) fd.append('units', units.trim());
        created = await api.uploadObservation(fd);
      } else {
        let parsedPayload: unknown = rawInput;
        try {
          parsedPayload = JSON.parse(rawInput);
        } catch {
          parsedPayload = rawInput;
        }
        created = await api.createObservation({
          investigation_id: selectedInvestigationId,
          title: title.trim(),
          data_type: 'unknown',
          origin_class: originClass,
          units: units.trim() || null,
          raw_payload: parsedPayload,
        });
      }
      setSelectedObservationId(created.id);
      setTitle('');
      setUploadFile(null);
      setShowImportModal(false);
      await refreshAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateSynthetic = async (genId: string) => {
    setSubmitting(true);
    try {
      const res = await api.generateSynthetic(genId, selectedInvestigationId);
      setSelectedObservationId(res.observation_id);
      setShowImportModal(false);
      await refreshAll();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Discovery Header */}
      <section className="null-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-300">
            Discovery Wall · Unforced Epistemic Space
          </div>
          <h1 className="mt-1 text-xl font-bold text-[#eef4ff]">
            Observe First. Represent Mathematically. Test Without Bias.
          </h1>
          <p className="mt-1 text-xs text-[#9fb0cc] max-w-2xl">
            Every raw observation is preserved independently of interpretations, competing hypotheses coexist,
            and synthetic benchmarks are strictly separated from empirical real-world measurements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
          >
            <Plus className="h-4 w-4" />
            Import Observation
          </button>
          <button
            type="button"
            onClick={() => navigate('observatory')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-100 hover:bg-indigo-500/30"
          >
            <Compass className="h-4 w-4 text-cyan-300" />
            Open 3D Observatory
          </button>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['all', 'raw_observation', 'candidate_pattern', 'validated_result', 'unresolved_question'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`rounded-full px-3 py-1 text-xs border transition-all ${
                stageFilter === st
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700/70 bg-[#0a1224] text-[#9fb0cc] hover:text-[#eef4ff]'
              }`}
            >
              {st === 'all' ? 'All Stages' : st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#64748b]">Origin:</span>
          {['all', 'real_world', 'synthetic', 'unknown'].map((orig) => (
            <button
              key={orig}
              type="button"
              onClick={() => setOriginFilter(orig)}
              className={`rounded px-2 py-1 font-mono text-[11px] border ${
                originFilter === orig
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100'
                  : 'border-slate-800 bg-[#080e1d] text-[#9fb0cc]'
              }`}
            >
              {orig}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid: Observations + Contextual Right Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredObservations.map((obs) => (
              <DiscoveryObject
                key={obs.id}
                observation={obs}
                selected={obs.id === selectedObservationId}
                onSelect={() => setSelectedObservationId(obs.id)}
                onInspectStructure={() => navigate('structure_room')}
                onBranchUniverse={() => navigate('parallel_universes')}
              />
            ))}
          </div>

          {/* Coexisting Hypotheses & Discoveries */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ResearchCard title="Coexisting Hypotheses" subtitle="Multiple explanations preserved simultaneously">
              <div className="space-y-2.5">
                {hypotheses.slice(0, 4).map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#eef4ff] truncate">{h.title}</span>
                      <EpistemicBadge value={h.status} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#9fb0cc] line-clamp-2">{h.statement}</p>
                  </div>
                ))}
              </div>
            </ResearchCard>

            <ResearchCard title="Discoveries & Open Questions" subtitle="Tracked verification states & Discovery Genomes">
              <div className="space-y-2.5">
                {discoveries.slice(0, 4).map((d) => (
                  <div key={d.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#eef4ff] truncate">{d.title}</span>
                      <EpistemicBadge value={d.verification_status} />
                    </div>
                    <p className="mt-1 text-[11px] text-[#9fb0cc] line-clamp-2">{d.summary}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[#64748b]">id={d.id}</span>
                      <button
                        type="button"
                        onClick={() => navigate('memory_vault')}
                        className="rounded border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-200 hover:bg-emerald-500/20"
                      >
                        Inspect Genome →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </ResearchCard>
          </div>
        </div>

        {/* Right Contextual Sidebar */}
        <div className="space-y-4">
          {selectedObservation && (
            <ContextualPanel title="Active Target Context">
              <h3 className="text-sm font-semibold text-[#eef4ff]">{selectedObservation.title}</h3>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <EpistemicBadge value={selectedObservation.epistemic_stage} />
                <span className="rounded border border-slate-700 px-2 py-0.5 text-[11px] font-mono text-cyan-200">
                  {selectedObservation.data_type}
                </span>
              </div>
              <div className="mt-3">
                <SourcePanel
                  source={selectedObservation.source}
                  origin={selectedObservation.origin_class}
                  checksum={selectedObservation.checksum_sha256}
                  units={selectedObservation.units}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('structure_room')}
                  className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25"
                >
                  Inspect Structure
                </button>
                <button
                  type="button"
                  onClick={() => navigate('experiment_chamber')}
                  className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 py-1.5 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25"
                >
                  Run Experiment
                </button>
              </div>
            </ContextualPanel>
          )}

          <ContextualPanel title="Personal Research Collections">
            <div className="space-y-2">
              {collections.map((col) => (
                <div key={col.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                  <div className="font-semibold text-[#eef4ff]">{col.title}</div>
                  <div className="mt-0.5 text-[11px] text-[#9fb0cc]">{col.description}</div>
                  <div className="mt-1 font-mono text-[10px] text-cyan-300">{col.items.length} linked objects</div>
                </div>
              ))}
            </div>
          </ContextualPanel>

          <ContextualPanel title="Recent Experiment Log">
            <div className="space-y-2">
              {experiments.slice(0, 4).map((ex) => (
                <div key={ex.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[#eef4ff]">{ex.title}</span>
                    <EpistemicBadge value={ex.outcome} />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#64748b]">{ex.method}</div>
                </div>
              ))}
              {experiments.length === 0 && (
                <p className="text-xs text-[#64748b]">No experiments executed yet. Visit Experiment Chamber to run your first test.</p>
              )}
            </div>
          </ContextualPanel>
        </div>
      </div>

      {/* Import Observation Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="null-card w-full max-w-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-[#eef4ff]">Import Observation or Generate Synthetic Benchmark</h2>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-xs text-[#9fb0cc] hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Observation Title</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Unclassified Acoustic Burst"
                    className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-2 text-xs text-[#eef4ff]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Origin Class</label>
                    <select
                      value={originClass}
                      onChange={(e) => setOriginClass(e.target.value as 'unknown' | 'real_world' | 'synthetic')}
                      className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2 py-2 text-xs text-[#eef4ff]"
                    >
                      <option value="unknown">unknown</option>
                      <option value="real_world">real_world</option>
                      <option value="synthetic">synthetic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Units (optional)</label>
                    <input
                      value={units}
                      onChange={(e) => setUnits(e.target.value)}
                      placeholder="Hz, mV, etc."
                      className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2 py-2 text-xs text-[#eef4ff]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">
                  Upload CSV / JSON File (optional — overrides raw input below)
                </label>
                <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-700 bg-[#070d1d] px-3 py-2 text-xs text-[#9fb0cc] hover:border-cyan-400/50">
                  <Upload className="h-4 w-4 text-cyan-300" />
                  <span>{uploadFile ? uploadFile.name : 'Choose .csv, .json, or .txt file'}</span>
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    className="hidden"
                    onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              {!uploadFile && (
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">
                    Raw Sequence or JSON Payload (category never forced)
                  </label>
                  <textarea
                    rows={3}
                    value={rawInput}
                    onChange={(e) => setRawInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-2 text-xs font-mono text-[#eef4ff]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30"
              >
                {submitting ? 'Ingesting…' : 'Preserve Raw Observation'}
              </button>
            </form>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fuchsia-300 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Or Generate Deterministic Synthetic Mathematical System
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {syntheticCatalog.map((gen) => (
                  <button
                    key={gen.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGenerateSynthetic(gen.id)}
                    className="text-left rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 hover:border-fuchsia-400/40"
                  >
                    <div className="text-xs font-mono text-fuchsia-200">{gen.id}</div>
                    <div className="mt-0.5 text-[11px] text-[#9fb0cc] line-clamp-2">{gen.doc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
