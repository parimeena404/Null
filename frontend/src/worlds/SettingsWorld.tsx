import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, FlaskConical, HardDrive, RotateCcw, Save } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { useOnboarding } from '../context/OnboardingContext';
import { ResearchCard } from '../components/common/ResearchCard';

export const SettingsWorld: React.FC = () => {
  const {
    hardware,
    tierSetting,
    setPerformanceTierOverride,
    reducedMotion,
    setReducedMotion,
    textScale,
    setTextScale,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    refreshAll,
  } = useInvestigation();
  const { startTour } = useOnboarding();
  const [backups, setBackups] = useState<Array<{ backup_file: string; size_bytes: number; modified_at: string }>>([]);
  const [qaResult, setQaResult] = useState<Awaited<ReturnType<typeof api.runQaBenchmark>> | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    const b = await api.listBackups();
    setBackups(b);
  }, []);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleBackup = async () => {
    const res = await api.createBackup('settings');
    setNotice(`Created SQLite backup: ${res.backup_file}`);
    await loadBackups();
  };

  const handleRestore = async (file: string) => {
    const res = await api.restoreBackup(file);
    setNotice(`Restored database from ${res.restored_from}`);
    await refreshAll();
    await loadBackups();
  };

  const handleRunQa = async () => {
    const res = await api.runQaBenchmark();
    setQaResult(res);
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          System · Hardware, Data Governance & Scientific QA
        </div>
        <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">Local Environment, Persistence & Quality Assurance</h1>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ResearchCard title="Detected Hardware Telemetry" subtitle="Inspected live at runtime" badge={<Cpu className="h-4 w-4 text-cyan-300" />}>
          {hardware ? (
            <div className="space-y-1.5 font-mono text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748b]">OS:</span>
                <span>{hardware.os}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Logical CPUs:</span>
                <span>{hardware.logical_cores}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Total / Available RAM:</span>
                <span>
                  {hardware.total_ram_gb ?? '?'} GB / {hardware.available_ram_gb ?? '?'} GB
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Free Storage:</span>
                <span>{hardware.disk_free_gb} GB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748b]">Recommended Tier:</span>
                <span className="text-cyan-300">{hardware.recommended_tier}</span>
              </div>
              <p className="pt-2 text-[11px] font-sans text-[#9fb0cc]">{hardware.recommendation_reason}</p>
            </div>
          ) : (
            <div className="text-xs text-[#64748b]">Loading hardware profile…</div>
          )}

          <div className="mt-4 pt-3 border-t border-slate-800 space-y-3">
            <div>
              <label className="block text-[11px] font-mono text-[#9fb0cc] mb-1.5">Render Quality Tier Override</label>
              <div className="flex flex-wrap gap-2">
                {(['auto', 'low_resource', 'balanced', 'high'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => void setPerformanceTierOverride(tier)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-mono ${
                      tierSetting === tier
                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                        : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
              <span className="text-xs text-[#c8d6ee]">Reduced Motion (Accessibility)</span>
              <button
                type="button"
                onClick={() => setReducedMotion(!reducedMotion)}
                className={`rounded border px-2.5 py-1 text-xs font-mono ${
                  reducedMotion ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-slate-700 text-[#9fb0cc]'
                }`}
              >
                {reducedMotion ? 'ENABLED' : 'OFF'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#c8d6ee]">Text Scaling</span>
              <div className="flex gap-1.5">
                {(['sm', 'md', 'lg'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTextScale(sz)}
                    className={`rounded border px-2 py-0.5 text-xs font-mono ${
                      textScale === sz ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-slate-700 text-[#9fb0cc]'
                    }`}
                  >
                    {sz.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-[#c8d6ee]">Ambient Soundscape (Default Off)</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={soundVolume}
                  onChange={(e) => setSoundVolume(Number(e.target.value))}
                  aria-label="Ambient sound volume"
                  className="w-24"
                />
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`rounded border px-2.5 py-1 text-xs font-mono ${
                    soundEnabled ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100' : 'border-slate-700 text-[#9fb0cc]'
                  }`}
                >
                  {soundEnabled ? 'ON' : 'MUTED'}
                </button>
              </div>
            </div>
          </div>
        </ResearchCard>

        <ResearchCard title="SQLite Backup, Restore & Onboarding" subtitle="Zero-cloud local safety" badge={<Database className="h-4 w-4 text-indigo-300" />}>
          <div className="flex flex-wrap gap-2 mb-3">
            <button
              type="button"
              onClick={() => void handleBackup()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100"
            >
              <Save className="h-3.5 w-3.5" />
              Create SQLite Backup
            </button>
            <button
              type="button"
              onClick={() => startTour(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/45 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay Onboarding Tour
            </button>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {backups.map((b) => (
              <div key={b.backup_file} className="flex items-center justify-between rounded border border-slate-800 bg-[#070d1d] px-2.5 py-2 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[#eef4ff] flex items-center gap-1.5">
                    <HardDrive className="h-3 w-3 text-cyan-300" />
                    {b.backup_file}
                  </div>
                  <div className="text-[10px] text-[#64748b]">{(b.size_bytes / 1024).toFixed(1)} KB</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRestore(b.backup_file)}
                  className="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-500/20"
                >
                  Restore
                </button>
              </div>
            ))}
            {backups.length === 0 && <div className="text-xs text-[#64748b]">No manual backups created yet.</div>}
          </div>
        </ResearchCard>
      </div>

      {/* Scientific Quality Assurance Benchmark */}
      <ResearchCard
        title="Scientific Engine Quality Assurance Suite"
        subtitle="Tests periodic, chaotic, random negative controls, correlations, graphs, invariants, and exact reproducibility"
        badge={
          <button
            type="button"
            onClick={() => void handleRunQa()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-100"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            Run QA Benchmark
          </button>
        }
      >
        {qaResult ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-4 font-mono text-xs">
              <span className="text-emerald-300">
                Accuracy: {(qaResult.accuracy * 100).toFixed(1)}% ({qaResult.passed_cases}/{qaResult.total_cases})
              </span>
              <span className="text-cyan-300">False Positive Rate: {(qaResult.false_positive_rate * 100).toFixed(1)}%</span>
              <span className="text-indigo-300">Runtime: {qaResult.computational_cost_ms} ms</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {qaResult.cases.map((c, idx) => (
                <div
                  key={idx}
                  className={`rounded border p-2 text-xs ${
                    c.passed ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-rose-500/40 bg-rose-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-[#eef4ff]">
                    <span className="truncate">{c.case}</span>
                    <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${c.passed ? 'text-emerald-300' : 'text-rose-300'}`} />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-[#9fb0cc]">
                    exp={c.expected} · obs={c.observed}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#9fb0cc]">{qaResult.epistemic_note}</p>
          </div>
        ) : (
          <div className="text-xs text-[#64748b]">Click "Run QA Benchmark" to verify detection accuracy and false-positive control live.</div>
        )}
      </ResearchCard>
    </div>
  );
};
