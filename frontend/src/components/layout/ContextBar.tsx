import React from 'react';
import { HelpCircle, RefreshCw } from 'lucide-react';
import { useInvestigation } from '../../context/InvestigationContext';
import { useOnboarding } from '../../context/OnboardingContext';
import { StatusIndicator } from '../common/ResearchCard';

export const ContextBar: React.FC = () => {
  const {
    investigations,
    observations,
    selectedInvestigationId,
    setSelectedInvestigationId,
    selectedObservationId,
    setSelectedObservationId,
    hardware,
    refreshAll,
  } = useInvestigation();
  const { startTour } = useOnboarding();

  return (
    <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#070c1b]/95 px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748b]">Investigation</span>
          <select
            value={selectedInvestigationId ?? ''}
            onChange={(e) => setSelectedInvestigationId(e.target.value || null)}
            className="max-w-[210px] truncate rounded-md border border-slate-700/80 bg-[#0b1326] px-2 py-1 text-xs text-[#eef4ff] focus:border-cyan-400 focus:outline-none"
          >
            <option value="">All Investigations</option>
            {investigations.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#64748b]">Target</span>
          <select
            value={selectedObservationId ?? ''}
            onChange={(e) => setSelectedObservationId(e.target.value || null)}
            className="max-w-[230px] truncate rounded-md border border-slate-700/80 bg-[#0b1326] px-2 py-1 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
          >
            {observations.map((obs) => (
              <option key={obs.id} value={obs.id}>
                {obs.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {hardware && (
          <StatusIndicator
            label="Local Engine"
            state={hardware.available_ram_gb !== null && hardware.available_ram_gb < 1.2 ? 'warn' : 'ok'}
            detail={`${hardware.logical_cores}c · ${hardware.available_ram_gb ?? '?'}GB free`}
          />
        )}
        <button
          type="button"
          onClick={() => void refreshAll()}
          title="Sync local workspace"
          className="rounded-md border border-slate-700/70 bg-[#0b1326] p-1.5 text-[#9fb0cc] hover:text-cyan-200 hover:border-cyan-400/40"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => startTour(false)}
          className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-xs text-indigo-200 hover:bg-indigo-500/25"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Tour
        </button>
      </div>
    </header>
  );
};
