export type AttendanceDecisionInput = {
  // False when the job row has no PostGIS geography point, so a geofence
  // cannot be evaluated at all (legacy rows published without coordinates).
  locationPresent: boolean;
  inside: boolean;
  accuracyM: number;
  nowMs: number;
  startsAtMs: number;
  endsAtMs: number;
};

export type AttendanceDecision = { ok: true } | { ok: false; code: string; message: string };

const DEFAULT_MESSAGES: Record<string, string> = {
  JOB_GEOFENCE_UNAVAILABLE: 'This job has no venue location configured. Ask the business to update the job before checking in',
  OUTSIDE_SHIFT_WINDOW: 'Check-in is available from 3 hours before shift start until shift end',
  GPS_ACCURACY_LOW: 'Improve GPS accuracy and try again',
  OUTSIDE_GEOFENCE: 'You must be at the job venue to check in',
};

// Single ordered decision for attendance endpoints: a usable venue geofence,
// then the shift window, then GPS accuracy, then the PostGIS distance result.
export function attendanceDecision(
  input: AttendanceDecisionInput,
  messageOverrides: Partial<Record<string, string>> = {},
): AttendanceDecision {
  const decide = (code: string): AttendanceDecision => ({ ok: false, code, message: messageOverrides[code] ?? DEFAULT_MESSAGES[code] });
  if (!input.locationPresent) return decide('JOB_GEOFENCE_UNAVAILABLE');
  if (input.nowMs < input.startsAtMs - 3 * 60 * 60 * 1000 || input.nowMs > input.endsAtMs) return decide('OUTSIDE_SHIFT_WINDOW');
  if (input.accuracyM > 100) return decide('GPS_ACCURACY_LOW');
  if (!input.inside) return decide('OUTSIDE_GEOFENCE');
  return { ok: true };
}

export function attendanceStatusFor(code: string) {
  return code === 'OUTSIDE_SHIFT_WINDOW' || code === 'JOB_GEOFENCE_UNAVAILABLE' ? 409 : 422;
}
