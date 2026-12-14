import React from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import { ONBOARDING_STEPS, useOnboarding } from '../../context/OnboardingContext';

export const OnboardingTour: React.FC = () => {
  const { active, stepIndex, currentStep, nextStep, prevStep, skipTour, startTour } = useOnboarding();
  if (!active) return null;

  const pct = Math.round(((stepIndex + 1) / ONBOARDING_STEPS.length) * 100);

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[390px] max-w-[calc(100vw-2rem)] rounded-xl border border-cyan-400/45 bg-[#091124]/95 p-4 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300">
          Observatory Tour · Step {currentStep.id} / {ONBOARDING_STEPS.length}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => startTour(true)}
            title="Restart Tour"
            className="rounded p-1 text-[#9fb0cc] hover:text-cyan-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={skipTour}
            title="Skip Tour"
            className="rounded p-1 text-[#9fb0cc] hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
        <div className="h-full bg-gradient-to-r from-cyan-400 to-indigo-500 transition-all" style={{ width: `${pct}%` }} />
      </div>

      <h3 className="mt-3 text-sm font-semibold text-[#eef4ff]">{currentStep.title}</h3>
      <p className="mt-1.5 text-xs leading-relaxed text-[#c8d6ee]">{currentStep.summary}</p>
      <div className="mt-2.5 rounded-md border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-200">
        {currentStep.actionHint}
      </div>

      <div className="mt-3.5 flex items-center justify-between">
        <button
          type="button"
          onClick={skipTour}
          className="text-xs text-[#64748b] hover:text-[#9fb0cc]"
        >
          Skip for now
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={stepIndex === 0}
            onClick={prevStep}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs text-[#c8d6ee] disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <button
            type="button"
            onClick={nextStep}
            className="inline-flex items-center gap-1 rounded-md bg-cyan-500/25 border border-cyan-400/50 px-3 py-1 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/35"
          >
            {stepIndex === ONBOARDING_STEPS.length - 1 ? 'Complete' : 'Next'}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
