import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Pause, Play, Send, Shield, X } from 'lucide-react';
import { api } from '../../api/client';
import { useInvestigation } from '../../context/InvestigationContext';
import type { ObserverRuntimeState } from '../../types/null';

export const FloatingObserver: React.FC = () => {
  const { selectedObservationId, selectedInvestigationId, selectedObservation, navigate } = useInvestigation();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ObserverRuntimeState | null>(null);
  const [reply, setReply] = useState<string>('');
  const [input, setInput] = useState('');

  const sync = useCallback(async () => {
    try {
      const st = await api.getObserverState();
      setState(st.state);
    } catch {
      // Ignore while offline/loading
    }
  }, []);

  useEffect(() => {
    if (open) void sync();
  }, [open, sync]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const res = await api.sendObserverCommand({
      command: input.trim(),
      observation_id: selectedObservationId,
      investigation_id: selectedInvestigationId,
    });
    setReply(res.reply);
    if (res.state) setState(res.state);
    setInput('');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Summon Observer Companion"
        className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full border border-cyan-400/50 bg-[#081229]/95 px-3.5 py-2 text-xs font-semibold text-cyan-100 shadow-[0_0_20px_rgba(34,211,238,0.28)] backdrop-blur hover:border-cyan-300"
      >
        <Bot className="h-4 w-4 text-cyan-300" />
        <span>Observer</span>
        <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
          {state?.paused ? 'PAUSED' : state?.mode ?? 'ASSIST'}
        </span>
      </button>

      {open && (
        <div className="fixed bottom-16 left-4 z-50 w-[370px] max-w-[calc(100vw-2rem)] rounded-xl border border-cyan-400/45 bg-[#070f23]/95 p-4 shadow-2xl backdrop-blur space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-cyan-300" />
              <span className="text-xs font-semibold text-[#eef4ff]">Contextual Observer</span>
              <span className="font-mono text-[10px] text-cyan-300">[{state?.mode ?? 'ASSIST'}]</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void (state?.paused ? api.resumeObserver() : api.pauseObserver()).then((s) => setState(s))
                }
                className="rounded border border-slate-700 p-1 text-amber-200 hover:border-amber-400"
                title={state?.paused ? 'Resume' : 'Pause'}
              >
                {state?.paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate('observer');
                }}
                className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] font-mono text-cyan-200"
              >
                Full Console
              </button>
              <button type="button" onClick={() => setOpen(false)} className="text-[#9fb0cc] hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#9fb0cc]">
            <span className="truncate">Target: {selectedObservation?.title ?? 'None'}</span>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-emerald-300">
              <Shield className="h-3 w-3" />
              Perm-Gated
            </span>
          </div>

          {reply && (
            <div className="rounded-lg border border-slate-700/70 bg-[#050914] p-2.5 text-xs text-[#c8d6ee] max-h-36 overflow-y-auto">
              {reply}
            </div>
          )}

          <form onSubmit={handleSend} className="flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Observer (scoped commands)…"
              className="flex-1 rounded-lg border border-slate-700 bg-[#050914] px-2.5 py-1.5 text-xs text-[#eef4ff]"
            />
            <button
              type="submit"
              className="rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-3 py-1.5 text-xs text-cyan-100"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
