import React, { useCallback, useEffect, useState } from 'react';
import { Award, PlusCircle } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ExperimentControls } from '../components/common/ExperimentControls';
import { ResearchCard } from '../components/common/ResearchCard';
import type { Experiment, Hypothesis, TransformationUniverse } from '../types/null';

export const ExperimentChamber: React.FC = () => {
  const { selectedInvestigationId, selectedObservationId, selectedObservation, refreshAll } = useInvestigation();
  const [methods, setMethods] = useState<Array<{ id: string; label: string; description: string; default_params: Record<string, unknown> }>>([]);
  const [hypotheses, setHypotheses] = useState<Hypothesis[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [universes, setUniverses] = useState<TransformationUniverse[]>([]);

  const [selectedMethod, setSelectedMethod] = useState('determinism_surrogate_test');
  const [selectedHypothesisId, setSelectedHypothesisId] = useState('');
  const [selectedTxId, setSelectedTxId] = useState('');
  const [expTitle, setExpTitle] = useState('Determinism vs Surrogate Validation');
  const [seed, setSeed] = useState(42);
  const [paramJson, setParamJson] = useState('{"n_surrogates": 50, "alpha": 0.05}');
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);

  // New Hypothesis form
  const [hypTitle, setHypTitle] = useState('');
  const [hypStatement, setHypStatement] = useState('');
  const [competingGroup, setCompetingGroup] = useState('regime_explanation');

  const loadChamber = useCallback(async () => {
    const [m, h, ex] = await Promise.all([
      api.listExperimentMethods(),
      api.listHypotheses(selectedInvestigationId ?? undefined),
      api.listExperiments(selectedInvestigationId ?? undefined),
    ]);
    setMethods(m);
    setHypotheses(h);
    setExperiments(ex);
    if (selectedObservationId) {
      const uRes = await api.getObservationUniverses(selectedObservationId);
      setUniverses(uRes.universes);
    }
  }, [selectedInvestigationId, selectedObservationId]);

  useEffect(() => {
    void loadChamber();
  }, [loadChamber]);

  const handleMethodChange = (mId: string) => {
    setSelectedMethod(mId);
    const found = methods.find((m) => m.id === mId);
    if (found) {
      setParamJson(JSON.stringify(found.default_params));
      setExpTitle(`${found.label}`);
    }
  };

  const handleRun = async () => {
    if (!selectedObservationId) return;
    setRunning(true);
    try {
      const parsed = JSON.parse(paramJson || '{}') as Record<string, unknown>;
      await api.runExperiment({
        investigation_id: selectedInvestigationId,
        hypothesis_id: selectedHypothesisId || null,
        observation_id: selectedObservationId,
        transformation_id: selectedTxId || null,
        title: expTitle.trim() || selectedMethod,
        method: selectedMethod,
        parameters: parsed,
        seed,
        notes,
      });
      await loadChamber();
      await refreshAll();
    } finally {
      setRunning(false);
    }
  };

  const handleCreateHypothesis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hypTitle.trim() || !hypStatement.trim()) return;
    const created = await api.createHypothesis({
      investigation_id: selectedInvestigationId,
      observation_id: selectedObservationId,
      title: hypTitle.trim(),
      statement: hypStatement.trim(),
      status: 'coexisting',
      competing_group: competingGroup,
    });
    setSelectedHypothesisId(created.id);
    setHypTitle('');
    setHypStatement('');
    await loadChamber();
    await refreshAll();
  };

  const handlePromoteDiscovery = async (exp: Experiment) => {
    await api.createDiscovery({
      investigation_id: exp.investigation_id,
      experiment_id: exp.id,
      observation_id: exp.observation_id,
      title: `Finding: ${exp.title}`,
      summary: `Outcome=${exp.outcome}. Key metrics: ${JSON.stringify(exp.metrics)}`,
      epistemic_stage: exp.outcome === 'validated' ? 'validated_result' : 'unresolved_question',
      verification_status: exp.outcome === 'validated' ? 'validated' : exp.outcome === 'refuted' ? 'refuted' : 'unresolved',
      importance_score: exp.outcome === 'validated' ? 0.85 : 0.6,
      tags: [exp.method, exp.outcome],
    });
    await refreshAll();
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          World 4 · The Experiment Chamber
        </div>
        <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
          Reproducible Hypothesis Testing · {selectedObservation?.title ?? 'No target selected'}
        </h1>
        <p className="text-xs text-[#9fb0cc]">
          Test competing explanations with deterministic seeds. Refuted and failed runs are preserved alongside validated results.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Hypothesis Builder */}
        <form onSubmit={handleCreateHypothesis} className="null-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <PlusCircle className="h-4 w-4" />
            Propose Coexisting Hypothesis
          </div>
          <input
            value={hypTitle}
            onChange={(e) => setHypTitle(e.target.value)}
            placeholder="Hypothesis title"
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
          />
          <textarea
            rows={3}
            value={hypStatement}
            onChange={(e) => setHypStatement(e.target.value)}
            placeholder="Falsifiable statement…"
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs text-[#eef4ff]"
          />
          <input
            value={competingGroup}
            onChange={(e) => setCompetingGroup(e.target.value)}
            placeholder="Competing group tag"
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs font-mono text-[#eef4ff]"
          />
          <button
            type="submit"
            className="w-full rounded-lg border border-amber-400/45 bg-amber-500/15 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
          >
            Add Competing Hypothesis
          </button>

          <div className="border-t border-slate-800 pt-3 space-y-2 max-h-56 overflow-y-auto">
            {hypotheses.map((h) => (
              <div
                key={h.id}
                onClick={() => setSelectedHypothesisId(h.id)}
                className={`cursor-pointer rounded-lg border p-2 text-xs ${
                  selectedHypothesisId === h.id
                    ? 'border-amber-400/60 bg-amber-500/10'
                    : 'border-slate-800 bg-[#070d1d]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#eef4ff] truncate">{h.title}</span>
                  <EpistemicBadge value={h.status} />
                </div>
              </div>
            ))}
          </div>
        </form>

        {/* Center + Right: Experiment Runner */}
        <div className="lg:col-span-2 space-y-4">
          <div className="null-card p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Experiment Title</label>
              <input
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Target Data / Universe</label>
              <select
                value={selectedTxId}
                onChange={(e) => setSelectedTxId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              >
                <option value="">Original Raw Observation</option>
                {universes.map((u) => (
                  <option key={u.id} value={u.id}>
                    Universe: {u.universe_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Conditions or caveats"
                className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
              />
            </div>
          </div>

          <ExperimentControls
            methods={methods}
            selectedMethod={selectedMethod}
            onMethodChange={handleMethodChange}
            seed={seed}
            onSeedChange={setSeed}
            paramJson={paramJson}
            onParamJsonChange={setParamJson}
            running={running}
            onRun={() => void handleRun()}
          />

          <ResearchCard title="Experiment History & Outcomes" subtitle="Every validated, refuted, and failed attempt">
            <div className="space-y-3">
              {experiments.map((ex) => (
                <div key={ex.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#eef4ff]">{ex.title}</span>
                    <div className="flex items-center gap-2">
                      <EpistemicBadge value={ex.outcome} />
                      <button
                        type="button"
                        onClick={() => void handlePromoteDiscovery(ex)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
                      >
                        <Award className="h-3 w-3" />
                        Log Discovery
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-cyan-300/90">
                    method={ex.method} · seed={ex.seed ?? 'none'}
                  </div>
                  <pre className="mt-2 rounded bg-[#050914] p-2 font-mono text-[11px] text-[#c8d6ee] overflow-x-auto">
                    {JSON.stringify(ex.metrics, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </ResearchCard>
        </div>
      </div>
    </div>
  );
};
