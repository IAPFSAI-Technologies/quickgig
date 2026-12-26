import { describe, it, expect } from 'vitest';
import { computeTier } from '../tier';
import { TIER_THRESHOLDS } from '@quickgig/shared';

describe('computeTier', () => {
  it('starts a new worker on Newcomer targeting Bronze', () => {
    const tier = computeTier({ completedShifts: 0, averageRating: 0 });
    expect(tier.name).toBe('Newcomer');
    expect(tier.next).toBe('Bronze');
    expect(tier.target).toBe(TIER_THRESHOLDS.bronze);
  });

  it('reaches Bronze at 12 completed shifts with a 4.2 average', () => {
    const tier = computeTier({ completedShifts: 12, averageRating: 4.2 });
    expect(tier.name).toBe('Bronze');
    expect(tier.next).toBe('Silver');
    expect(tier.target).toBe(TIER_THRESHOLDS.silver);
  });

  it('reaches Silver at 55 completed shifts with a 4.6 average', () => {
    const tier = computeTier({ completedShifts: 55, averageRating: 4.6 });
    expect(tier.name).toBe('Silver');
    expect(tier.next).toBe('Gold');
    expect(tier.target).toBe(TIER_THRESHOLDS.gold);
  });

  it('reaches Gold at 120 completed shifts with a 4.9 average', () => {
    const tier = computeTier({ completedShifts: 120, averageRating: 4.9 });
    expect(tier.name).toBe('Gold');
    expect(tier.target).toBe(TIER_THRESHOLDS.gold);
    expect(tier.progress).toBe(100);
  });

  it('clamps progress at 100 percent', () => {
    const tier = computeTier({ completedShifts: 400, averageRating: 4.0 });
    expect(tier.progress).toBe(100);
  });

  it('holds Bronze below the Silver rating gate', () => {
    const tier = computeTier({ completedShifts: 55, averageRating: 4.2 });
    expect(tier.name).toBe('Bronze');
  });
});
