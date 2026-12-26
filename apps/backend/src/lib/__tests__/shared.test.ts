import { describe, it, expect } from 'vitest';
import { CATEGORIES, AGREEMENT_VERSION, MIN_CUSTOMER_HOURLY_RATE_PAISE, pricingDefaults, TIER_THRESHOLDS, jobCategorySchema } from '@quickgig/shared';

describe('shared package exports', () => {
  it('exposes the category list matching the job category schema', () => {
    expect(CATEGORIES.map(c => c.id)).toEqual(['events','hospitality','cleaning','warehouse','delivery','retail','other']);
    for (const category of CATEGORIES) expect(jobCategorySchema.safeParse(category.id).success).toBe(true);
  });

  it('exposes the agreement version used by the apply gate', () => {
    expect(AGREEMENT_VERSION).toBe('quickgig-worker-v1');
  });

  it('keeps pricing defaults and the derived minimum customer rate', () => {
    expect(pricingDefaults.workerHourlyRatePaise).toBe(10000);
    expect(pricingDefaults.platformHourlyFeePaise).toBe(1000);
    expect(MIN_CUSTOMER_HOURLY_RATE_PAISE).toBe(pricingDefaults.customerHourlyRatePaise);
  });

  it('keeps prototype tier thresholds', () => {
    expect(TIER_THRESHOLDS).toEqual({ bronze: 10, silver: 50, gold: 100 });
  });
});
