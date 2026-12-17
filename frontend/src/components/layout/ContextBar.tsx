import React from 'react';
import { Compass, HelpCircle, LayoutGrid, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { useInvestigation } from '../../context/InvestigationContext';
import { useOnboarding } from '../../context/OnboardingContext';
import { StatusIndicator } from '../common/ResearchCard';

export const ContextBar: React.FC = () => {
  const {
    destination,
    navigate,
    investigations,
    observations,
    selectedInvestigationId,
    setSelectedInvestigationId,
    selectedObservationId,
    setSelectedObservationId,
    hardware,
    soundEnabled,
    setSoundEnabled,
    refreshAll,
  } = useInvestigation();
  const { startTour } = useOnboarding();

  return (
    <header className="h-14 shrink-0 border-b border-slate-800/80 bg-[#050b18]/95 px-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {/* Mode A / Mode B Switcher */}
        <div className="inline-flex rounded-lg border border-slate-700/80 bg-[#081222] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => navigate('discovery_wall')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              destination === 'discovery_wall' ? 'bg-[#102746] text-[#a8e6ff] font-semibold' : 'text-[#9fb4d0]'
            }`}
          >
            <LayoutGrid className="h-3 w-3" />
            Wall
          </button>
          <button
            type="button"
            onClick={() => navigate('observatory')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition ${
              destination === 'observatory' ? 'bg-[#102746] text-[#39c6ff] font-semibold' : 'text-[#9fb4d0]'
            }`}
          >
            <Compass className="h-3 w-3" />
            3D Space
          </button>
        </div>

        <div className="hidden md:flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6c7c96]">Investigation</span>
          <select
            aria-label="Active investigation"
            value={selectedInvestigationId ?? ''}
            onChange={(e) => setSelectedInvestigationId(e.target.value || null)}
            className="max-w-[180px] truncate rounded-md border border-slate-700/80 bg-[#081222] px-2 py-1 text-xs text-[#e8f4ff] focus:border-[#39c6ff] focus:outline-none"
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
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6c7c96]">Target</span>
          <select
            aria-label="Active observation target"
            value={selectedObservationId ?? ''}
            onChange={(e) => setSelectedObservationId(e.target.value || null)}
            className="max-w-[210px] truncate rounded-md border border-slate-700/80 bg-[#081222] px-2 py-1 text-xs text-[#a8e6ff] focus:border-[#39c6ff] focus:outline-none"
          >
            {observations.map((obs) => (
              <option key={obs.id} value={obs.id}>
                {obs.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {hardware && (
          <StatusIndicator
            label="Local"
            state={hardware.available_ram_gb !== null && hardware.available_ram_gb < 1.2 ? 'warn' : 'ok'}
            detail={`${hardware.logical_cores}c · ${hardware.available_ram_gb ?? '?'}GB`}
          />
        )}
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          title={soundEnabled ? 'Mute ambient atmosphere' : 'Enable subtle ambient soundscape (off by default)'}
          aria-label="Toggle ambient audio"
          className={`rounded-md border p-1.5 transition ${
            soundEnabled
              ? 'border-[#39c6ff]/60 bg-[#102746] text-[#39c6ff]'
              : 'border-slate-700/70 bg-[#081222] text-[#9fb4d0] hover:text-[#a8e6ff]'
          }`}
        >
          {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => void refreshAll()}
          title="Sync local workspace"
          aria-label="Sync local workspace"
          className="rounded-md border border-slate-700/70 bg-[#081222] p-1.5 text-[#9fb4d0] hover:text-[#a8e6ff]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => startTour(false)}
          className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/40 bg-[#393b85]/25 px-2.5 py-1 text-xs text-[#a8e6ff] hover:bg-[#393b85]/45"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          Tour
        </button>
      </div>
    </header>
  );
};
