import React from 'react';
import { Play } from 'lucide-react';

interface ExperimentControlsProps {
  methods: Array<{ id: string; label: string; description: string; default_params: Record<string, unknown> }>;
  selectedMethod: string;
  onMethodChange: (method: string) => void;
  seed: number;
  onSeedChange: (seed: number) => void;
  paramJson: string;
  onParamJsonChange: (val: string) => void;
  running: boolean;
  onRun: () => void;
}

export const ExperimentControls: React.FC<ExperimentControlsProps> = ({
  methods,
  selectedMethod,
  onMethodChange,
  seed,
  onSeedChange,
  paramJson,
  onParamJsonChange,
  running,
  onRun,
}) => {
  const activeMethod = methods.find((m) => m.id === selectedMethod);
  return (
    <div className="null-card p-4 space-y-3">
      <div>
        <label className="block text-[11px] font-mono uppercase tracking-wider text-cyan-300 mb-1">
          Analytical Method
        </label>
        <select
          value={selectedMethod}
          onChange={(e) => onMethodChange(e.target.value)}
          className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-2 text-xs text-[#eef4ff] focus:border-cyan-400 focus:outline-none"
        >
          {methods.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        {activeMethod && <p className="mt-1.5 text-xs text-[#9fb0cc]">{activeMethod.description}</p>}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9fb0cc] mb-1">
            Reproducibility Seed
          </label>
          <input
            type="number"
            value={seed}
            onChange={(e) => onSeedChange(Number(e.target.value) || 0)}
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs font-mono text-[#eef4ff] focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9fb0cc] mb-1">
            Parameters (JSON)
          </label>
          <input
            type="text"
            value={paramJson}
            onChange={(e) => onParamJsonChange(e.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-1.5 text-xs font-mono text-[#eef4ff] focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <button
        type="button"
        disabled={running}
        onClick={onRun}
        className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
      >
        <Play className="h-3.5 w-3.5" />
        {running ? 'Executing Reproducible Run…' : 'Execute Experiment'}
      </button>
    </div>
  );
};
