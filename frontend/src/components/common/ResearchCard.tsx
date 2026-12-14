import React from 'react';

export const ResearchCard: React.FC<{
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  footer?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, subtitle, badge, active, onClick, footer, children }) => (
  <div
    onClick={onClick}
    className={`null-card p-4 transition-all ${active ? 'null-card-active' : 'hover:border-cyan-400/30'} ${
      onClick ? 'cursor-pointer' : ''
    }`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="truncate text-sm font-semibold text-[#eef4ff]">{title}</h3>
        {subtitle && <p className="mt-0.5 truncate text-xs text-[#9fb0cc]">{subtitle}</p>}
      </div>
      {badge}
    </div>
    {children && <div className="mt-3 text-xs text-[#c8d6ee]">{children}</div>}
    {footer && <div className="mt-3 border-t border-slate-700/40 pt-2.5 flex items-center justify-between gap-2">{footer}</div>}
  </div>
);

export const SourcePanel: React.FC<{
  source: string;
  origin: string;
  checksum: string;
  units?: string | null;
}> = ({ source, origin, checksum, units }) => (
  <div className="rounded-lg border border-slate-700/50 bg-[#070d1d]/80 p-3 text-xs">
    <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-300/80">Provenance & Source</div>
    <div className="mt-1.5 grid grid-cols-2 gap-2 text-[#c8d6ee]">
      <div>
        <span className="text-[#64748b]">Source:</span> <span className="text-[#eef4ff]">{source}</span>
      </div>
      <div>
        <span className="text-[#64748b]">Origin:</span> <span className="font-mono text-cyan-200">{origin}</span>
      </div>
      <div>
        <span className="text-[#64748b]">Units:</span> <span>{units || 'unassigned'}</span>
      </div>
      <div className="truncate">
        <span className="text-[#64748b]">SHA-256:</span> <span className="font-mono text-[11px]">{checksum.slice(0, 14)}…</span>
      </div>
    </div>
  </div>
);

export const StatusIndicator: React.FC<{
  label: string;
  state: 'ok' | 'warn' | 'idle';
  detail?: string;
}> = ({ label, state, detail }) => {
  const dot =
    state === 'ok'
      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.8)]'
      : state === 'warn'
      ? 'bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]'
      : 'bg-cyan-400';
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-slate-700/60 bg-[#0b1326] px-2.5 py-1 text-xs">
      <span className={`h-2 w-2 rounded-full ${dot}`} />
      <span className="text-[#eef4ff] font-medium">{label}</span>
      {detail && <span className="text-[#9fb0cc] font-mono text-[11px]">{detail}</span>}
    </div>
  );
};

export const GraphContainer: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  heightClass?: string;
}> = ({ title, subtitle, actions, children, heightClass = 'h-[420px]' }) => (
  <div className="null-card overflow-hidden flex flex-col">
    <div className="flex items-center justify-between border-b border-slate-700/50 bg-[#0a1122] px-4 py-2.5">
      <div>
        <h3 className="text-sm font-semibold text-[#eef4ff]">{title}</h3>
        {subtitle && <p className="text-xs text-[#9fb0cc]">{subtitle}</p>}
      </div>
      {actions}
    </div>
    <div className={`relative w-full ${heightClass}`}>{children}</div>
  </div>
);

export const ContextualPanel: React.FC<{
  title: string;
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
}> = ({ title, children, rightSlot }) => (
  <aside className="null-card p-4">
    <div className="mb-3 flex items-center justify-between">
      <h4 className="text-xs font-mono uppercase tracking-wider text-cyan-300">{title}</h4>
      {rightSlot}
    </div>
    {children}
  </aside>
);
