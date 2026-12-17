import React, { useState } from 'react';
import {
  Activity,
  Bookmark,
  Bot,
  Compass,
  ExternalLink,
  FlaskConical,
  GitBranch,
  GitCompare,
  History,
  Link2,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import { useInvestigation } from '../../context/InvestigationContext';
import type { WallItemRef } from '../../types/null';
import { EpistemicBadge, OriginBadge } from '../common/EpistemicBadge';
import { ProceduralVisual } from './ProceduralVisual';

export const ObjectDetailDrawer: React.FC<{
  item: WallItemRef | null;
  onClose: () => void;
}> = ({ item, onClose }) => {
  const {
    observations,
    collections,
    relationships,
    selectedInvestigationId,
    setSelectedObservationId,
    navigate,
    refreshAll,
  } = useInvestigation();

  const [selectedCollectionId, setSelectedCollectionId] = useState(collections[0]?.id ?? 'col_foundations');
  const [linkTargetId, setLinkTargetId] = useState(observations[0]?.id ?? 'obs_oscillator');
  const [linkRelation, setLinkRelation] = useState('user_annotated_link');
  const [observerNote, setObserverNote] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  if (!item) return null;

  const relatedEdges = relationships.filter(
    (r) => r.source_id === item.recordId || r.target_id === item.recordId
  );

  const handleSaveToCollection = async () => {
    const colId = selectedCollectionId || collections[0]?.id;
    if (!colId) return;
    await api.addCollectionItem(colId, item.kind, item.recordId);
    setActionMsg(`Saved to collection "${collections.find((c) => c.id === colId)?.title ?? colId}".`);
    await refreshAll();
  };

  const handleAskObserver = async (command: string) => {
    const res = await api.sendObserverCommand({
      command,
      observation_id: item.observationId ?? (item.kind === 'observation' ? item.recordId : null),
      investigation_id: selectedInvestigationId,
    });
    setObserverNote(res.reply);
  };

  const handleCreateCustomLink = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createRelationship({
      source_type: item.kind,
      source_id: item.recordId,
      target_type: 'observation',
      target_id: linkTargetId,
      relation_type: linkRelation.trim() || 'manual_connection',
      weight: 1.0,
    });
    setActionMsg('Created manual user relationship (distinct from scientifically validated links).');
    await refreshAll();
  };

  const bindObservation = () => {
    if (item.observationId) setSelectedObservationId(item.observationId);
    else if (item.kind === 'observation') setSelectedObservationId(item.recordId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-label={`Details for ${item.title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full overflow-y-auto border-l border-cyan-400/35 bg-[#081222] p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-[#102746] px-2 py-0.5 font-mono text-[10px] uppercase text-[#39c6ff]">
                {item.kind.replace('_', ' ')}
              </span>
              {item.originClass && <OriginBadge origin={item.originClass} />}
              <EpistemicBadge value={item.category} />
            </div>
            <h2 className="mt-1.5 text-base font-bold text-[#e8f4ff]">{item.title}</h2>
            <p className="mt-0.5 text-xs text-[#9fb4d0]">
              Source: {item.source} · {item.date} · ID: <span className="font-mono">{item.recordId}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="rounded-lg border border-slate-700 p-1.5 text-[#9fb4d0] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-800">
          <ProceduralVisual item={item} />
        </div>

        <p className="text-xs leading-relaxed text-[#e8f4ff]/90">{item.subtitle}</p>

        {actionMsg && (
          <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            {actionMsg}
          </div>
        )}

        {/* Contextual Action Menu (Section 16) */}
        <div className="null-card p-3 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#39c6ff]">
            Contextual Scientific Actions
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleAskObserver('status')}
              className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs text-[#a8e6ff]"
            >
              <Bot className="h-3.5 w-3.5" />
              Explain This
            </button>
            <button
              type="button"
              onClick={() => {
                bindObservation();
                onClose();
                navigate('observatory');
              }}
              className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs text-indigo-100"
            >
              <Compass className="h-3.5 w-3.5" />
              Open in 3D Universe
            </button>
            {(item.kind === 'observation' || item.observationId) && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    bindObservation();
                    onClose();
                    navigate('structure_room');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-xs text-cyan-100"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Compare / Structure
                </button>
                <button
                  type="button"
                  onClick={() => {
                    bindObservation();
                    onClose();
                    navigate('parallel_universes');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-violet-400/40 bg-violet-500/15 px-2.5 py-1.5 text-xs text-violet-100"
                >
                  <GitBranch className="h-3.5 w-3.5" />
                  Transform
                </button>
                <button
                  type="button"
                  onClick={() => {
                    bindObservation();
                    onClose();
                    navigate('experiment_chamber');
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs text-amber-100"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  Create Experiment
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                bindObservation();
                onClose();
                navigate('memory_vault');
              }}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#050b18] px-2.5 py-1.5 text-xs text-[#e8f4ff]"
            >
              <History className="h-3.5 w-3.5" />
              View History
            </button>
            <button
              type="button"
              onClick={() => void handleAskObserver('show newly indexed research related to my investigation')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#050b18] px-2.5 py-1.5 text-xs text-[#a8e6ff]"
            >
              <GitCompare className="h-3.5 w-3.5" />
              Find Connections
            </button>
            {item.sourceUrl && (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-200"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Source
              </a>
            )}
          </div>
        </div>

        {observerNote && (
          <div className="rounded-lg border border-cyan-400/40 bg-[#050b18] p-3 text-xs text-[#a8e6ff]">
            <div className="font-mono text-[10px] uppercase text-[#39c6ff] mb-1">Observer Response</div>
            {observerNote}
          </div>
        )}

        {/* Save to My Universe Collection */}
        <div className="null-card p-3 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-violet-300">Save to My Universe</div>
          <div className="flex gap-2">
            <select
              value={selectedCollectionId}
              onChange={(e) => setSelectedCollectionId(e.target.value)}
              className="flex-1 rounded border border-slate-700 bg-[#050b18] px-2 py-1.5 text-xs text-[#e8f4ff]"
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleSaveToCollection()}
              className="inline-flex items-center gap-1 rounded border border-violet-400/45 bg-violet-500/20 px-3 py-1.5 text-xs font-medium text-violet-100"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save
            </button>
          </div>
        </div>

        {/* Relationships & Manual Connection */}
        <div className="null-card p-3 space-y-2">
          <div className="text-[10px] font-mono uppercase tracking-wider text-indigo-300">
            Relationships ({relatedEdges.length})
          </div>
          {relatedEdges.slice(0, 5).map((r) => (
            <div key={r.id} className="rounded border border-slate-800 bg-[#050b18] px-2.5 py-1.5 font-mono text-[11px] text-[#c8d6ee]">
              {r.source_id} —[{r.relation_type}]→ {r.target_id}
            </div>
          ))}
          <form onSubmit={handleCreateCustomLink} className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
            <select
              value={linkTargetId}
              onChange={(e) => setLinkTargetId(e.target.value)}
              className="flex-1 rounded border border-slate-700 bg-[#050b18] px-2 py-1 text-xs text-[#e8f4ff]"
            >
              {observations.map((o) => (
                <option key={o.id} value={o.id}>
                  Link to: {o.title}
                </option>
              ))}
            </select>
            <input
              value={linkRelation}
              onChange={(e) => setLinkRelation(e.target.value)}
              placeholder="Relation label"
              className="w-36 rounded border border-slate-700 bg-[#050b18] px-2 py-1 text-xs font-mono text-[#e8f4ff]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded border border-indigo-400/45 bg-indigo-500/20 px-2.5 py-1 text-xs text-indigo-100"
            >
              <Link2 className="h-3 w-3" />
              Connect
            </button>
          </form>
        </div>

        {/* Original Raw Record Snapshot */}
        <div className="null-card p-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#6c7c96] mb-1.5">
            Underlying Record (Read-Only Snapshot)
          </div>
          <pre className="max-h-44 overflow-auto rounded bg-[#050b18] p-2.5 font-mono text-[10px] text-[#9fb4d0]">
            {JSON.stringify(item.rawRecord, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
};
