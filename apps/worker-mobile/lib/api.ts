export const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8787/api';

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

export type Attendance = {
  checkInAt?: string | null;
  checkOutAt?: string | null;
  approvedMinutes?: number | null;
  approvedAt?: string | null;
} | null;

export type Assignment = {
  assignment: { id: string; status: string };
  job: Job;
  attendance?: Attendance;
};

export type ApplicationRow = { application: { id: string; status: string }; job: Job };

export type WorkerProfile = {
  userId: string;
  fullName?: string | null;
  headline?: string | null;
  bio?: string | null;
  skills?: string[] | null;
  languages?: string[] | null;
  city?: string | null;
  experienceYears?: number | null;
  verificationStatus?: string | null;
  isAvailable?: boolean | null;
};

export type ProfilePayload = {
  profile: WorkerProfile | null;
  serviceAreas: { areaName: string; city: string }[];
  availability: { availableDate: string; startTime: string; endTime: string; isAvailable: boolean }[];
};

export type ReviewRow = { id: string; rating: number; comment?: string | null; tags?: string[] | null };

export type ReviewsPayload = {
  averageRating: number;
  total: number;
  completedShifts: number;
  tier: { name: string; next: string | null; target: number | null; progress: number };
  reviews: ReviewRow[];
};

export type WorkHistoryRecord = {
  assignment: { id: string };
  job: Job;
  attendance?: { approvedMinutes?: number | null; approvedAt?: string | null } | null;
  review?: { rating: number; comment?: string | null; tags?: string[] | null } | null;
};

export type WorkHistoryPayload = {
  records: WorkHistoryRecord[];
  totalCompleted: number;
  verifiedCompleted: number;
  totalApprovedMinutes: number;
};

export type NotificationRow = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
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
  token?: string,
  init: RequestInit = {},
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  const response = await fetch(API + path, {
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : { 'content-type': 'application/json' }),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...extraHeaders,
      ...((init.headers ?? {}) as Record<string, string>),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as Envelope<T> | { error?: { message?: string; code?: string } };
  if (!response.ok) {
    const error = (payload as { error?: { message?: string; code?: string } }).error;
    throw new ApiError(error?.message ?? 'Request failed', response.status, error?.code);
  }
  return (payload as Envelope<T>).data;
}

export const money = (paise: number) => '₹' + Math.round(paise / 100).toLocaleString('en-IN') + '/hr';

export const moneyShift = (paise: number, job: Job) => {
  const hours = Math.max(1, Math.round((new Date(job.endsAt).getTime() - new Date(job.startsAt).getTime()) / 3600000));
  return '₹' + Math.round((paise * hours) / 100).toLocaleString('en-IN');
};

export const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export const timeLabel = (value: string) =>
  new Date(value).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const dateTimeLabel = (value: string) =>
  new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export const hoursFromMinutes = (minutes?: number | null) =>
  minutes ? Math.round((minutes / 60) * 10) / 10 : 0;

export const initials = (name?: string | null) => {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'QG';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
};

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
