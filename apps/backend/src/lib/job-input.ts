import { z } from 'zod';
import { jobCategorySchema, MIN_CUSTOMER_HOURLY_RATE_PAISE } from '@quickgig/shared';

// Coordinates arrive from mobile clients sometimes as numbers, sometimes as
// numeric strings, and blank strings when the venue was left unset. A blank
// string coerces to 0 with z.coerce.number(), which would silently publish a
// job at 0/0, so blanks are normalized to undefined and rejected as missing.
const coordinate = (min: number, max: number) =>
  z.preprocess(
    v => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.coerce.number().finite().min(min).max(max),
  );

export const jobInput = z.object({
  businessName: z.string().min(2).max(160),
  title: z.string().min(3).max(160),
  description: z.string().min(20).max(5000),
  category: jobCategorySchema,
  city: z.string().min(2).max(80).default('Bengaluru'),
  locationText: z.string().min(3).max(240),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
  workersNeeded: z.number().int().min(1).max(500).default(1),
  hourlyRatePaise: z.number().int().min(MIN_CUSTOMER_HOURLY_RATE_PAISE).max(10_000_000),
  latitude: coordinate(-90, 90),
  longitude: coordinate(-180, 180),
  reportingInstructions: z.string().max(2000).optional(),
  dressCode: z.string().max(500).optional(),
  mealsProvided: z.boolean().default(false),
  transportProvided: z.boolean().default(false),
  attendanceRadiusMeters: z.number().int().min(50).max(2000).default(250),
}).refine(v => new Date(v.endsAt) > new Date(v.startsAt), { path: ['endsAt'], message: 'End must be after start' });

export type JobInputFailure = { success: false; error: z.ZodError };

// Turns a failed jobInput parse into the specific error code the clients can
// act on: missing/invalid venue coordinates and a below-minimum rate are the
// two defects the business app needs to message precisely.
export function describeJobInputIssues(parsed: JobInputFailure) {
  const fields = new Set(parsed.error.issues.map(i => String(i.path[0])));
  const details = parsed.error.flatten();
  if (fields.has('latitude') || fields.has('longitude'))
    return {
      code: 'JOB_COORDINATES_REQUIRED',
      message: 'Venue latitude and longitude are required so workers can verify attendance at the venue',
      details,
    };
  if (fields.has('hourlyRatePaise'))
    return {
      code: 'JOB_RATE_TOO_LOW',
      message: 'Hourly rate must be at least ₹110 per hour (minimum worker pay plus platform fee)',
      details,
    };
  return { code: 'VALIDATION_ERROR', message: 'Check job details', details };
}
