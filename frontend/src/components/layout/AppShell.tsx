import React from 'react';
import { useInvestigation } from '../../context/InvestigationContext';
import { ContextBar } from './ContextBar';
import { NavigationRail } from './NavigationRail';
import { OnboardingTour } from '../onboarding/OnboardingTour';
import { FloatingObserver } from '../observer/FloatingObserver';
import { DiscoveryWall } from '../../worlds/DiscoveryWall';
import { Observatory } from '../../worlds/Observatory';
import { WorldGraph } from '../../worlds/WorldGraph';
import { StructureRoom } from '../../worlds/StructureRoom';
import { ParallelUniverses } from '../../worlds/ParallelUniverses';
import { ExperimentChamber } from '../../worlds/ExperimentChamber';
import { MemoryVault } from '../../worlds/MemoryVault';
import { ObserverWorld } from '../../worlds/ObserverWorld';
import { SettingsWorld } from '../../worlds/SettingsWorld';

export const AppShell: React.FC = () => {
  const { destination, loading, error, reducedMotion, textScale } = useInvestigation();

  const renderWorld = () => {
    switch (destination) {
      case 'discovery_wall':
        return <DiscoveryWall />;
      case 'observatory':
        return <Observatory />;
      case 'world_graph':
        return <WorldGraph />;
      case 'structure_room':
        return <StructureRoom />;
      case 'parallel_universes':
        return <ParallelUniverses />;
      case 'experiment_chamber':
        return <ExperimentChamber />;
      case 'memory_vault':
        return <MemoryVault />;
      case 'observer':
        return <ObserverWorld />;
      case 'settings':
        return <SettingsWorld />;
    }
  };

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex bg-[#050b18] text-[#e8f4ff] null-scale-${textScale} ${
        reducedMotion ? 'null-reduced-motion' : ''
      }`}
    >
      <NavigationRail />
      <div className="flex-1 min-w-0 flex flex-col">
        <ContextBar />
        <main className="flex-1 overflow-y-auto null-grid-backdrop p-5">
          {loading ? (
            <div className="null-card p-6 text-sm text-[#a8e6ff]">Initializing PROJECT NULL local observatory…</div>
          ) : error ? (
            <div className="null-card p-6 border-rose-500/40 text-sm text-rose-200">
              Backend connection notice: {error}. Start the FastAPI server on port 8000 (`uvicorn app.main:app`).
            </div>
          ) : (
            <div key={destination} className={reducedMotion ? '' : 'null-world-enter'}>
              {renderWorld()}
            </div>
          )}
        </main>
      </div>
      <OnboardingTour />
      <FloatingObserver />
    </div>
  );
};
