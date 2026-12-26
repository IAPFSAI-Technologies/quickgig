import * as SecureStore from 'expo-secure-store';
import { ApiError, api } from './api';

// Durable offline queue for attendance submissions. Only the check-in/out
// event is queued: the photo upload itself needs the live multipart Worker,
// so it stays online-only. The queue keeps the already-uploaded photo key,
// the captured GPS coordinates and the capture timestamp so a retry replays
// the exact evidence the worker recorded at the venue.
export const QUEUE_KEY = 'quickgig.worker.attendance.queue';

export type AttendanceKind = 'check-in' | 'check-out';

export type QueuedAttendance = {
  assignmentId: string;
  jobId: string;
  kind: AttendanceKind;
  photoKey: string;
  latitude: number;
  longitude: number;
  accuracyM: number;
  capturedAt: number;
  queuedAt: number;
};

const idempotencyKey = (entry: Pick<QueuedAttendance, 'assignmentId' | 'kind'>) =>
  'attendance-' + entry.assignmentId + '-' + entry.kind;

export async function listPending(): Promise<QueuedAttendance[]> {
  try {
    const raw = await SecureStore.getItemAsync(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QueuedAttendance[]) : [];
  } catch {
    return [];
  }
}

async function persist(entries: QueuedAttendance[]): Promise<void> {
  await SecureStore.setItemAsync(QUEUE_KEY, JSON.stringify(entries));
}

/** Deduplicates on assignment + kind so one attendance event is never queued twice. */
export async function enqueue(entry: QueuedAttendance): Promise<QueuedAttendance[]> {
  const entries = await listPending();
  const next = entries.filter(e => !(e.assignmentId === entry.assignmentId && e.kind === entry.kind));
  next.push(entry);
  await persist(next);
  return next;
}

export async function remove(entry: Pick<QueuedAttendance, 'assignmentId' | 'kind'>): Promise<void> {
  const entries = await listPending();
  await persist(entries.filter(e => !(e.assignmentId === entry.assignmentId && e.kind === entry.kind)));
}

export type DrainOutcome = { submitted: number; remaining: number; stopped: boolean };

let draining = false;

/**
 * Replays queued attendance events. Every replay sends an
 * `Idempotency-Key: attendance-<assignmentId>-<kind>` header; the server's
 * unique attendance row plus conflict guards make a replayed event safe, and
 * 409 ALREADY_CHECKED_IN/ALREADY_CHECKED_OUT is treated as delivered.
 * 401/503 stop the drain (signed out or API unavailable) and keep the queue.
 */
export async function drain(token: string): Promise<DrainOutcome> {
  if (draining || !token) return { submitted: 0, remaining: (await listPending()).length, stopped: true };
  draining = true;
  let submitted = 0;
  try {
    const entries = await listPending();
    for (const entry of entries) {
      try {
        await api(
          '/v1/assignments/' + entry.assignmentId + '/' + entry.kind,
          token,
          {
            method: 'POST',
            body: JSON.stringify({
              latitude: entry.latitude,
              longitude: entry.longitude,
              accuracyM: entry.accuracyM,
              photoKey: entry.photoKey,
            }),
          },
          { 'Idempotency-Key': idempotencyKey(entry) },
        );
        submitted += 1;
        await remove(entry);
      } catch (error) {
        if (error instanceof ApiError && (error.status === 409 || error.code === 'ALREADY_CHECKED_IN' || error.code === 'ALREADY_CHECKED_OUT')) {
          submitted += 1;
          await remove(entry);
          continue;
        }
        if (error instanceof ApiError && (error.status === 401 || error.status === 503)) break;
        // Any other failure stays queued for the next foreground or app load.
        break;
      }
    }
  } finally {
    draining = false;
  }
  return { submitted, remaining: (await listPending()).length, stopped: false };
}

export const offlineNotice = (kind: AttendanceKind) =>
  kind === 'check-in'
    ? 'Saved offline — we’ll submit your check-in automatically.'
    : 'Saved offline — we’ll submit your check-out automatically.';
