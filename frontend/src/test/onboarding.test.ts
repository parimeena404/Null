import { describe, expect, it } from 'vitest';
import { ONBOARDING_STEPS } from '../context/OnboardingContext';

describe('PROJECT NULL Onboarding Tour', () => {
  it('defines all 10 progressive observatory milestones in exact order', () => {
    expect(ONBOARDING_STEPS).toHaveLength(10);
    expect(ONBOARDING_STEPS[0].title).toBe('Welcome to NULL');
    expect(ONBOARDING_STEPS[1].destination).toBe('discovery_wall');
    expect(ONBOARDING_STEPS[2].destination).toBe('observatory');
    expect(ONBOARDING_STEPS[3].destination).toBe('world_graph');
    expect(ONBOARDING_STEPS[5].destination).toBe('structure_room');
    expect(ONBOARDING_STEPS[6].destination).toBe('parallel_universes');
    expect(ONBOARDING_STEPS[7].destination).toBe('experiment_chamber');
    expect(ONBOARDING_STEPS[8].destination).toBe('observer');
    expect(ONBOARDING_STEPS[9].destination).toBe('memory_vault');
  });
});
