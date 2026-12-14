import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  DestinationId,
  Discovery,
  Experiment,
  HardwareProfile,
  Hypothesis,
  Investigation,
  Observation,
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
  collections: Array<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_id: string }> }>;
  selectedInvestigationId: string | null;
  setSelectedInvestigationId: (id: string | null) => void;
  selectedObservationId: string | null;
  setSelectedObservationId: (id: string | null) => void;
  selectedUniverseId: string | null;
  setSelectedUniverseId: (id: string | null) => void;
  selectedObservation: Observation | null;
  hardware: HardwareProfile | null;
  performanceTier: 'low_resource' | 'balanced' | 'high';
  setPerformanceTierOverride: (tier: 'auto' | 'low_resource' | 'balanced' | 'high') => Promise<void>;
  tierSetting: string;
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
  const [collections, setCollections] = useState<
    Array<{ id: string; title: string; description: string; color_token: string; items: Array<{ item_id: string }> }>
  >([]);

  const [selectedInvestigationId, setSelectedInvestigationId] = useState<string | null>('inv_regime_transition');
  const [selectedObservationId, setSelectedObservationId] = useState<string | null>('obs_oscillator');
  const [selectedUniverseId, setSelectedUniverseId] = useState<string | null>(null);
  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [tierSetting, setTierSetting] = useState<string>('auto');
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
      setCollections(overview.collections);
      setHardware(hw);
      if (typeof settings.performance_tier === 'string') {
        setTierSetting(settings.performance_tier);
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
    setDestination(dest);
  }, []);

  const setPerformanceTierOverride = useCallback(
    async (tier: 'auto' | 'low_resource' | 'balanced' | 'high') => {
      setTierSetting(tier);
      await api.updateSetting('performance_tier', tier);
    },
    []
  );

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
        collections,
        selectedInvestigationId,
        setSelectedInvestigationId,
        selectedObservationId,
        setSelectedObservationId,
        selectedUniverseId,
        setSelectedUniverseId,
        selectedObservation,
        hardware,
        performanceTier: effectiveTier,
        setPerformanceTierOverride,
        tierSetting,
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
