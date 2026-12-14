import React from 'react';
import { EpistemicBadge, OriginBadge } from './EpistemicBadge';
import type { Observation } from '../../types/null';

export const DiscoveryObject: React.FC<{
  observation: Observation;
  selected?: boolean;
  onSelect: () => void;
  onInspectStructure?: () => void;
  onBranchUniverse?: () => void;
}> = ({ observation, selected, onSelect, onInspectStructure, onBranchUniverse }) => (
  <div
    onClick={onSelect}
    className={`null-card p-4 cursor-pointer transition-all ${
      selected ? 'null-card-active' : 'hover:border-cyan-400/35'
    }`}
  >
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <OriginBadge origin={observation.origin_class} />
          <span className="text-[11px] font-mono text-indigo-300">{observation.data_type}</span>
        </div>
        <h3 className="mt-1.5 text-sm font-semibold text-[#eef4ff] leading-snug">{observation.title}</h3>
      </div>
      <EpistemicBadge value={observation.epistemic_stage} />
    </div>

    <div className="mt-2.5 text-xs text-[#9fb0cc] space-y-1">
      <div className="truncate">
        <span className="text-[#64748b]">Source:</span> {observation.source}
      </div>
      <div className="flex items-center justify-between">
        <span>
          <span className="text-[#64748b]">Classification:</span>{' '}
          <span className="text-[#bae6fd]">{observation.classification_status}</span>
        </span>
        {observation.units && <span className="font-mono text-[11px] text-[#64748b]">{observation.units}</span>}
      </div>
    </div>

    {(onInspectStructure || onBranchUniverse) && (
      <div className="mt-3 pt-2.5 border-t border-slate-700/40 flex items-center gap-2">
        {onInspectStructure && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
              onInspectStructure();
            }}
            className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
          >
            Structure Room
          </button>
        )}
        {onBranchUniverse && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
              onBranchUniverse();
            }}
            className="rounded-md border border-violet-400/35 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/20"
          >
            Parallel Universe
          </button>
        )}
      </div>
    )}
  </div>
);
