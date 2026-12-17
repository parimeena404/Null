import { describe, expect, it } from 'vitest';
import { ONBOARDING_STEPS } from '../context/OnboardingContext';

describe('PROJECT NULL Onboarding Tour', () => {
  it('defines all 11 progressive observatory milestones in exact order', () => {
    expect(ONBOARDING_STEPS).toHaveLength(11);
    expect(ONBOARDING_STEPS[0].title).toBe('PROJECT NULL Identity');
    expect(ONBOARDING_STEPS[2].destination).toBe('discovery_wall');
    expect(ONBOARDING_STEPS[3].destination).toBe('observatory');
    expect(ONBOARDING_STEPS[4].destination).toBe('world_graph');
    expect(ONBOARDING_STEPS[6].destination).toBe('parallel_universes');
    expect(ONBOARDING_STEPS[7].destination).toBe('experiment_chamber');
    expect(ONBOARDING_STEPS[8].destination).toBe('observer');
    expect(ONBOARDING_STEPS[10].destination).toBe('memory_vault');
  });
});
