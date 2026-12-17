import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Compass,
  Download,
  FolderPlus,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../api/client';
import { useInvestigation } from '../context/InvestigationContext';
import { EpistemicBadge, OriginBadge } from '../components/common/EpistemicBadge';
import { ObjectDetailDrawer } from '../components/discovery/ObjectDetailDrawer';
import { ProceduralVisual } from '../components/discovery/ProceduralVisual';
import type { WallItemRef } from '../types/null';

const CORE_CATEGORIES = [
  'All Discoveries',
  'World',
  'Science',
  'Mathematics',
  'Physics',
  'Biology',
  'Technology',
  'Artificial Intelligence',
  'Space',
  'Networks',
  'History',
  'Research',
  'Experiments',
  'Emerging Patterns',
  'My Universe',
];

function inferCategories(text: string, base: string[]): string[] {
  const lower = text.toLowerCase();
  const cats = new Set<string>(['All Discoveries', ...base]);
  if (/oscillator|lorenz|chaos|quantum|entropy|physics/.test(lower)) cats.add('Physics');
  if (/prime|fibonacci|pisano|matrix|logistic|math|theorem|shannon/.test(lower)) cats.add('Mathematics');
  if (/iris|sepal|biology|protein|genome|species/.test(lower)) cats.add('Biology');
  if (/network|graph|barabasi|degree|clustering|topology/.test(lower)) cats.add('Networks');
  if (/ai|machine learning|uci|neural|inference/.test(lower)) cats.add('Artificial Intelligence');
  if (/space|nasa|orbit|exoplanet|telescope/.test(lower)) cats.add('Space');
  if (/sqlite|scipy|technology|software|system/.test(lower)) cats.add('Technology');
  if (/1936|1948|1963|1987|1999|2000|history/.test(lower)) cats.add('History');
  return Array.from(cats);
}

export const DiscoveryWall: React.FC = () => {
  const {
    observations,
    hypotheses,
    experiments,
    discoveries,
    worldEvents,
    transformations,
    candidates,
    collections,
    relationships,
    selectedInvestigationId,
    selectedWallItem,
    setSelectedWallItem,
    setSelectedObservationId,
    customCategories,
    addCustomCategory,
    savedSearches,
    saveSearch,
    deleteSavedSearch,
    navigate,
    refreshAll,
  } = useInvestigation();

  const [activeCategory, setActiveCategory] = useState<string>('All Discoveries');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLimit, setVisibleLimit] = useState<number>(24);
  const [drawerItem, setDrawerItem] = useState<WallItemRef | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [showMyUniverseModal, setShowMyUniverseModal] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [newColTitle, setNewColTitle] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [syntheticCatalog, setSyntheticCatalog] = useState<Array<{ id: string; doc: string }>>([]);

  // Import form state
  const [title, setTitle] = useState('');
  const [rawInput, setRawInput] = useState('1.2, 2.5, 1.9, 3.8, 3.1, 4.9, 4.2, 6.1');
  const [units, setUnits] = useState('');
  const [originClass, setOriginClass] = useState<'unknown' | 'real_world' | 'synthetic'>('unknown');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void api.listSyntheticCatalog().then(setSyntheticCatalog).catch(() => {});
  }, []);

  const collectionItemIds = useMemo(() => {
    const ids = new Set<string>();
    collections.forEach((c) => c.items.forEach((i) => ids.add(i.item_id)));
    return ids;
  }, [collections]);

  // Unified real-data Masonry items across all NULL worlds
  const allWallItems = useMemo<WallItemRef[]>(() => {
    const items: WallItemRef[] = [];

    observations.forEach((obs, idx) => {
      if (selectedInvestigationId && obs.investigation_id && obs.investigation_id !== selectedInvestigationId) {
        return;
      }
      const baseCats = ['Science', 'Research'];
      if (collectionItemIds.has(obs.id)) baseCats.push('My Universe');
      const aspect: WallItemRef['aspectRatio'] = obs.data_type === 'graph' ? 'tall' : idx % 3 === 0 ? 'medium' : 'compact';
      items.push({
        uid: `obs-${obs.id}`,
        kind: 'observation',
        recordId: obs.id,
        title: obs.title,
        subtitle: `${obs.data_type} · ${obs.classification_status}${obs.units ? ` (${obs.units})` : ''}`,
        category: obs.epistemic_stage,
        categories: inferCategories(`${obs.title} ${obs.source} ${obs.data_type} ${obs.classification_status}`, baseCats),
        source: obs.source,
        date: obs.observed_at.slice(0, 10),
        originClass: obs.origin_class,
        observationId: obs.id,
        aspectRatio: aspect,
        rawRecord: obs as unknown as Record<string, unknown>,
      });
    });

    discoveries.forEach((d) => {
      const base = ['Science', 'Research'];
      if (collectionItemIds.has(d.id)) base.push('My Universe');
      items.push({
        uid: `disc-${d.id}`,
        kind: 'discovery',
        recordId: d.id,
        title: d.title,
        subtitle: d.summary,
        category: d.verification_status,
        categories: inferCategories(`${d.title} ${d.summary} ${d.tags.join(' ')}`, base),
        source: 'NULL Discovery Genome',
        date: d.created_at.slice(0, 10),
        observationId: d.observation_id ?? undefined,
        aspectRatio: 'medium',
        rawRecord: d as unknown as Record<string, unknown>,
      });
    });

    worldEvents.forEach((we, idx) => {
      const base = ['World', 'Research', ...(we.topics ?? [])];
      if (collectionItemIds.has(we.id)) base.push('My Universe');
      items.push({
        uid: `we-${we.id}`,
        kind: 'world_event',
        recordId: we.id,
        title: we.title,
        subtitle: we.summary,
        category: we.entity_type,
        categories: inferCategories(`${we.title} ${we.summary} ${we.domain} ${(we.topics ?? []).join(' ')}`, base),
        source: we.organization || we.source_kind || 'World Graph',
        date: we.occurred_at.slice(0, 10),
        sourceUrl: we.source_url,
        aspectRatio: idx % 2 === 0 ? 'wide' : 'compact',
        rawRecord: we as unknown as Record<string, unknown>,
      });
    });

    experiments.forEach((ex) => {
      items.push({
        uid: `exp-${ex.id}`,
        kind: 'experiment',
        recordId: ex.id,
        title: ex.title,
        subtitle: `Method: ${ex.method} · Outcome: ${ex.outcome} · Seed ${ex.seed ?? 'none'}`,
        category: ex.outcome,
        categories: inferCategories(`${ex.title} ${ex.method} ${ex.outcome}`, ['Experiments', 'Science']),
        source: 'Experiment Chamber',
        date: ex.created_at.slice(0, 10),
        observationId: ex.observation_id ?? undefined,
        aspectRatio: 'medium',
        rawRecord: ex as unknown as Record<string, unknown>,
      });
    });

    transformations.forEach((tx) => {
      items.push({
        uid: `tx-${tx.id}`,
        kind: 'transformation',
        recordId: tx.id,
        title: tx.universe_name,
        subtitle: `Operation: ${tx.operation} (Depth L${tx.lineage_depth})`,
        category: 'mathematical_representation',
        categories: inferCategories(`${tx.universe_name} ${tx.operation}`, ['Mathematics', 'Science']),
        source: 'Parallel Universes',
        date: tx.created_at.slice(0, 10),
        observationId: tx.observation_id,
        aspectRatio: 'compact',
        rawRecord: tx as unknown as Record<string, unknown>,
      });
    });

    candidates.forEach((c) => {
      items.push({
        uid: `cand-${c.id}`,
        kind: 'candidate',
        recordId: c.id,
        title: c.title,
        subtitle: c.description,
        category: c.lifecycle_stage,
        categories: inferCategories(`${c.title} ${c.description}`, ['Emerging Patterns', 'Science']),
        source: 'Candidate Detector',
        date: c.created_at.slice(0, 10),
        aspectRatio: 'medium',
        rawRecord: c as unknown as Record<string, unknown>,
      });
    });

    hypotheses.slice(0, 4).forEach((h) => {
      items.push({
        uid: `hyp-${h.id}`,
        kind: 'hypothesis',
        recordId: h.id,
        title: h.title,
        subtitle: h.statement,
        category: h.status,
        categories: inferCategories(`${h.title} ${h.statement}`, ['Research', 'Experiments']),
        source: 'Hypothesis Registry',
        date: h.created_at.slice(0, 10),
        observationId: h.observation_id ?? undefined,
        aspectRatio: 'compact',
        rawRecord: h as unknown as Record<string, unknown>,
      });
    });

    collections.forEach((col) => {
      items.push({
        uid: `col-${col.id}`,
        kind: 'collection',
        recordId: col.id,
        title: `Collection: ${col.title}`,
        subtitle: `${col.description} (${col.items.length} objects)`,
        category: 'collection',
        categories: ['All Discoveries', 'My Universe'],
        source: 'Personal Research Board',
        date: 'Local Board',
        aspectRatio: 'compact',
        rawRecord: col as unknown as Record<string, unknown>,
      });
    });

    return items;
  }, [
    candidates,
    collectionItemIds,
    collections,
    discoveries,
    experiments,
    hypotheses,
    observations,
    selectedInvestigationId,
    transformations,
    worldEvents,
  ]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allWallItems.filter((item) => {
      if (activeCategory !== 'All Discoveries') {
        const matchCat = item.categories.some((c) => c.toLowerCase() === activeCategory.toLowerCase());
        if (!matchCat) return false;
      }
      if (!q) return true;
      const relMatch = relationships.some(
        (r) =>
          (r.source_id === item.recordId || r.target_id === item.recordId) &&
          r.relation_type.toLowerCase().includes(q)
      );
      if (relMatch) return true;
      const haystack = `${item.recordId} ${item.title} ${item.subtitle} ${item.source} ${item.category} ${item.categories.join(' ')} ${JSON.stringify(item.rawRecord)}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [activeCategory, allWallItems, relationships, searchQuery]);

  const visibleItems = filteredItems.slice(0, visibleLimit);
  const allCategoryChips = [...CORE_CATEGORIES, ...customCategories];

  const handleSelectCard = (item: WallItemRef) => {
    setSelectedWallItem(item);
    if (item.observationId) setSelectedObservationId(item.observationId);
    else if (item.kind === 'observation') setSelectedObservationId(item.recordId);
    setDrawerItem(item);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      let created;
      if (uploadFile) {
        const fd = new FormData();
        fd.append('file', uploadFile);
        fd.append('title', title.trim());
        if (selectedInvestigationId) fd.append('investigation_id', selectedInvestigationId);
        fd.append('origin_class', originClass);
        if (units.trim()) fd.append('units', units.trim());
        created = await api.uploadObservation(fd);
      } else {
        let parsedPayload: unknown = rawInput;
        try {
          parsedPayload = JSON.parse(rawInput);
        } catch {
          parsedPayload = rawInput;
        }
        created = await api.createObservation({
          investigation_id: selectedInvestigationId,
          title: title.trim(),
          data_type: 'unknown',
          origin_class: originClass,
          units: units.trim() || null,
          raw_payload: parsedPayload,
        });
      }
      setSelectedObservationId(created.id);
      setTitle('');
      setUploadFile(null);
      setShowImportModal(false);
      await refreshAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateSynthetic = async (genId: string) => {
    setSubmitting(true);
    try {
      const res = await api.generateSynthetic(genId, selectedInvestigationId);
      setSelectedObservationId(res.observation_id);
      setShowImportModal(false);
      await refreshAll();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    await api.createCollection({ title: newColTitle.trim(), description: newColDesc.trim() });
    setNewColTitle('');
    setNewColDesc('');
    await refreshAll();
  };

  const handleExportCollection = async (colId: string) => {
    const data = await api.exportCollection(colId);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `null_collection_${colId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Compact Search & Mode Switch Header (Zero wasted hero space) */}
      <div className="null-card p-3 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#39c6ff]" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search across PROJECT NULL"
            placeholder="Search discoveries, mathematical properties, IDs, sources, relationships…"
            className="w-full rounded-lg border border-slate-700/80 bg-[#050b18] pl-9 pr-3 py-2 text-xs text-[#e8f4ff] placeholder:text-[#6c7c96] focus:border-[#39c6ff]"
          />
        </div>

        <button
          type="button"
          onClick={() => saveSearch(searchQuery || activeCategory, searchQuery, activeCategory)}
          title="Save current search filter"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#081222] px-2.5 py-2 text-xs text-[#a8e6ff] hover:border-[#39c6ff]"
        >
          <Bookmark className="h-3.5 w-3.5" />
          Save Search
        </button>

        <button
          type="button"
          onClick={() => setShowMyUniverseModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#8176d9]/50 bg-[#393b85]/25 px-3 py-2 text-xs font-medium text-[#e8f4ff] hover:bg-[#393b85]/45"
        >
          <FolderPlus className="h-3.5 w-3.5 text-[#a8e6ff]" />
          My Universe ({collections.length})
        </button>

        <button
          type="button"
          onClick={() => setShowImportModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#39c6ff]/50 bg-[#102746] px-3 py-2 text-xs font-semibold text-[#e8f4ff] hover:border-[#39c6ff]"
        >
          <Plus className="h-3.5 w-3.5 text-[#39c6ff]" />
          Import Observation
        </button>

        <button
          type="button"
          onClick={() => navigate('observatory')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#39c6ff]/70 bg-[#39c6ff]/15 px-3.5 py-2 text-xs font-semibold text-[#a8e6ff] hover:bg-[#39c6ff]/25"
        >
          <Compass className="h-3.5 w-3.5 text-[#39c6ff]" />
          Mode B: Spatial Universe
        </button>
      </div>

      {/* Saved Searches Row */}
      {savedSearches.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-mono text-[#6c7c96]">Saved:</span>
          {savedSearches.map((ss) => (
            <span
              key={ss.id}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-400/35 bg-[#102746]/60 px-2.5 py-0.5 text-[#a8e6ff]"
            >
              <button
                type="button"
                onClick={() => {
                  setSearchQuery(ss.query);
                  setActiveCategory(ss.category);
                }}
                className="hover:text-white"
              >
                {ss.name}
              </button>
              <button type="button" onClick={() => deleteSavedSearch(ss.id)} aria-label={`Remove saved search ${ss.name}`}>
                <Trash2 className="h-2.5 w-2.5 text-[#6c7c96] hover:text-rose-300" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* 15 Visual Category Chips + Custom Category Creator */}
      <div className="flex flex-wrap items-center gap-1.5">
        {allCategoryChips.map((cat) => {
          const active = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`rounded-full border px-3 py-1 text-xs transition ${
                active
                  ? 'border-[#39c6ff] bg-[#102746] text-[#e8f4ff] font-medium shadow-[0_0_12px_rgba(57,198,255,0.2)]'
                  : 'border-slate-800 bg-[#171a21]/90 text-[#9fb4d0] hover:border-slate-600 hover:text-[#e8f4ff]'
              }`}
            >
              {cat}
            </button>
          );
        })}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newCategoryInput.trim()) return;
            addCustomCategory(newCategoryInput.trim());
            setActiveCategory(newCategoryInput.trim());
            setNewCategoryInput('');
          }}
          className="inline-flex items-center gap-1"
        >
          <input
            value={newCategoryInput}
            onChange={(e) => setNewCategoryInput(e.target.value)}
            placeholder="+ Custom category"
            className="w-32 rounded-full border border-slate-800 bg-[#050b18] px-2.5 py-1 text-[11px] text-[#e8f4ff] focus:border-[#39c6ff]"
          />
        </form>
      </div>

      {/* Dense Pinterest-Style Responsive Masonry Grid */}
      <div className="columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4">
        {visibleItems.map((item) => {
          const isSelected = selectedWallItem?.uid === item.uid;
          const relCount = relationships.filter((r) => r.source_id === item.recordId || r.target_id === item.recordId).length;
          return (
            <article
              key={item.uid}
              tabIndex={0}
              onClick={() => handleSelectCard(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleSelectCard(item);
                }
              }}
              className={`null-masonry-card cursor-pointer overflow-hidden group ${
                isSelected ? 'ring-1 ring-[#39c6ff] border-[#39c6ff]' : ''
              }`}
            >
              <ProceduralVisual item={item} />
              <div className="p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#39c6ff]">
                    {item.kind.replace('_', ' ')}
                  </span>
                  <div className="flex items-center gap-1">
                    {item.originClass && <OriginBadge origin={item.originClass} />}
                    <EpistemicBadge value={item.category} />
                  </div>
                </div>
                <h3 className="text-sm font-semibold text-[#e8f4ff] leading-snug group-hover:text-[#a8e6ff]">
                  {item.title}
                </h3>
                <p className="text-[11px] text-[#9fb4d0] line-clamp-2">{item.subtitle}</p>
                <div className="pt-1.5 flex items-center justify-between text-[10px] font-mono text-[#6c7c96] border-t border-slate-800/70">
                  <span className="truncate max-w-[140px]">{item.source}</span>
                  <span>
                    {relCount > 0 ? `${relCount} links · ` : ''}
                    {item.date}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="null-card p-8 text-center text-xs text-[#9fb4d0]">
          No discovery cards match "{searchQuery}" in category "{activeCategory}".
        </div>
      )}

      {visibleLimit < filteredItems.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleLimit((v) => v + 16)}
            className="rounded-full border border-[#39c6ff]/50 bg-[#102746] px-5 py-2 text-xs font-semibold text-[#a8e6ff] hover:bg-[#102746]/80"
          >
            Load More Discoveries ({filteredItems.length - visibleLimit} remaining)
          </button>
        </div>
      )}

      {/* Contextual Object Detail Drawer */}
      <ObjectDetailDrawer item={drawerItem} onClose={() => setDrawerItem(null)} />

      {/* My Universe Personal Research Boards Modal */}
      {showMyUniverseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="null-card w-full max-w-xl p-5 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#e8f4ff]">
                <Tag className="h-4 w-4 text-[#39c6ff]" />
                My Universe · Personal Visual Collections
              </div>
              <button type="button" onClick={() => setShowMyUniverseModal(false)} className="text-xs text-[#9fb4d0]">
                Close
              </button>
            </div>
            <form onSubmit={handleCreateCollection} className="space-y-2">
              <input
                required
                value={newColTitle}
                onChange={(e) => setNewColTitle(e.target.value)}
                placeholder="New research board title"
                className="w-full rounded-lg border border-slate-700 bg-[#050b18] px-3 py-1.5 text-xs text-[#e8f4ff]"
              />
              <div className="flex gap-2">
                <input
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="Purpose or trail description…"
                  className="flex-1 rounded-lg border border-slate-700 bg-[#050b18] px-3 py-1.5 text-xs text-[#e8f4ff]"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#39c6ff]/50 bg-[#102746] px-4 py-1.5 text-xs font-semibold text-[#a8e6ff]"
                >
                  Create Board
                </button>
              </div>
            </form>
            <div className="space-y-2">
              {collections.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-800 bg-[#050b18] p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#e8f4ff]">{c.title}</div>
                    <div className="text-[11px] text-[#9fb4d0]">{c.description} · {c.items.length} items</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleExportCollection(c.id)}
                    className="inline-flex items-center gap-1 rounded border border-cyan-400/40 px-2.5 py-1 text-[11px] text-[#a8e6ff]"
                  >
                    <Download className="h-3 w-3" />
                    Export
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Import Observation Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="null-card w-full max-w-2xl p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2 className="text-sm font-semibold text-[#e8f4ff]">Import Observation or Generate Synthetic Benchmark</h2>
              <button type="button" onClick={() => setShowImportModal(false)} className="text-xs text-[#9fb4d0] hover:text-white">
                Close
              </button>
            </div>

            <form onSubmit={handleImportSubmit} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb4d0] mb-1">Observation Title</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Unclassified Acoustic Burst"
                    className="w-full rounded-lg border border-slate-700 bg-[#050b18] px-3 py-2 text-xs text-[#e8f4ff]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-mono text-[#9fb4d0] mb-1">Origin Class</label>
                    <select
                      value={originClass}
                      onChange={(e) => setOriginClass(e.target.value as 'unknown' | 'real_world' | 'synthetic')}
                      className="w-full rounded-lg border border-slate-700 bg-[#050b18] px-2 py-2 text-xs text-[#e8f4ff]"
                    >
                      <option value="unknown">unknown</option>
                      <option value="real_world">real_world</option>
                      <option value="synthetic">synthetic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#9fb4d0] mb-1">Units (optional)</label>
                    <input
                      value={units}
                      onChange={(e) => setUnits(e.target.value)}
                      placeholder="Hz, mV, etc."
                      className="w-full rounded-lg border border-slate-700 bg-[#050b18] px-2 py-2 text-xs text-[#e8f4ff]"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-mono text-[#9fb4d0] mb-1">
                  Upload CSV / JSON File (optional)
                </label>
                <label className="flex items-center gap-2 cursor-pointer rounded-lg border border-dashed border-slate-700 bg-[#050b18] px-3 py-2 text-xs text-[#9fb4d0] hover:border-[#39c6ff]">
                  <Upload className="h-4 w-4 text-[#39c6ff]" />
                  <span>{uploadFile ? uploadFile.name : 'Choose .csv, .json, or .txt file'}</span>
                  <input type="file" accept=".csv,.json,.txt" className="hidden" onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)} />
                </label>
              </div>

              {!uploadFile && (
                <div>
                  <label className="block text-[11px] font-mono text-[#9fb4d0] mb-1">Raw Sequence or JSON Payload</label>
                  <textarea
                    rows={3}
                    value={rawInput}
                    onChange={(e) => setRawInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#050b18] px-3 py-2 text-xs font-mono text-[#e8f4ff]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="rounded-lg bg-[#102746] border border-[#39c6ff]/60 px-4 py-2 text-xs font-semibold text-[#e8f4ff] hover:border-[#39c6ff]"
              >
                {submitting ? 'Ingesting…' : 'Preserve Raw Observation'}
              </button>
            </form>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-fuchsia-300 mb-2">
                <Sparkles className="h-3.5 w-3.5" />
                Or Generate Deterministic Synthetic Mathematical System
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {syntheticCatalog.map((gen) => (
                  <button
                    key={gen.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGenerateSynthetic(gen.id)}
                    className="text-left rounded-lg border border-slate-800 bg-[#050b18] p-2.5 hover:border-fuchsia-400/40"
                  >
                    <div className="text-xs font-mono text-fuchsia-200">{gen.id}</div>
                    <div className="mt-0.5 text-[11px] text-[#9fb4d0] line-clamp-2">{gen.doc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
