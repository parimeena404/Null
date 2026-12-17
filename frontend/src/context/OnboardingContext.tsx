import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import type { DestinationId } from '../types/null';

export interface TourStep {
  id: number;
  title: string;
  destination: DestinationId;
  summary: string;
  actionHint: string;
}

export const ONBOARDING_STEPS: TourStep[] = [
  {
    id: 1,
    title: 'PROJECT NULL Identity',
    destination: 'discovery_wall',
    summary:
      'NULL stands for an environment where observations exist before interpretation. Raw data, mathematical representations, and competing hypotheses coexist without bias.',
    actionHint: 'Observe the dark midnight observatory palette and epistemic status markers.',
  },
  {
    id: 2,
    title: 'Welcome to the Discovery Universe',
    destination: 'discovery_wall',
    summary:
      'Explore two synchronized visual modes over the same real database: Mode A (Infinite Discovery Wall) and Mode B (Spatial 3D Universe).',
    actionHint: 'Every card you select stays synchronized across all 7 worlds.',
  },
  {
    id: 3,
    title: 'Introduction to the Discovery Wall',
    destination: 'discovery_wall',
    summary:
      'Browse a dense masonry wall of real observations, mathematical visualizations, experiments, candidate patterns, and global research.',
    actionHint: 'Filter by category, search by property or ID, or click any card to inspect.',
  },
  {
    id: 4,
    title: 'Explore the 3D Observatory',
    destination: 'observatory',
    summary:
      'Enter Mode B: a 3D spatial knowledge sphere connecting observations, transformations, discoveries, and world developments.',
    actionHint: 'Rotate, zoom, press ←/→ to cycle nodes, or R to reset camera.',
  },
  {
    id: 5,
    title: 'Open the World Graph',
    destination: 'world_graph',
    summary:
      'Inspect the 3D Earth-like globe, knowledge network, timeline, and explainable investigation relevance across public scientific sources.',
    actionHint: 'Items without geographic coordinates stay honestly in non-geographic mode.',
  },
  {
    id: 6,
    title: 'Import a First Observation',
    destination: 'discovery_wall',
    summary:
      'Import CSV, JSON, or raw numerical sequences without forcing a premature category—or generate deterministic synthetic benchmarks.',
    actionHint: 'Use "Import Observation" in the Discovery Wall search bar.',
  },
  {
    id: 7,
    title: 'Perform a Transformation',
    destination: 'parallel_universes',
    summary:
      'Spawn immutable Parallel Universes (normalization, permutation surrogates, noise, graph rewiring) and explore What-If simulations.',
    actionHint: 'Compare original vs transformed properties in overlay or side-by-side view.',
  },
  {
    id: 8,
    title: 'Run an Experiment',
    destination: 'experiment_chamber',
    summary:
      'Execute seeded multi-trial statistical tests against negative controls, track effect sizes & 95% CIs, and log failed runs honestly.',
    actionHint: 'Test a hypothesis in Experiment Chamber or scan for Candidate Patterns.',
  },
  {
    id: 9,
    title: 'Meet the Observer',
    destination: 'observer',
    summary:
      'Your floating, bounded research companion operates across 4 modes (PASSIVE, ASSIST, WATCH, RESEARCH) with 10 explainable modules.',
    actionHint: 'Summon the floating Observer anytime from the bottom-left dock.',
  },
  {
    id: 10,
    title: 'Configure Permissions',
    destination: 'observer',
    summary:
      'Enforce strict 17-rule authority: Observer cannot alter permissions, run shell commands, or act on rejected suggestions.',
    actionHint: 'Toggle each permission explicitly in the Observer Permission Matrix.',
  },
  {
    id: 11,
    title: 'Save Your First Discovery',
    destination: 'memory_vault',
    summary:
      'Preserve discoveries in the Memory Vault, inspect their complete Discovery Genome genealogy, and replay seeded experiments.',
    actionHint: 'Open Discovery Genome or export your collection from My Universe.',
  },
];

interface OnboardingContextValue {
  active: boolean;
  completed: boolean;
  skipped: boolean;
  stepIndex: number;
  currentStep: TourStep;
  startTour: (fromBeginning?: boolean) => void;
  nextStep: () => void;
  prevStep: () => void;
  skipTour: () => void;
  finishTour: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);
const STORAGE_KEY = 'project_null_onboarding_v1';

export const OnboardingProvider: React.FC<{
  children: React.ReactNode;
  onNavigate: (dest: DestinationId) => void;
}> = ({ children, onNavigate }) => {
  const [active, setActive] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const persist = useCallback(async (next: { completed: boolean; skipped: boolean; current_step: number }) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      await api.updateSetting('onboarding', next);
    } catch {
      // Offline/initial fallback ignored cleanly
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const settings = await api.getSettings();
        const ob = settings.onboarding as { completed?: boolean; skipped?: boolean; current_step?: number } | undefined;
        if (mounted && ob) {
          setCompleted(Boolean(ob.completed));
          setSkipped(Boolean(ob.skipped));
          setStepIndex(typeof ob.current_step === 'number' ? ob.current_step : 0);
          if (!ob.completed && !ob.skipped) {
            setActive(true);
          }
          return;
        }
      } catch {
        // Fallback to localStorage
      }
      if (!mounted) return;
      const local = localStorage.getItem(STORAGE_KEY);
      if (local) {
        const parsed = JSON.parse(local) as { completed?: boolean; skipped?: boolean; current_step?: number };
        setCompleted(Boolean(parsed.completed));
        setSkipped(Boolean(parsed.skipped));
        setStepIndex(parsed.current_step ?? 0);
        if (!parsed.completed && !parsed.skipped) setActive(true);
      } else {
        setActive(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const startTour = useCallback(
    (fromBeginning = false) => {
      const idx = fromBeginning ? 0 : stepIndex;
      setStepIndex(idx);
      setSkipped(false);
      setActive(true);
      onNavigate(ONBOARDING_STEPS[idx].destination);
      void persist({ completed: false, skipped: false, current_step: idx });
    },
    [onNavigate, persist, stepIndex]
  );

  const finishTour = useCallback(() => {
    setActive(false);
    setCompleted(true);
    setSkipped(false);
    void persist({ completed: true, skipped: false, current_step: ONBOARDING_STEPS.length - 1 });
  }, [persist]);

  const nextStep = useCallback(() => {
    if (stepIndex >= ONBOARDING_STEPS.length - 1) {
      finishTour();
      return;
    }
    const next = stepIndex + 1;
    setStepIndex(next);
    onNavigate(ONBOARDING_STEPS[next].destination);
    void persist({ completed: false, skipped: false, current_step: next });
  }, [finishTour, onNavigate, persist, stepIndex]);

  const prevStep = useCallback(() => {
    const prev = Math.max(0, stepIndex - 1);
    setStepIndex(prev);
    onNavigate(ONBOARDING_STEPS[prev].destination);
    void persist({ completed: false, skipped: false, current_step: prev });
  }, [onNavigate, persist, stepIndex]);

  const skipTour = useCallback(() => {
    setActive(false);
    setSkipped(true);
    void persist({ completed, skipped: true, current_step: stepIndex });
  }, [completed, persist, stepIndex]);

  return (
    <OnboardingContext.Provider
      value={{
        active,
        completed,
        skipped,
        stepIndex,
        currentStep: ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0],
        startTour,
        nextStep,
        prevStep,
        skipTour,
        finishTour,
      }}
    >
      {children}
    </OnboardingContext.Provider>
  );
};

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding must be used within OnboardingProvider');
  return ctx;
}
