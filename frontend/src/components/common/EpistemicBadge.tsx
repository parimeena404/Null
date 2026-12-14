import React from 'react';

const STAGE_STYLES: Record<string, { label: string; cls: string }> = {
  raw_observation: { label: 'Raw Observation', cls: 'bg-sky-500/15 text-sky-300 border-sky-400/30' },
  mathematical_representation: { label: 'Math Representation', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30' },
  extracted_feature: { label: 'Extracted Feature', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30' },
  candidate_pattern: { label: 'Candidate Pattern', cls: 'bg-violet-500/15 text-violet-300 border-violet-400/30' },
  hypothesis: { label: 'Hypothesis', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' },
  experiment: { label: 'Experiment', cls: 'bg-blue-500/15 text-blue-300 border-blue-400/30' },
  validated_result: { label: 'Validated Result', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
  unresolved_question: { label: 'Unresolved Question', cls: 'bg-rose-500/15 text-rose-300 border-rose-400/30' },
  supported: { label: 'Supported', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
  validated: { label: 'Validated', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30' },
  refuted: { label: 'Refuted', cls: 'bg-rose-500/15 text-rose-300 border-rose-400/30' },
  failed: { label: 'Failed', cls: 'bg-rose-500/15 text-rose-300 border-rose-400/30' },
  inconclusive: { label: 'Inconclusive', cls: 'bg-slate-500/20 text-slate-300 border-slate-400/30' },
  coexisting: { label: 'Coexisting', cls: 'bg-violet-500/15 text-violet-300 border-violet-400/30' },
  proposed: { label: 'Proposed', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/30' },
  testing: { label: 'Testing', cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30' },
  unresolved: { label: 'Unresolved', cls: 'bg-rose-500/15 text-rose-300 border-rose-400/30' },
};

export const EpistemicBadge: React.FC<{ value: string; className?: string }> = ({ value, className = '' }) => {
  const cfg = STAGE_STYLES[value] ?? {
    label: value.replace(/_/g, ' '),
    cls: 'bg-slate-700/30 text-slate-300 border-slate-500/30',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide ${cfg.cls} ${className}`}
    >
      {cfg.label}
    </span>
  );
};

export const OriginBadge: React.FC<{ origin: string }> = ({ origin }) => {
  const styles: Record<string, string> = {
    real_world: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
    synthetic: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/30',
    hybrid: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
    unknown: 'bg-slate-600/25 text-slate-300 border-slate-500/30',
  };
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider ${
        styles[origin] ?? styles.unknown
      }`}
    >
      {origin.replace('_', ' ')}
    </span>
  );
};
