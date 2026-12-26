import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { colors, s } from '../lib/theme';
import { api, WorkRecord, WorkRecordsPayload, dateLabel, timeLabel, hoursFromMinutes } from '../lib/api';

interface Props {
  token: string;
  refreshTrigger: number;
}

export default function RecordsScreen({ token, refreshTrigger }: Props) {
  const [data, setData]       = useState<WorkRecordsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const payload = await api<WorkRecordsPayload>('/v1/business/work-records', token);
      setData(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load records.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load, refreshTrigger]);

  const records: WorkRecord[] = data?.records ?? [];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>Verified Workforce Records</Text>
      <Text style={s.subtitle}>
        Completed assignments and approved attendance. This is an operational record —
        not a payroll or payment system.
      </Text>

      {/* Summary stats */}
      {data && (
        <View style={s.statGrid}>
          <View style={s.statTile}>
            <Text style={s.statValue}>{data.verifiedCompleted ?? 0}</Text>
            <Text style={s.statLabel}>Verified shifts</Text>
          </View>
          <View style={s.statTile}>
            <Text style={s.statValue}>{hoursFromMinutes(data.totalApprovedMinutes)}</Text>
            <Text style={s.statLabel}>Approved hours</Text>
          </View>
          <View style={s.statTile}>
            <Text style={s.statValue}>{data.totalCompleted ?? 0}</Text>
            <Text style={s.statLabel}>Completed assignments</Text>
          </View>
        </View>
      )}

      {loading && !data ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : error ? (
        <View style={[s.notice, { backgroundColor: '#FEF0EE', borderRadius: 12, padding: 14, marginTop: 16 }]}>
          <Text style={{ color: colors.error, fontSize: 13 }}>{error}</Text>
          <Pressable onPress={load} style={[s.button, s.buttonSecondary, { marginTop: 10 }]}>
            <Text style={[s.buttonText, s.buttonTextAccent]}>Retry</Text>
          </Pressable>
        </View>
      ) : records.length === 0 ? (
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>📂</Text>
          <Text style={s.emptyTitle}>No verified work records yet</Text>
          <Text style={s.emptyBody}>
            After a worker completes a shift and your team approves attendance, the
            verified record will appear here.
          </Text>
        </View>
      ) : (
        records.map(r => {
          const name = r.worker?.fullName ?? r.profile?.fullName ?? 'Worker';
          const hours = hoursFromMinutes(r.attendance?.approvedMinutes);
          return (
            <View key={r.assignment.id} style={s.card}>
              <Text style={s.cardTitle}>
                {name} · {r.job.title}
              </Text>
              <Text style={s.muted}>
                {r.job.city}
                {r.job.locationText ? ` · ${r.job.locationText}` : ''}
              </Text>
              <Text style={s.muted}>
                {dateLabel(r.job.startsAt)}, {timeLabel(r.job.startsAt)} –{' '}
                {timeLabel(r.job.endsAt)}
              </Text>
              <View style={[s.notice, s.noticeSuccess]}>
                <Text style={s.noticeSuccessText}>
                  ✓ Attendance approved · {hours} verified hour{hours !== 1 ? 's' : ''}
                </Text>
              </View>
              {r.review && (
                <Text style={s.muted}>
                  Your review: {'★'.repeat(r.review.rating)}{'☆'.repeat(5 - r.review.rating)}
                  {r.review.comment ? ` · ${r.review.comment}` : ''}
                  {!r.review.comment && r.review.tags?.length
                    ? ` · ${r.review.tags.join(', ')}`
                    : ''}
                </Text>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
