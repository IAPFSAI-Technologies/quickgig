import { describe, it, expect } from 'vitest';
import { attendanceDecision, attendanceStatusFor } from '../geofence';

const window = { nowMs: 0, startsAtMs: 0, endsAtMs: 60 * 60 * 1000 };

describe('attendanceDecision', () => {
  it('blocks attendance when the job has no geofence location', () => {
    const decision = attendanceDecision({ ...window, locationPresent: false, inside: false, accuracyM: 10 });
    expect(decision.ok).toBe(false);
    if (!decision.ok) {
      expect(decision.code).toBe('JOB_GEOFENCE_UNAVAILABLE');
      expect(decision.message).toContain('no venue location');
    }
  });

  it('blocks attendance outside the shift window before checking accuracy or geofence', () => {
    const decision = attendanceDecision({ ...window, nowMs: window.endsAtMs + 1, locationPresent: true, inside: true, accuracyM: 10 });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.code).toBe('OUTSIDE_SHIFT_WINDOW');
  });

  it('blocks attendance when GPS accuracy is above 100 meters', () => {
    const decision = attendanceDecision({ ...window, locationPresent: true, inside: true, accuracyM: 150 });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.code).toBe('GPS_ACCURACY_LOW');
  });

  it('blocks attendance outside the venue geofence', () => {
    const decision = attendanceDecision({ ...window, locationPresent: true, inside: false, accuracyM: 10 });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.code).toBe('OUTSIDE_GEOFENCE');
  });

  it('allows attendance when inside the window, accurate and within the geofence', () => {
    const decision = attendanceDecision({ ...window, locationPresent: true, inside: true, accuracyM: 10 });
    expect(decision).toEqual({ ok: true });
  });

  it('applies message overrides and maps conflict-style statuses', () => {
    const decision = attendanceDecision(
      { ...window, locationPresent: true, inside: false, accuracyM: 10 },
      { OUTSIDE_GEOFENCE: 'Check-out must be recorded at the assigned venue' },
    );
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.message).toBe('Check-out must be recorded at the assigned venue');
    expect(attendanceStatusFor('OUTSIDE_SHIFT_WINDOW')).toBe(409);
    expect(attendanceStatusFor('JOB_GEOFENCE_UNAVAILABLE')).toBe(409);
    expect(attendanceStatusFor('GPS_ACCURACY_LOW')).toBe(422);
    expect(attendanceStatusFor('OUTSIDE_GEOFENCE')).toBe(422);
  });
});
