import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { colors, s } from '../lib/theme';
import { api, ApiError, ShiftRow, Job, dateTimeLabel, hoursFromMinutes } from '../lib/api';

function Star({ filled, onPress }: { filled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress}>
      <Text style={[s.star, filled && s.starActive]}>★</Text>
    </Pressable>
  );
}

interface Props {
  token: string;
  selectedJob: Job | null;
  onSelectJob: () => void;
  onJobCompleted: () => void;
}

export default function ShiftsScreen({ token, selectedJob, onSelectJob, onJobCompleted }: Props) {
  const [shifts, setShifts]       = useState<ShiftRow[]>([]);
  const [loading, setLoading]     = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [ratings, setRatings]     = useState<Record<string, number>>({});
  const [completing, setCompleting] = useState(false);

  const loadShifts = useCallback(async (job: Job) => {
    setLoading(true);
    try {
      const rows = await api<ShiftRow[]>(
        '/v1/business/jobs/' + job.id + '/shifts',
        token,
      );
      setShifts(rows);
    } catch (e) {
      Alert.alert('Shifts unavailable', e instanceof Error ? e.message : 'Try again');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (selectedJob && token) loadShifts(selectedJob);
  }, [selectedJob, token, loadShifts]);

  async function approveAttendance(assignmentId: string) {
    const shift = shifts.find(x => x.assignment.id === assignmentId);
    const att = shift?.attendance;
    if (!att?.checkInAt || !att?.checkOutAt) {
      Alert.alert('Cannot approve', 'Worker has not submitted both check-in and check-out.');
      return;
    }
    const minutes = Math.max(
      1,
      Math.round(
        (new Date(att.checkOutAt).getTime() - new Date(att.checkInAt).getTime()) / 60000,
      ),
    );
    setActionBusy(assignmentId);
    try {
      await api('/v1/business/assignments/' + assignmentId + '/approve-attendance', token, {
        method: 'POST',
        body: JSON.stringify({ approvedMinutes: minutes }),
      });
      if (selectedJob) await loadShifts(selectedJob);
      Alert.alert(
        'Attendance approved',
        `Approved shift: ${hoursFromMinutes(minutes)} hours.`,
      );
    } catch (e) {
      Alert.alert('Could not approve', e instanceof Error ? e.message : 'Try again');
    } finally {
      setActionBusy(null);
    }
  }

  async function submitReview(assignmentId: string, rating: number) {
    setActionBusy(assignmentId + '_review');
    try {
      await api('/v1/business/assignments/' + assignmentId + '/review', token, {
        method: 'POST',
        body: JSON.stringify({
          rating,
          tags: rating >= 4 ? ['Professional'] : ['Needs improvement'],
          comment: 'Business feedback for this completed shift.',
        }),
      });
      if (selectedJob) await loadShifts(selectedJob);
      Alert.alert('Review submitted', 'Your worker rating has been recorded.');
    } catch (e) {
      Alert.alert('Review failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setActionBusy(null);
    }
  }

  async function completeJob() {
    if (!selectedJob) return;
    setCompleting(true);
    try {
      await api('/v1/business/jobs/' + selectedJob.id + '/complete', token, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      Alert.alert('Job completed', 'All shifts have been approved and the job is marked complete.');
      onJobCompleted();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Approve every assigned shift first.';
      Alert.alert('Cannot complete job', msg);
    } finally {
      setCompleting(false);
    }
  }

  const allApproved =
    shifts.length > 0 &&
    shifts.every(
      r => r.attendance?.approvedAt || r.assignment.status === 'cancelled',
    );

  if (!selectedJob) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Text style={s.title}>Shifts</Text>
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>◷</Text>
          <Text style={s.emptyTitle}>No job selected</Text>
          <Text style={s.emptyBody}>
            Tap "Attendance" on a job listing to view shift records.
          </Text>
          <Pressable onPress={onSelectJob} style={[s.button, s.buttonSecondary, { marginTop: 14 }]}>
            <Text style={[s.buttonText, s.buttonTextAccent]}>View Jobs</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>Shift Attendance</Text>
      <Text style={s.subtitle}>{selectedJob.title}</Text>

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : shifts.length === 0 ? (
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>👷</Text>
          <Text style={s.emptyTitle}>No assigned workers</Text>
          <Text style={s.emptyBody}>
            Accept applicants first. Their assigned shifts will appear here.
          </Text>
        </View>
      ) : (
        shifts.map(row => {
          const att         = row.attendance;
          const hasCheckIn  = !!att?.checkInAt;
          const hasCheckOut = !!att?.checkOutAt;
          const isApproved  = !!att?.approvedAt;
          const name        = row.worker?.fullName ?? row.profile?.fullName ?? 'Assigned worker';
          const isBusy      = actionBusy === row.assignment.id;
          const isReviewBusy = actionBusy === row.assignment.id + '_review';
          const rating      = ratings[row.assignment.id] ?? 0;

          return (
            <View key={row.assignment.id} style={s.card}>
              <View style={s.cardTop}>
                <Text style={s.cardTitle}>{name}</Text>
                <View style={[s.pill, { backgroundColor: colors.badgePending }]}>
                  <Text style={{ color: colors.badgePendingText, fontSize: 9, fontWeight: '900' }}>
                    {row.assignment.status.replace('_', ' ').toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text style={s.muted}>
                Check-in: {hasCheckIn ? dateTimeLabel(att!.checkInAt!) : 'Not recorded'}
              </Text>
              <Text style={s.muted}>
                Check-out: {hasCheckOut ? dateTimeLabel(att!.checkOutAt!) : 'Not recorded'}
              </Text>
              <Text style={s.muted}>
                Arrival photo: {att?.checkInPhotoKey ? '✓ Uploaded' : '— Not uploaded'}
                {' '}·{' '}
                Departure photo: {att?.checkOutPhotoKey ? '✓ Uploaded' : '— Not uploaded'}
              </Text>

              {hasCheckIn && hasCheckOut && !isApproved && (
                <Pressable
                  disabled={isBusy}
                  onPress={() => approveAttendance(row.assignment.id)}
                  style={[s.button, s.buttonPrimary, isBusy && { opacity: 0.6 }]}
                >
                  {isBusy ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={[s.buttonText, s.buttonTextWhite]}>Approve Attendance</Text>
                  )}
                </Pressable>
              )}

              {isApproved && (
                <View style={[s.notice, s.noticeSuccess]}>
                  <Text style={s.noticeSuccessText}>
                    ✓ Attendance approved · {hoursFromMinutes(att?.approvedMinutes)} verified hours
                  </Text>
                </View>
              )}

              {isApproved && !row.review && (
                <View>
                  <Text style={[s.label, { marginTop: 12 }]}>RATE THIS WORKER</Text>
                  <View style={s.starRow}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <Star
                        key={n}
                        filled={n <= rating}
                        onPress={() =>
                          setRatings(p => ({ ...p, [row.assignment.id]: n }))
                        }
                      />
                    ))}
                  </View>
                  {rating > 0 && (
                    <Pressable
                      disabled={isReviewBusy}
                      onPress={() => submitReview(row.assignment.id, rating)}
                      style={[s.button, s.buttonSecondary, isReviewBusy && { opacity: 0.6 }]}
                    >
                      {isReviewBusy ? (
                        <ActivityIndicator color={colors.accent} />
                      ) : (
                        <Text style={[s.buttonText, s.buttonTextAccent]}>
                          Submit {rating}★ Rating
                        </Text>
                      )}
                    </Pressable>
                  )}
                </View>
              )}

              {row.review && (
                <Text style={s.muted}>
                  Your review: {'★'.repeat(row.review.rating)}{'☆'.repeat(5 - row.review.rating)}
                </Text>
              )}
            </View>
          );
        })
      )}

      {shifts.length > 0 && (
        <Pressable
          disabled={!allApproved || completing || selectedJob.status === 'completed'}
          onPress={completeJob}
          style={[
            s.button,
            allApproved && selectedJob.status !== 'completed' ? s.buttonPrimary : s.buttonDisabled,
            { marginTop: 20 },
            (completing || !allApproved || selectedJob.status === 'completed') && { opacity: 0.6 },
          ]}
        >
          {completing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[s.buttonText, allApproved && selectedJob.status !== 'completed' ? s.buttonTextWhite : s.buttonTextDisabled]}>
              {selectedJob.status === 'completed'
                ? 'Job already completed'
                : allApproved
                ? 'Mark Job Completed'
                : 'Approve all shifts to complete'}
            </Text>
          )}
        </Pressable>
      )}
    </ScrollView>
  );
}
