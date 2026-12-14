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
    title: 'Welcome to NULL',
    destination: 'discovery_wall',
    summary:
      'NULL preserves observations independently of interpretation. Raw data, mathematical structures, competing hypotheses, and failed experiments all coexist honestly.',
    actionHint: 'Inspect the epistemic badges across the sample investigation.',
  },
  {
    id: 2,
    title: 'Explore the Discovery Wall',
    destination: 'discovery_wall',
    summary:
      'Your default landing environment surfaces real-world datasets (like Fisher’s Iris), explicitly tagged synthetic benchmarks, coexisting hypotheses, and open questions.',
    actionHint: 'Select any observation card to bind it to your active investigation context.',
  },
  {
    id: 3,
    title: 'Enter the Observatory',
    destination: 'observatory',
    summary:
      'The Observatory is NULL’s spatial command center—displaying live investigations, discoveries, collections, and quick portals into every scientific world.',
    actionHint: 'Click any node in the 3D/2D Observatory to jump directly to its workspace.',
  },
  {
    id: 4,
    title: 'Understand the World Graph',
    destination: 'world_graph',
    summary:
      'Connect local observations to historical publications, open-source technologies, organizations, and global scientific developments.',
    actionHint: 'Inspect how Lorenz (1963) and Barabási–Albert (1999) link to local observations.',
  },
  {
    id: 5,
    title: 'Import an Observation',
    destination: 'discovery_wall',
    summary:
      'Bring in CSV, JSON, or raw numerical sequences without forcing a premature scientific category. Unknown and unclassified data are preserved verbatim.',
    actionHint: 'Use "Import Observation" on the Discovery Wall to ingest or generate data.',
  },
  {
    id: 6,
    title: 'Enter the Structure Room',
    destination: 'structure_room',
    summary:
      'Examine observations mathematically: compute FFT power spectra, autocorrelation, permutation entropy, phase-space delay embeddings, matrix SVD, or graph centralities.',
    actionHint: 'Inspect the Coupled Oscillator or Logistic Map to compare spectral vs permutation entropy.',
  },
  {
    id: 7,
    title: 'Create a Parallel Universe',
    destination: 'parallel_universes',
    summary:
      'Branch counterfactual transformations (normalization, permutation surrogates, noise, reversal, graph rewiring) while preserving full parent-child lineage.',
    actionHint: 'Create a seeded permutation surrogate to test whether temporal order matters.',
  },
  {
    id: 8,
    title: 'Run a First Experiment',
    destination: 'experiment_chamber',
    summary:
      'Test hypotheses reproducibly with recorded seeds and software versions. Validated, refuted, inconclusive, and failed runs are all preserved.',
    actionHint: 'Run "Permutation Entropy vs Shuffled Surrogates" on the Logistic Map.',
  },
  {
    id: 9,
    title: 'Meet the Observer',
    destination: 'observer',
    summary:
      'Your user-governed research companion operates strictly under explicit permission toggles with a full audit log.',
    actionHint: 'Ask Observer to "suggest experiments" or test its permission boundaries.',
  },
  {
    id: 10,
    title: 'Visit the Memory Vault',
    destination: 'memory_vault',
    summary:
      'Search every observation, transformation, hypothesis, experiment, and annotation, verify SQLite integrity, create backups, and deterministically replay experiments.',
    actionHint: 'Click "Replay" on any logged experiment to verify exact metric reproduction.',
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
