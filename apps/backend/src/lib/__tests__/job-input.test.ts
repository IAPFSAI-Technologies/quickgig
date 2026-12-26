import { describe, it, expect } from 'vitest';
import { jobInput, describeJobInputIssues } from '../job-input';
import { MIN_CUSTOMER_HOURLY_RATE_PAISE } from '@quickgig/shared';

const base = {
  businessName: 'Acme Events',
  title: 'Event setup crew',
  description: 'Set up chairs, stages and signage for a corporate event in Whitefield.',
  category: 'events',
  city: 'Bengaluru',
  locationText: 'Whitefield, Bengaluru',
  startsAt: '2026-03-01T09:00:00+05:30',
  endsAt: '2026-03-01T18:00:00+05:30',
  workersNeeded: 3,
  hourlyRatePaise: 15000,
  latitude: 12.9784,
  longitude: 77.6408,
};

const attempt = (payload: unknown) => {
  const parsed = jobInput.safeParse(payload);
  return parsed.success ? { success: true as const, data: parsed.data } : { success: false as const, failure: describeJobInputIssues(parsed) };
};

describe('jobInput', () => {
  it('accepts a valid payload with numeric coordinates', () => {
    const result = attempt(base);
    expect(result.success).toBe(true);
  });

  it('rejects a missing latitude with JOB_COORDINATES_REQUIRED', () => {
    const { latitude, ...rest } = base;
    const result = attempt(rest);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.failure.code).toBe('JOB_COORDINATES_REQUIRED');
  });

  it('rejects a blank latitude string with JOB_COORDINATES_REQUIRED', () => {
    const result = attempt({ ...base, latitude: '' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.failure.code).toBe('JOB_COORDINATES_REQUIRED');
  });

  it('rejects a non-numeric latitude string with JOB_COORDINATES_REQUIRED', () => {
    const result = attempt({ ...base, latitude: 'not-a-number' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.failure.code).toBe('JOB_COORDINATES_REQUIRED');
  });

  it('coerces numeric coordinate strings', () => {
    const result = attempt({ ...base, latitude: '12.9784', longitude: '77.6408' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.latitude).toBe(12.9784);
      expect(result.data.longitude).toBe(77.6408);
    }
  });

  it('rejects a rate below the shared minimum with JOB_RATE_TOO_LOW', () => {
    const result = attempt({ ...base, hourlyRatePaise: 9000 });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.failure.code).toBe('JOB_RATE_TOO_LOW');
    expect(MIN_CUSTOMER_HOURLY_RATE_PAISE).toBe(11000);
  });

  it('rejects an end time before the start time', () => {
    const result = attempt({ ...base, endsAt: '2026-03-01T08:00:00+05:30' });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.failure.code).toBe('VALIDATION_ERROR');
  });
});
