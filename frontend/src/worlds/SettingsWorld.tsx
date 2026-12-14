import React, { useCallback, useEffect, useState } from 'react';
import { Cpu, Database, HardDrive, RotateCcw, Save } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { useOnboarding } from '../context/OnboardingContext';
import { ResearchCard } from '../components/common/ResearchCard';

export const SettingsWorld: React.FC = () => {
  const { hardware, tierSetting, setPerformanceTierOverride, refreshAll } = useInvestigation();
  const { startTour } = useOnboarding();
  const [backups, setBackups] = useState<Array<{ backup_file: string; size_bytes: number; modified_at: string }>>([]);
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

  return (
    <div className="space-y-5">
      <div className="null-card p-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          System · Hardware, Performance & Data Governance
        </div>
        <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">Local Environment & Persistence Controls</h1>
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

          <div className="mt-4 pt-3 border-t border-slate-800">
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
    </div>
  );
};
