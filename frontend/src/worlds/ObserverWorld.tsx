import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  Download,
  Lock,
  Pause,
  Play,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge } from '../components/common/EpistemicBadge';
import { ResearchCard } from '../components/common/ResearchCard';
import type { ObserverPermission, ObserverRuntimeState, ObserverSuggestion } from '../types/null';

const MODES: Array<{ id: 'PASSIVE' | 'ASSIST' | 'WATCH' | 'RESEARCH'; desc: string }> = [
  { id: 'PASSIVE', desc: 'Waits silently for mode switch or direct status.' },
  { id: 'ASSIST', desc: 'Responds to commands & runs approved local diagnostics.' },
  { id: 'WATCH', desc: 'Monitors selected investigations & approved public sources.' },
  { id: 'RESEARCH', desc: 'Proposes hypotheses, experiments & cross-domain links.' },
];

export const ObserverWorld: React.FC = () => {
  const { selectedObservationId, selectedInvestigationId, selectedObservation, refreshAll } = useInvestigation();
  const [runtimeState, setRuntimeState] = useState<ObserverRuntimeState | null>(null);
  const [permissions, setPermissions] = useState<ObserverPermission[]>([]);
  const [messages, setMessages] = useState<Array<{ role: string; content: string; timestamp: string }>>([]);
  const [suggestions, setSuggestions] = useState<ObserverSuggestion[]>([]);
  const [auditLog, setAuditLog] = useState<Array<{ id: string; command: string; permission_key: string; allowed: boolean; created_at: string }>>([]);
  const [preferences, setPreferences] = useState<Array<{ id: string; pref_key: string; pref_value: unknown; source_type: string; updated_at: string }>>([]);
  const [sciMemory, setSciMemory] = useState<Record<string, number>>({});
  const [modules, setModules] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    const st = await api.getObserverState();
    setRuntimeState(st.state);
    setPermissions(st.permissions);
    if (st.sessions[0]) {
      setMessages(st.sessions[0].messages);
    }
    setSuggestions(st.suggestions);
    setAuditLog(st.audit_log);
    setPreferences(st.preferences);
    setSciMemory(st.scientific_memory);
    setModules(st.modules);
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleModeChange = async (mode: 'PASSIVE' | 'ASSIST' | 'WATCH' | 'RESEARCH') => {
    setNotice(null);
    try {
      await api.setObserverMode(mode);
      await loadState();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Unable to switch mode');
    }
  };

  const handlePauseToggle = async () => {
    setNotice(null);
    if (runtimeState?.paused) {
      await api.resumeObserver();
    } else {
      await api.pauseObserver();
    }
    await loadState();
  };

  const handleTogglePerm = async (key: string, nextVal: boolean) => {
    await api.toggleObserverPermission(key, nextVal);
    await loadState();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setNotice(null);
    const res = await api.sendObserverCommand({
      command: input.trim(),
      observation_id: selectedObservationId,
      investigation_id: selectedInvestigationId,
    });
    setMessages(res.messages);
    setInput('');
    await loadState();
  };

  const handleInvokeModule = async (mod: string) => {
    setNotice(null);
    try {
      const res = await api.invokeObserverModule(mod, selectedObservationId, selectedInvestigationId);
      setNotice(`Module ${mod}: ${String(res.diagnostic.what_noticed)}`);
      await loadState();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Module invocation blocked');
    }
  };

  const handleSuggestionDecision = async (sug: ObserverSuggestion, decision: 'accepted' | 'rejected') => {
    setNotice(null);
    try {
      await api.decideObserverSuggestion(sug.id, decision, true);
      setNotice(decision === 'accepted' ? `Approved and executed suggestion ${sug.id}.` : `Rejected suggestion ${sug.id}; permanently blocked from execution.`);
      await loadState();
      await refreshAll();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Action blocked by permission check');
    }
  };

  const handleExportPreferences = async () => {
    const data = await api.exportObserverPreferences();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'observer_preference_memory.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeletePreference = async (key: string) => {
    await api.deleteObserverPreference(key);
    await loadState();
  };

  const coreColor = runtimeState?.paused
    ? 'border-amber-400/60 shadow-[0_0_24px_rgba(245,158,11,0.35)]'
    : runtimeState?.status === 'waiting_permission'
    ? 'border-violet-400/70 shadow-[0_0_24px_rgba(139,92,246,0.45)]'
    : 'border-cyan-400/70 shadow-[0_0_26px_rgba(34,211,238,0.4)]';

  return (
    <div className="space-y-5">
      {/* Luminous Intelligence Core + Operating Modes + Pause Control */}
      <div className="null-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className={`relative h-14 w-14 shrink-0 rounded-full border-2 bg-[#060d20] flex items-center justify-center ${coreColor}`}>
            <div className="absolute inset-1 rounded-full border border-indigo-400/40 animate-pulse" />
            <Bot className="h-6 w-6 text-cyan-300" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
                World 6 · The Observer (Bounded Research Companion)
              </span>
              <span className="rounded border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-mono text-cyan-100">
                MODE: {runtimeState?.mode ?? 'ASSIST'}
              </span>
              <span className="rounded border border-indigo-400/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-mono text-indigo-100">
                STATE: {runtimeState?.status ?? 'awaiting_command'}
              </span>
            </div>
            <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
              17-Rule Governed Intelligence · {selectedObservation?.title ?? 'No observation selected'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.desc}
              onClick={() => void handleModeChange(m.id)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono ${
                runtimeState?.mode === m.id
                  ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700 bg-[#070d1d] text-[#9fb0cc]'
              }`}
            >
              {m.id}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void handlePauseToggle()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              runtimeState?.paused
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                : 'border-amber-400/60 bg-amber-500/20 text-amber-100'
            }`}
          >
            {runtimeState?.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {runtimeState?.paused ? 'Resume Observer' : 'Pause Monitoring'}
          </button>
          {runtimeState?.mode === 'WATCH' && !runtimeState?.paused && (
            <button
              type="button"
              onClick={() => void api.runObserverWatch(selectedObservationId, selectedInvestigationId).then(loadState)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-3 py-1.5 text-xs text-indigo-100"
            >
              <Activity className="h-3.5 w-3.5" />
              Run Watch Cycle
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">
          {notice}
        </div>
      )}

      {/* 10 Independent Observer Intelligence Modules */}
      <ResearchCard title="10 Independent Intelligence Modules" subtitle="Click any module to run a scoped diagnostic with 7-part explanation">
        <div className="flex flex-wrap gap-2">
          {modules.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => void handleInvokeModule(mod)}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/35 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-mono text-indigo-100 hover:bg-indigo-500/20"
            >
              <Sparkles className="h-3 w-3 text-cyan-300" />
              {mod}
            </button>
          ))}
        </div>
      </ResearchCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left 2 cols: Command Console + 7-Part Suggestions */}
        <div className="lg:col-span-2 space-y-4">
          <div className="null-card p-4 flex flex-col h-[360px]">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-xs">
              <span className="font-semibold text-cyan-200">Scoped Natural-Language Command Console</span>
              <span className="font-mono text-[10px] text-[#64748b]">Mic: OFF · Shell: BLOCKED</span>
            </div>

            <div className="flex-1 overflow-y-auto py-3 space-y-2">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-lg p-2.5 text-xs ${
                    m.role === 'user'
                      ? 'ml-10 border border-indigo-400/35 bg-indigo-500/15 text-[#eef4ff]'
                      : 'mr-10 border border-slate-700/70 bg-[#070d1d] text-[#c8d6ee]'
                  }`}
                >
                  <div className="text-[10px] font-mono uppercase text-cyan-300 mb-0.5">{m.role}</div>
                  {m.content}
                </div>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-800 pt-2.5">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. 'compare these two universes', 'prepare an experiment', 'show newly indexed research related to my investigation'…"
                className="flex-1 rounded-lg border border-slate-700 bg-[#070d1d] px-3 py-2 text-xs text-[#eef4ff]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>
          </div>

          <ResearchCard title="Observer Suggestions (7-Part Explanation Standard)" subtitle="Requires explicit user approval; rejected suggestions never execute">
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {suggestions.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-800 bg-[#070d1d] p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-cyan-200">{s.module_name}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] text-[#64748b]">perm={s.permission_required}</span>
                      <EpistemicBadge value={s.decision === 'accepted' ? 'validated' : s.decision === 'rejected' ? 'refuted' : 'proposed'} />
                    </div>
                  </div>
                  <div><span className="text-[#64748b]">1. Noticed:</span> {s.what_noticed}</div>
                  <div><span className="text-[#64748b]">2. Method:</span> <span className="font-mono text-[11px]">{s.method_used}</span></div>
                  <div><span className="text-[#64748b]">3. Why it matters:</span> {s.why_matters}</div>
                  <div><span className="text-[#64748b]">4. Proposed:</span> <span className="text-cyan-100">{s.proposed_action}</span></div>
                  <div><span className="text-amber-300/90">5. What could be wrong:</span> {s.what_could_be_wrong}</div>
                  {s.decision === 'pending' && (
                    <div className="pt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSuggestionDecision(s, 'accepted')}
                        className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-3 py-1 text-xs text-emerald-100"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve & Execute
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSuggestionDecision(s, 'rejected')}
                        className="inline-flex items-center gap-1 rounded border border-rose-400/50 bg-rose-500/10 px-3 py-1 text-xs text-rose-200"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                  {s.executed && (
                    <pre className="rounded bg-[#050914] p-2 font-mono text-[10px] text-emerald-200 overflow-x-auto">
                      Executed: {JSON.stringify(s.execution_result)}
                    </pre>
                  )}
                </div>
              ))}
              {suggestions.length === 0 && (
                <div className="text-xs text-[#64748b]">Invoke any module above or ask Observer to prepare an experiment.</div>
              )}
            </div>
          </ResearchCard>
        </div>

        {/* Right Col: Permission Matrix, Separated Memories, Audit Log */}
        <div className="space-y-4">
          <ResearchCard title="Permission Matrix" subtitle="Observer cannot alter its own permissions" badge={<Shield className="h-4 w-4 text-cyan-300" />}>
            <div className="space-y-2">
              {permissions.map((p) => (
                <div key={p.permission_key} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#eef4ff]">{p.permission_key}</span>
                    <button
                      type="button"
                      onClick={() => void handleTogglePerm(p.permission_key, !p.enabled)}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-mono border ${
                        p.enabled
                          ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                          : 'border-rose-400/40 bg-rose-500/10 text-rose-200'
                      }`}
                    >
                      {p.enabled ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      {p.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <p className="mt-1 text-[10px] text-[#9fb0cc]">{p.description}</p>
                </div>
              ))}
            </div>
          </ResearchCard>

          <ResearchCard
            title="Separated Memory Systems"
            subtitle="Scientific Memory vs User Preference Memory"
            badge={
              <button
                type="button"
                onClick={() => void handleExportPreferences()}
                className="inline-flex items-center gap-1 rounded border border-cyan-400/40 px-2 py-0.5 text-[10px] text-cyan-200"
              >
                <Download className="h-3 w-3" />
                Export Prefs
              </button>
            }
          >
            <div className="text-[11px] font-mono text-emerald-300 mb-2">
              Scientific Memory (Protected): {sciMemory.observations_count ?? 0} obs · {sciMemory.experiments_count ?? 0} exp · {sciMemory.discoveries_count ?? 0} disc
            </div>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {preferences.map((pref) => (
                <div key={pref.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#070d1d] px-2 py-1 text-[11px]">
                  <div className="min-w-0 truncate">
                    <span className="font-mono text-cyan-200">{pref.pref_key}</span>:{' '}
                    <span className="text-[#9fb0cc]">{JSON.stringify(pref.pref_value)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeletePreference(pref.pref_key)}
                    title="Delete preference record"
                    className="text-rose-300 hover:text-rose-200 shrink-0"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </ResearchCard>

          <ResearchCard title="Observer Activity & Audit Log" subtitle="Every allowed & blocked action">
            <div className="space-y-1.5 max-h-36 overflow-y-auto font-mono text-[11px]">
              {auditLog.map((a) => (
                <div key={a.id} className="flex items-center justify-between border-b border-slate-800/60 py-1">
                  <span className="truncate text-[#c8d6ee]">{a.command}</span>
                  <span className={a.allowed ? 'text-emerald-300' : 'text-rose-300'}>
                    {a.allowed ? 'ALLOW' : 'DENY'}
                  </span>
                </div>
              ))}
            </div>
          </ResearchCard>
        </div>
      </div>
    </div>
  );
};
