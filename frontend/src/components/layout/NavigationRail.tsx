import React from 'react';
import {
  Activity,
  Archive,
  Bot,
  Compass,
  FlaskConical,
  GitBranch,
  Globe2,
  LayoutGrid,
  Settings,
} from 'lucide-react';
import { useInvestigation } from '../../context/InvestigationContext';
import type { DestinationId } from '../../types/null';

const NAV_ITEMS: Array<{
  id: DestinationId;
  label: string;
  worldTag: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'discovery_wall', label: 'Discovery Wall', worldTag: 'Landing', icon: LayoutGrid },
  { id: 'observatory', label: 'Observatory', worldTag: 'World 1', icon: Compass },
  { id: 'world_graph', label: 'World Graph', worldTag: 'World 7', icon: Globe2 },
  { id: 'structure_room', label: 'Structure Room', worldTag: 'World 2', icon: Activity },
  { id: 'parallel_universes', label: 'Parallel Universes', worldTag: 'World 3', icon: GitBranch },
  { id: 'experiment_chamber', label: 'Experiment Chamber', worldTag: 'World 4', icon: FlaskConical },
  { id: 'memory_vault', label: 'Memory Vault', worldTag: 'World 5', icon: Archive },
  { id: 'observer', label: 'Observer', worldTag: 'World 6', icon: Bot },
  { id: 'settings', label: 'Settings', worldTag: 'System', icon: Settings },
];

export const NavigationRail: React.FC = () => {
  const { destination, navigate, performanceTier } = useInvestigation();

  return (
    <nav className="w-60 shrink-0 border-r border-slate-800/80 bg-[#060b18]/95 flex flex-col justify-between p-3">
      <div>
        <div className="px-2 py-2.5 mb-3 border-b border-slate-800/80">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold tracking-[0.22em] text-[#eef4ff]">PROJECT NULL</span>
            <span className="rounded bg-cyan-500/15 border border-cyan-400/30 px-1.5 py-0.5 text-[10px] font-mono text-cyan-300">
              v0.1
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#64748b]">Local-First Scientific Observatory</p>
        </div>

        <button
          type="button"
          onClick={() => navigate('observatory')}
          className="mb-4 w-full flex items-center justify-center gap-2 rounded-lg border border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 to-indigo-500/20 px-3 py-2 text-xs font-semibold text-cyan-100 hover:from-cyan-500/30 hover:to-indigo-500/30 transition-all"
        >
          <Compass className="h-4 w-4 text-cyan-300" />
          Enter 3D Observatory
        </button>

        <div className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = destination === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-all ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-100 border border-cyan-400/35 font-medium'
                    : 'text-[#9fb0cc] hover:bg-slate-800/50 hover:text-[#eef4ff] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-cyan-300' : 'text-[#64748b]'}`} />
                  {item.label}
                </span>
                <span className="text-[10px] font-mono text-[#64748b]">{item.worldTag}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-slate-800 bg-[#080f20] p-2.5 text-[11px] text-[#9fb0cc]">
        <div className="flex items-center justify-between">
          <span className="text-[#64748b]">Mode</span>
          <span className="font-mono text-emerald-300">Offline-Ready</span>
        </div>
        <div className="mt-1 flex items-center justify-between">
          <span className="text-[#64748b]">Render Tier</span>
          <span className="font-mono text-cyan-300">{performanceTier}</span>
        </div>
      </div>
    </nav>
  );
};
