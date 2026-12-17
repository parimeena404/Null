import React, { useCallback, useEffect, useState } from 'react';
import { Award, Check, Compass, PlusCircle, Radar, X } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ExperimentControls } from '../components/common/ExperimentControls';
import { ResearchCard } from '../components/common/ResearchCard';
import type { CandidatePattern, Experiment, Hypothesis, ResearchMission, TransformationUniverse } from '../types/null';

export const ExperimentChamber: React.FC = () => {
  const { selectedInvestigationId, selectedObservationId, selectedObservation, refreshAll } = useInvestigation();
  const [tab, setTab] = useState<'runner' | 'candidates' | 'missions'>('runner');
  const [methods, setMethods] = useState<Array<{ id: string; label: string; description: string; default_params: Record<string, unknown> }>>([]);
  const [hypotheses, setHypotheses] = useState<Hypothesis[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [universes, setUniverses] = useState<TransformationUniverse[]>([]);
  const [candidates, setCandidates] = useState<CandidatePattern[]>([]);
  const [missions, setMissions] = useState<ResearchMission[]>([]);

  const [selectedMethod, setSelectedMethod] = useState('determinism_surrogate_test');
  const [selectedHypothesisId, setSelectedHypothesisId] = useState('');
  const [selectedTxId, setSelectedTxId] = useState('');
  const [expTitle, setExpTitle] = useState('Determinism vs Surrogate Validation');
  const [expectedOutcome, setExpectedOutcome] = useState('validated');
  const [nTrials, setNTrials] = useState(3);
  const [seed, setSeed] = useState(42);
  const [paramJson, setParamJson] = useState('{"n_surrogates": 50, "alpha": 0.05}');
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);

  const [hypTitle, setHypTitle] = useState('');
  const [hypStatement, setHypStatement] = useState('');
  const [competingGroup, setCompetingGroup] = useState('regime_explanation');

  const loadChamber = useCallback(async () => {
    const [m, h, ex, cands, mis] = await Promise.all([
      api.listExperimentMethods(),
      api.listHypotheses(selectedInvestigationId ?? undefined),
      api.listExperiments(selectedInvestigationId ?? undefined),
      api.listCandidates(selectedInvestigationId ?? undefined),
      api.listMissions(),
    ]);
    setMethods(m);
    setHypotheses(h);
    setExperiments(ex);
    setCandidates(cands);
    setMissions(mis);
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
        expected_outcome: expectedOutcome,
        n_trials: nTrials,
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

  const handleScanCandidates = async () => {
    await api.scanCandidates(selectedInvestigationId ?? undefined);
    await loadChamber();
  };

  const handleCandidateStage = async (id: string, stage: string) => {
    await api.updateCandidateStage(id, stage);
    await loadChamber();
  };

  const handleGenerateMissions = async () => {
    await api.generateMissions(selectedInvestigationId ?? undefined);
    await loadChamber();
  };

  const handleMissionAction = async (id: string, status: 'accepted' | 'rejected') => {
    await api.actOnMission(id, status);
    await loadChamber();
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
            World 4 · The Experiment Chamber
          </div>
          <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
            Hypothesis Testing, Candidate Detection & Missions · {selectedObservation?.title ?? 'No target selected'}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'runner', label: 'Experiment Runner' },
            { id: 'candidates', label: `Candidate Detector (${candidates.length})` },
            { id: 'missions', label: `Research Missions (${missions.filter((m) => m.status === 'proposed').length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'runner' | 'candidates' | 'missions')}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                tab === t.id
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'runner' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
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

          <div className="lg:col-span-2 space-y-4">
            <div className="null-card p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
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
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Expected Outcome</label>
                <select
                  value={expectedOutcome}
                  onChange={(e) => setExpectedOutcome(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs text-[#eef4ff]"
                >
                  <option value="validated">validated</option>
                  <option value="refuted">refuted (negative control)</option>
                  <option value="inconclusive">inconclusive</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1">Repeated Trials (1..25)</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={nTrials}
                  onChange={(e) => setNTrials(Math.max(1, Math.min(25, Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-2.5 py-1.5 text-xs font-mono text-[#eef4ff]"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Experiment notes, controls, or limitations…"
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

            <ResearchCard title="Experiment History, Effect Sizes & Confidence Intervals" subtitle="Validated, refuted, and failed runs preserved equally">
              <div className="space-y-3">
                {experiments.map((ex) => {
                  const rec = ex as unknown as {
                    expected_outcome?: string;
                    effect_size?: number | null;
                    n_trials?: number;
                    confidence_interval?: Record<string, unknown>;
                  };
                  return (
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
                        method={ex.method} · trials={rec.n_trials ?? 1} · seed={ex.seed ?? 'none'}
                        {rec.effect_size !== null && rec.effect_size !== undefined ? ` · effect=${rec.effect_size}` : ''}
                        {rec.expected_outcome ? ` · expected=${rec.expected_outcome}` : ''}
                      </div>
                      <pre className="mt-2 rounded bg-[#050914] p-2 font-mono text-[11px] text-[#c8d6ee] overflow-x-auto">
                        {JSON.stringify({ metrics: ex.metrics, ci: rec.confidence_interval }, null, 2)}
                      </pre>
                    </div>
                  );
                })}
              </div>
            </ResearchCard>
          </div>
        </div>
      )}

      {/* TAB 2: Candidate Pattern Detector */}
      {tab === 'candidates' && (
        <div className="space-y-4">
          <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#eef4ff]">Candidate Pattern Detector (Negative Controls + BH-FDR)</h2>
              <p className="text-xs text-[#9fb0cc]">
                Patterns enter as CANDIDATE and require explicit testing and replication before promotion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleScanCandidates()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/20 px-4 py-2 text-xs font-semibold text-violet-100"
            >
              <Radar className="h-4 w-4" />
              Scan Observations for Candidates
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {candidates.map((c) => (
              <ResearchCard key={c.id} title={c.title} subtitle={`Pattern: ${c.pattern_type}`} badge={<EpistemicBadge value={c.lifecycle_stage} />}>
                <p className="text-xs text-[#c8d6ee]">{c.description}</p>
                <pre className="mt-2 rounded bg-[#050914] p-2 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                  {JSON.stringify({ evidence: c.statistical_evidence, control: c.negative_control }, null, 2)}
                </pre>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {['INVESTIGATING', 'TESTED', 'REPLICATED', 'REJECTED', 'UNRESOLVED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => void handleCandidateStage(c.id, st)}
                      className={`rounded border px-2 py-0.5 text-[10px] font-mono ${
                        c.lifecycle_stage === st
                          ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                          : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </ResearchCard>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Research Mission Generator */}
      {tab === 'missions' && (
        <div className="space-y-4">
          <div className="null-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#eef4ff]">Research Mission Generator</h2>
              <p className="text-xs text-[#9fb0cc]">Optional evidence-backed investigations; you choose whether to accept or reject each mission.</p>
            </div>
            <button
              type="button"
              onClick={() => void handleGenerateMissions()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100"
            >
              <Compass className="h-4 w-4" />
              Generate Missions from Gaps
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {missions.map((m) => (
              <ResearchCard key={m.id} title={m.title} subtitle={`${m.mission_type} · Effort: ${m.expected_effort}`} badge={<EpistemicBadge value={m.status} />}>
                <div className="space-y-1.5 text-xs">
                  <div>
                    <span className="text-[#64748b]">Why:</span> {m.why_exists}
                  </div>
                  <div>
                    <span className="text-[#64748b]">Goal:</span> <span className="text-cyan-200">{m.investigation_goal}</span>
                  </div>
                  <div>
                    <span className="text-[#64748b]">Limitations:</span> <span className="text-amber-200/80">{m.limitations}</span>
                  </div>
                </div>
                {m.status === 'proposed' && (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleMissionAction(m.id, 'accepted')}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-xs text-emerald-100"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Accept Mission
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMissionAction(m.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded border border-rose-400/45 bg-rose-500/15 px-3 py-1 text-xs text-rose-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </ResearchCard>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
