import { z } from 'zod';
import { jobCategorySchema, MIN_CUSTOMER_HOURLY_RATE_PAISE } from '@quickgig/shared';

// Coordinates arrive from mobile clients sometimes as numbers, sometimes as
// numeric strings, and blank strings when the venue was left unset. A blank
// string coerces to 0 with z.coerce.number(), and any non-numeric JSON value
// (null, booleans, arrays) coerces to 0/1 via Number(), either of which would
// silently publish or relocate a job to a bogus 0/0 venue. So only numbers and
// strings survive the preprocessor: blanks normalize to undefined (missing) and
// every other type fails validation with JOB_COORDINATES_REQUIRED.
const coordinate = (min: number, max: number) =>
  z.preprocess(
    v => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string') return v.trim() === '' ? undefined : v;
      return undefined;
    },
    z.coerce.number().finite().min(min).max(max),
  );

// PATCH variant: absent means "leave unchanged", but a present value that is
// not a number or numeric string fails validation instead of coercing to 0/1
// and rewriting a valid venue's geofence.
export const optionalCoordinate = (min: number, max: number) =>
  z.preprocess(
    v => {
      if (v === undefined) return undefined;
      if (typeof v === 'number') return v;
      if (typeof v === 'string') return v.trim() === '' ? undefined : v;
      return Number.NaN;
    },
    z.coerce.number().finite().min(min).max(max).optional(),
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
