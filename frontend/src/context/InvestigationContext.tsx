import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import { ambientAudio } from '../utils/ambientAudio';
import type {
  CandidatePattern,
  DestinationId,
  Discovery,
  Experiment,
  HardwareProfile,
  Hypothesis,
  Investigation,
  Observation,
  ObserverSuggestion,
  RelationshipEdge,
  SavedSearch,
  TransformationUniverse,
  WallItemRef,
  WorldEvent,
} from '../types/null';

interface InvestigationContextValue {
  destination: DestinationId;
  navigate: (dest: DestinationId) => void;
  investigations: Investigation[];
  observations: Observation[];
  hypotheses: Hypothesis[];
  experiments: Experiment[];
  discoveries: Discovery[];
  worldEvents: WorldEvent[];
  transformations: TransformationUniverse[];
  candidates: CandidatePattern[];
  suggestions: ObserverSuggestion[];
  relationships: RelationshipEdge[];
  collections: Array<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_type?: string; item_id: string }> }>;
  selectedInvestigationId: string | null;
  setSelectedInvestigationId: (id: string | null) => void;
  selectedObservationId: string | null;
  setSelectedObservationId: (id: string | null) => void;
  selectedUniverseId: string | null;
  setSelectedUniverseId: (id: string | null) => void;
  selectedWallItem: WallItemRef | null;
  setSelectedWallItem: (item: WallItemRef | null) => void;
  selectedObservation: Observation | null;
  hardware: HardwareProfile | null;
  performanceTier: 'low_resource' | 'balanced' | 'high';
  setPerformanceTierOverride: (tier: 'auto' | 'low_resource' | 'balanced' | 'high') => Promise<void>;
  tierSetting: string;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  textScale: 'sm' | 'md' | 'lg';
  setTextScale: (s: 'sm' | 'md' | 'lg') => void;
  soundEnabled: boolean;
  setSoundEnabled: (v: boolean) => void;
  soundVolume: number;
  setSoundVolume: (v: number) => void;
  customCategories: string[];
  addCustomCategory: (cat: string) => void;
  savedSearches: SavedSearch[];
  saveSearch: (name: string, query: string, category: string) => void;
  deleteSavedSearch: (id: string) => void;
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
}

const InvestigationContext = createContext<InvestigationContextValue | null>(null);

export const InvestigationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [destination, setDestination] = useState<DestinationId>('discovery_wall');
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [hypotheses, setHypotheses] = useState<Hypothesis[]>([]);
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [discoveries, setDiscoveries] = useState<Discovery[]>([]);
  const [worldEvents, setWorldEvents] = useState<WorldEvent[]>([]);
  const [transformations, setTransformations] = useState<TransformationUniverse[]>([]);
  const [candidates, setCandidates] = useState<CandidatePattern[]>([]);
  const [suggestions, setSuggestions] = useState<ObserverSuggestion[]>([]);
  const [relationships, setRelationships] = useState<RelationshipEdge[]>([]);
  const [collections, setCollections] = useState<
    Array<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_type?: string; item_id: string }> }>
  >([]);

  const [selectedInvestigationId, setSelectedInvestigationId] = useState<string | null>('inv_regime_transition');
  const [selectedObservationId, setSelectedObservationId] = useState<string | null>('obs_oscillator');
  const [selectedUniverseId, setSelectedUniverseId] = useState<string | null>(null);
  const [selectedWallItem, setSelectedWallItem] = useState<WallItemRef | null>(null);

  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [tierSetting, setTierSetting] = useState<string>('auto');
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => localStorage.getItem('null_reduced_motion') === 'true');
  const [textScale, setTextScaleState] = useState<'sm' | 'md' | 'lg'>(
    () => (localStorage.getItem('null_text_scale') as 'sm' | 'md' | 'lg') || 'md'
  );
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(false);
  const [soundVolume, setSoundVolumeState] = useState<number>(0.18);

  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('null_custom_categories') || '[]') as string[];
    } catch {
      return [];
    }
  });
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('null_saved_searches') || '[]') as SavedSearch[];
    } catch {
      return [];
    }
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const [overview, hw, settings] = await Promise.all([
        api.getDiscoveryOverview(),
        api.getHardware(),
        api.getSettings(),
      ]);
      setInvestigations(overview.investigations);
      setObservations(overview.observations);
      setHypotheses(overview.hypotheses);
      setExperiments(overview.experiments);
      setDiscoveries(overview.discoveries);
      setWorldEvents(overview.world_events);
      setTransformations(overview.transformations ?? []);
      setCandidates(overview.candidates ?? []);
      setSuggestions(overview.suggestions ?? []);
      setRelationships(overview.relationships ?? []);
      setCollections(overview.collections);
      setHardware(hw);
      if (typeof settings.performance_tier === 'string') {
        setTierSetting(settings.performance_tier);
      }
      const themeCfg = settings.theme as { reduced_motion?: boolean } | undefined;
      if (themeCfg && typeof themeCfg.reduced_motion === 'boolean') {
        setReducedMotionState(themeCfg.reduced_motion);
      }

      if (overview.observations.length > 0) {
        setSelectedObservationId((prev) =>
          prev && overview.observations.some((o) => o.id === prev) ? prev : overview.observations[0].id
        );
      }
      if (overview.investigations.length > 0) {
        setSelectedInvestigationId((prev) =>
          prev && overview.investigations.some((i) => i.id === prev) ? prev : overview.investigations[0].id
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to local NULL engine');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const navigate = useCallback((dest: DestinationId) => {
    ambientAudio.playChime(dest === 'observatory' ? 587 : 440);
    setDestination(dest);
  }, []);

  const setPerformanceTierOverride = useCallback(
    async (tier: 'auto' | 'low_resource' | 'balanced' | 'high') => {
      setTierSetting(tier);
      await api.updateSetting('performance_tier', tier);
    },
    []
  );

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v);
    localStorage.setItem('null_reduced_motion', String(v));
    void api.updateSetting('theme', { reduced_motion: v, show_3d_grid: true }).catch(() => {});
  }, []);

  const setTextScale = useCallback((s: 'sm' | 'md' | 'lg') => {
    setTextScaleState(s);
    localStorage.setItem('null_text_scale', s);
  }, []);

  const setSoundEnabled = useCallback((v: boolean) => {
    setSoundEnabledState(v);
    ambientAudio.setEnabled(v);
  }, []);

  const setSoundVolume = useCallback((v: number) => {
    setSoundVolumeState(v);
    ambientAudio.setVolume(v);
  }, []);

  const addCustomCategory = useCallback((cat: string) => {
    const clean = cat.trim();
    if (!clean) return;
    setCustomCategories((prev) => {
      if (prev.includes(clean)) return prev;
      const next = [...prev, clean];
      localStorage.setItem('null_custom_categories', JSON.stringify(next));
      return next;
    });
  }, []);

  const saveSearch = useCallback((name: string, query: string, category: string) => {
    const entry: SavedSearch = { id: `ss_${Date.now()}`, name: name.trim() || query || category, query, category };
    setSavedSearches((prev) => {
      const next = [entry, ...prev.slice(0, 11)];
      localStorage.setItem('null_saved_searches', JSON.stringify(next));
      return next;
    });
  }, []);

  const deleteSavedSearch = useCallback((id: string) => {
    setSavedSearches((prev) => {
      const next = prev.filter((s) => s.id !== id);
      localStorage.setItem('null_saved_searches', JSON.stringify(next));
      return next;
    });
  }, []);

  const effectiveTier: 'low_resource' | 'balanced' | 'high' =
    tierSetting === 'auto'
      ? hardware?.recommended_tier ?? 'low_resource'
      : (tierSetting as 'low_resource' | 'balanced' | 'high');

  const selectedObservation = observations.find((o) => o.id === selectedObservationId) ?? null;

  return (
    <InvestigationContext.Provider
      value={{
        destination,
        navigate,
        investigations,
        observations,
        hypotheses,
        experiments,
        discoveries,
        worldEvents,
        transformations,
        candidates,
        suggestions,
        relationships,
        collections,
        selectedInvestigationId,
        setSelectedInvestigationId,
        selectedObservationId,
        setSelectedObservationId,
        selectedUniverseId,
        setSelectedUniverseId,
        selectedWallItem,
        setSelectedWallItem,
        selectedObservation,
        hardware,
        performanceTier: effectiveTier,
        setPerformanceTierOverride,
        tierSetting,
        reducedMotion,
        setReducedMotion,
        textScale,
        setTextScale,
        soundEnabled,
        setSoundEnabled,
        soundVolume,
        setSoundVolume,
        customCategories,
        addCustomCategory,
        savedSearches,
        saveSearch,
        deleteSavedSearch,
        loading,
        error,
        refreshAll,
      }}
    >
      {children}
    </InvestigationContext.Provider>
  );
};

export function useInvestigation(): InvestigationContextValue {
  const ctx = useContext(InvestigationContext);
  if (!ctx) throw new Error('useInvestigation must be used within InvestigationProvider');
  return ctx;
}
