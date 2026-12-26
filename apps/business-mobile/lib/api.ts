export const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787/api';

export const TOKEN_KEY = 'quickgig.business.token';

// ─── types ────────────────────────────────────────────────────────────────────

export type Job = {
  id: string;
  title: string;
  description: string;
  category: string;
  city: string;
  locationText: string;
  startsAt: string;
  endsAt: string;
  hourlyRatePaise: number;
  workersNeeded: number;
  reportingInstructions?: string | null;
  dressCode?: string | null;
  mealsProvided?: boolean;
  transportProvided?: boolean;
  status: string;
};

export type DashboardData = {
  active_jobs: number;
  applicants_pending: number;
  confirmed_workers: number;
  completed_jobs: number;
};

export type ApplicantRow = {
  application: { id: string; status: string; appliedAt?: string | null };
  worker?: { fullName?: string | null } | null;
  profile?: {
    fullName?: string | null;
    headline?: string | null;
    experienceYears?: number | null;
    skills?: string[] | null;
    verificationStatus?: string | null;
  } | null;
};

export type ShiftRow = {
  assignment: { id: string; status: string };
  worker?: { fullName?: string | null } | null;
  profile?: { fullName?: string | null } | null;
  attendance?: {
    checkInAt?: string | null;
    checkOutAt?: string | null;
    checkInPhotoKey?: string | null;
    checkOutPhotoKey?: string | null;
    approvedMinutes?: number | null;
    approvedAt?: string | null;
  } | null;
  review?: { rating: number; comment?: string | null } | null;
};

export type WorkRecord = {
  assignment: { id: string };
  job: Job;
  worker?: { fullName?: string | null } | null;
  profile?: { fullName?: string | null } | null;
  attendance?: { approvedMinutes?: number | null; approvedAt?: string | null } | null;
  review?: { rating: number; comment?: string | null; tags?: string[] | null } | null;
};

export type WorkRecordsPayload = {
  records: WorkRecord[];
  totalCompleted: number;
  verifiedCompleted: number;
  totalApprovedMinutes: number;
};

export type BusinessProfile = {
  name?: string;
  description?: string;
  city?: string;
  phone?: string;
  email?: string;
  address?: string;
  category?: string;
  website?: string;
};

export type Envelope<T> = { data: T; error?: { message: string; code?: string } };

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      'content-type': 'application/json',
      Authorization: 'Bearer ' + token,
      ...((init.headers ?? {}) as Record<string, string>),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as Envelope<T>;
  if (!response.ok) {
    const error = (payload as unknown as { error?: { message?: string; code?: string } }).error;
    throw new ApiError(error?.message ?? 'Request failed', response.status, error?.code);
  }
  return payload.data;
}

// ─── formatters ───────────────────────────────────────────────────────────────

/** Hourly rate display — informational only, not a payment amount. */
export const hourlyRateDisplay = (paise: number) =>
  '₹' + Math.round(paise / 100).toLocaleString('en-IN') + '/hr';

/** Estimated shift cost — rate × hours, labelled as an estimate. */
export const estimatedCostDisplay = (paise: number, job: { startsAt: string; endsAt: string }) => {
  const hours = Math.max(
    1,
    Math.round((new Date(job.endsAt).getTime() - new Date(job.startsAt).getTime()) / 3600000),
  );
  return '₹' + Math.round((paise * hours) / 100).toLocaleString('en-IN');
};

export const shiftHours = (startsAt: string, endsAt: string) =>
  Math.max(1, Math.round((new Date(endsAt).getTime() - new Date(startsAt).getTime()) / 3600000));

export const dateTimeLabel = (value: string) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const hoursFromMinutes = (minutes?: number | null) =>
  minutes ? Math.round((minutes / 60) * 10) / 10 : 0;

export async function registerPushToken(token: string, platform: 'android' | 'ios', authToken: string): Promise<void> {
  await api<{ ok: boolean }>('/v1/me/push-token', authToken, {
    method: 'POST',
    body: JSON.stringify({ token, platform }),
  });
}

export async function deregisterPushToken(token: string, authToken: string): Promise<void> {
  await api<{ ok: boolean }>('/v1/me/push-token', authToken, {
    method: 'DELETE',
    body: JSON.stringify({ token }),
  });
}

export async function deleteAccount(authToken: string): Promise<void> {
  await api<{ deleted: boolean }>('/v1/me/account', authToken, { method: 'DELETE' });
}
