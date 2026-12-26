import { z } from 'zod';

export const userRoleSchema = z.enum(['worker', 'business', 'platform_admin']);
export type UserRole = z.infer<typeof userRoleSchema>;

export const jobCategorySchema = z.enum(['events', 'hospitality', 'cleaning', 'warehouse', 'delivery', 'retail', 'other']);
export type JobCategory = z.infer<typeof jobCategorySchema>;

export const jobStatusSchema = z.enum(['draft', 'published', 'filled', 'in_progress', 'completed', 'cancelled']);
export type JobStatus = z.infer<typeof jobStatusSchema>;

export const pricingDefaults = {
  currency: 'INR',
  workerHourlyRatePaise: 10_000,
  platformHourlyFeePaise: 1_000,
  customerHourlyRatePaise: 11_000,
} as const;

export const MIN_CUSTOMER_HOURLY_RATE_PAISE = pricingDefaults.customerHourlyRatePaise;

export const CATEGORIES = [
  { id: 'events', name: 'Events' },
  { id: 'hospitality', name: 'Hospitality' },
  { id: 'cleaning', name: 'Cleaning' },
  { id: 'warehouse', name: 'Warehouse' },
  { id: 'delivery', name: 'Delivery' },
  { id: 'retail', name: 'Retail' },
  { id: 'other', name: 'Other' },
] as const;

export const AGREEMENT_VERSION = 'quickgig-worker-v1';

export const TIER_THRESHOLDS = { bronze: 10, silver: 50, gold: 100 } as const;
