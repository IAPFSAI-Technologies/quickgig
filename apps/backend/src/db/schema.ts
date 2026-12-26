import {
  pgTable, uuid, varchar, text, integer, boolean, timestamp, doublePrecision,
  index, uniqueIndex, date, time, jsonb,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  phone: varchar('phone', { length: 16 }).notNull().unique(),
  role: varchar('role', { length: 24 }).notNull(),
  fullName: varchar('full_name', { length: 120 }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const otpChallenges = pgTable('otp_challenges', {
  id: uuid('id').defaultRandom().primaryKey(),
  phone: varchar('phone', { length: 16 }).notNull(),
  codeHash: varchar('code_hash', { length: 128 }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('otp_phone_created_idx').on(t.phone, t.createdAt)]);

export const workerProfiles = pgTable('worker_profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  fullName: varchar('full_name', { length: 120 }),
  headline: varchar('headline', { length: 140 }),
  bio: text('bio'),
  skills: text('skills').array().notNull().default([]),
  languages: text('languages').array().notNull().default([]),
  city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
  serviceRadiusKm: integer('service_radius_km').notNull().default(15),
  hourlyRatePaise: integer('hourly_rate_paise'),
  experienceYears: integer('experience_years').notNull().default(0),
  profilePhotoKey: text('profile_photo_key'),
  verificationStatus: varchar('verification_status', { length: 24 }).notNull().default('pending'),
  isAvailable: boolean('is_available').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const businesses = pgTable('businesses', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerUserId: uuid('owner_user_id').notNull().references(() => users.id),
  name: varchar('name', { length: 160 }).notNull(),
  description: text('description'),
  city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
  phone: varchar('phone', { length: 16 }),
  email: varchar('email', { length: 254 }),
  address: text('address'),
  category: varchar('category', { length: 80 }),
  website: varchar('website', { length: 255 }),
  logoKey: text('logo_key'),
  verificationStatus: varchar('verification_status', { length: 24 }).notNull().default('pending'),
  verificationNotes: text('verification_notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('business_owner_idx').on(t.ownerUserId)]);

export const jobs = pgTable('jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  title: varchar('title', { length: 160 }).notNull(),
  description: text('description').notNull(),
  category: varchar('category', { length: 32 }).notNull(),
  city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
  locationText: varchar('location_text', { length: 240 }).notNull(),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  workersNeeded: integer('workers_needed').notNull().default(1),
  hourlyRatePaise: integer('hourly_rate_paise').notNull(),
  reportingInstructions: text('reporting_instructions'),
  dressCode: text('dress_code'),
  mealsProvided: boolean('meals_provided').notNull().default(false),
  transportProvided: boolean('transport_provided').notNull().default(false),
  attendanceRadiusMeters: integer('attendance_radius_meters').notNull().default(250),
  status: varchar('status', { length: 24 }).notNull().default('published'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('jobs_status_city_start_idx').on(t.status, t.city, t.startsAt),
  index('jobs_business_idx').on(t.businessId),
]);

export const applications = pgTable('applications', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id),
  status: varchar('status', { length: 24 }).notNull().default('pending'),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('applications_job_worker_unique').on(t.jobId, t.workerUserId),
  index('applications_worker_idx').on(t.workerUserId),
  index('applications_job_idx').on(t.jobId),
]);

export const workerServiceAreas = pgTable('worker_service_areas', {
  id: uuid('id').defaultRandom().primaryKey(),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  areaName: varchar('area_name', { length: 120 }).notNull(),
  city: varchar('city', { length: 80 }).notNull().default('Bengaluru'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('worker_service_areas_unique').on(t.workerUserId, t.city, t.areaName)]);

export const jobAgreementAcceptances = pgTable('job_agreement_acceptances', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  agreementVersion: varchar('agreement_version', { length: 32 }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('job_agreement_worker_unique').on(t.jobId, t.workerUserId)]);

export const shiftAssignments = pgTable('shift_assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
  applicationId: uuid('application_id').notNull().unique().references(() => applications.id, { onDelete: 'cascade' }),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id),
  status: varchar('status', { length: 24 }).notNull().default('assigned'),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('shift_assignments_job_worker_unique').on(t.jobId, t.workerUserId),
  index('shift_assignments_worker_status_idx').on(t.workerUserId, t.status),
]);

export const shiftAttendance = pgTable('shift_attendance', {
  id: uuid('id').defaultRandom().primaryKey(),
  assignmentId: uuid('assignment_id').notNull().unique().references(() => shiftAssignments.id, { onDelete: 'cascade' }),
  checkInAt: timestamp('check_in_at', { withTimezone: true }),
  checkInLat: doublePrecision('check_in_lat'),
  checkInLng: doublePrecision('check_in_lng'),
  checkInAccuracyM: doublePrecision('check_in_accuracy_m'),
  checkInPhotoKey: text('check_in_photo_key'),
  checkOutAt: timestamp('check_out_at', { withTimezone: true }),
  checkOutLat: doublePrecision('check_out_lat'),
  checkOutLng: doublePrecision('check_out_lng'),
  checkOutAccuracyM: doublePrecision('check_out_accuracy_m'),
  checkOutPhotoKey: text('check_out_photo_key'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedBy: uuid('approved_by').references(() => users.id),
  approvedMinutes: integer('approved_minutes'),
  exceptionReason: text('exception_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const workerReviews = pgTable('worker_reviews', {
  id: uuid('id').defaultRandom().primaryKey(),
  assignmentId: uuid('assignment_id').notNull().references(() => shiftAssignments.id, { onDelete: 'cascade' }),
  reviewerUserId: uuid('reviewer_user_id').notNull().references(() => users.id),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id),
  rating: integer('rating').notNull(),
  tags: text('tags').array().notNull().default([]),
  comment: text('comment'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('worker_reviews_assignment_reviewer_unique').on(t.assignmentId, t.reviewerUserId)]);

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  type: varchar('type', { length: 48 }).notNull(),
  title: varchar('title', { length: 160 }).notNull(),
  body: text('body').notNull(),
  data: jsonb('data').notNull().default({}),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('notifications_user_created_idx').on(t.userId, t.createdAt)]);

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id').references(() => users.id),
  action: varchar('action', { length: 80 }).notNull(),
  entityType: varchar('entity_type', { length: 48 }).notNull(),
  entityId: uuid('entity_id'),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('audit_logs_entity_idx').on(t.entityType, t.entityId, t.createdAt)]);

export const moderationCases = pgTable('moderation_cases', {
  id: uuid('id').defaultRandom().primaryKey(),
  reporterUserId: uuid('reporter_user_id').references(() => users.id),
  subjectType: varchar('subject_type', { length: 32 }).notNull(),
  subjectId: uuid('subject_id').notNull(),
  reason: varchar('reason', { length: 80 }).notNull(),
  description: text('description'),
  status: varchar('status', { length: 24 }).notNull().default('open'),
  resolution: text('resolution'),
  reviewedBy: uuid('reviewed_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('moderation_cases_status_idx').on(t.status, t.createdAt)]);

export const workerAvailability = pgTable('worker_availability', {
  id: uuid('id').defaultRandom().primaryKey(),
  workerUserId: uuid('worker_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  availableDate: date('available_date').notNull(),
  startTime: time('start_time').notNull(),
  endTime: time('end_time').notNull(),
  isAvailable: boolean('is_available').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('worker_availability_unique').on(t.workerUserId, t.availableDate, t.startTime, t.endTime)]);

export const pushTokens = pgTable('push_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  platform: varchar('platform', { length: 8 }).notNull(), // 'android' | 'ios'
  token: text('token').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex('push_tokens_user_token_unique').on(t.userId, t.token)]);
