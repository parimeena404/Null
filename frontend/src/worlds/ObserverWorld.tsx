import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Lock, Send, Shield, Unlock } from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { ResearchCard } from '../components/common/ResearchCard';
import type { ObserverPermission } from '../types/null';

export const ObserverWorld: React.FC = () => {
  const { selectedObservationId, selectedInvestigationId, selectedObservation, navigate } = useInvestigation();
  const [permissions, setPermissions] = useState<ObserverPermission[]>([]);
  const [messages, setMessages] = useState<Array<{ role: string; content: string; timestamp: string }>>([]);
  const [recommendations, setRecommendations] = useState<Array<Record<string, string>>>([]);
  const [auditLog, setAuditLog] = useState<Array<{ id: string; command: string; permission_key: string; allowed: boolean; created_at: string }>>([]);
  const [input, setInput] = useState('');

  const loadState = useCallback(async () => {
    const st = await api.getObserverState();
    setPermissions(st.permissions);
    if (st.sessions[0]) {
      setMessages(st.sessions[0].messages);
      setRecommendations(st.sessions[0].recommendations);
    }
    setAuditLog(st.audit_log);
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleToggle = async (key: string, nextVal: boolean) => {
    await api.toggleObserverPermission(key, nextVal);
    await loadState();
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const res = await api.sendObserverCommand({
      command: input.trim(),
      observation_id: selectedObservationId,
      investigation_id: selectedInvestigationId,
    });
    setMessages(res.messages);
    setRecommendations(res.recommendations);
    setInput('');
    await loadState();
  };

  return (
    <div className="space-y-5">
      <div className="null-card p-4">
        <div className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          World 6 · The Observer (User-Governed Companion)
        </div>
        <h1 className="mt-1 text-lg font-bold text-[#eef4ff]">
          Permission-Gated Scientific Command Console
        </h1>
        <p className="text-xs text-[#9fb0cc]">
          Every Observer capability is governed by explicit user permissions and logged in the local audit trail.
          Full autonomous reasoning & modular LLM providers activate in Prompt 3.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Command Console */}
        <div className="lg:col-span-2 null-card p-4 flex flex-col h-[460px]">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 text-xs">
            <span className="flex items-center gap-2 font-semibold text-cyan-200">
              <Bot className="h-4 w-4" />
              Active Target: {selectedObservation?.title ?? 'None'}
            </span>
            <span className="font-mono text-[10px] text-[#64748b]">Provider: local_rule_engine</span>
          </div>

          <div className="flex-1 overflow-y-auto py-3 space-y-2.5">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-lg p-3 text-xs ${
                  m.role === 'user'
                    ? 'ml-10 border border-indigo-400/35 bg-indigo-500/15 text-[#eef4ff]'
                    : 'mr-10 border border-slate-700/70 bg-[#070d1d] text-[#c8d6ee]'
                }`}
              >
                <div className="text-[10px] font-mono uppercase text-cyan-300 mb-1">{m.role}</div>
                {m.content}
              </div>
            ))}
          </div>

          {recommendations.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {recommendations.map((rec, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() =>
                    navigate(rec.kind === 'transformation' ? 'parallel_universes' : 'experiment_chamber')
                  }
                  className="rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/20"
                >
                  {rec.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSend} className="flex gap-2 border-t border-slate-800 pt-3">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Try: 'suggest experiments', 'propose universes', or 'web: search papers'…"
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

        {/* Permissions & Audit Log */}
        <div className="space-y-4">
          <ResearchCard title="Permission Matrix" subtitle="Strict user governance" badge={<Shield className="h-4 w-4 text-cyan-300" />}>
            <div className="space-y-2">
              {permissions.map((p) => (
                <div key={p.permission_key} className="rounded-lg border border-slate-800 bg-[#070d1d] p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#eef4ff]">{p.permission_key}</span>
                    <button
                      type="button"
                      onClick={() => void handleToggle(p.permission_key, !p.enabled)}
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
                  <p className="mt-1 text-[11px] text-[#9fb0cc]">{p.description}</p>
                </div>
              ))}
            </div>
          </ResearchCard>

          <ResearchCard title="Observer Audit Log" subtitle="Recent permission checks">
            <div className="space-y-1.5 max-h-40 overflow-y-auto font-mono text-[11px]">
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
