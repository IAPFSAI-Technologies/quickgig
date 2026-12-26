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
