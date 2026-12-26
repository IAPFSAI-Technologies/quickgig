import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { colors, s } from '../lib/theme';
import { Job, api, dateLabel, timeLabel, hourlyRateDisplay } from '../lib/api';

function badgeColors(status: string): { bg: string; text: string } {
  switch (status.toLowerCase()) {
    case 'published':   return { bg: colors.badgePending,   text: colors.badgePendingText };
    case 'filled':      return { bg: colors.badgeFilled,    text: colors.badgeFilledText };
    case 'in_progress': return { bg: '#E6F5F3',             text: '#087E70' };
    case 'completed':   return { bg: colors.badgeActive,    text: colors.badgeActiveText };
    case 'cancelled':   return { bg: colors.badgeCancelled, text: colors.badgeCancelledText };
    default:            return { bg: colors.badgePending,   text: colors.badgePendingText };
  }
}

interface Props {
  token: string;
  jobs: Job[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onApplicants: (job: Job) => void;
  onShifts: (job: Job) => void;
  onPostJob: () => void;
}

export default function JobsScreen({
  token,
  jobs,
  loading,
  onRefresh,
  onApplicants,
  onShifts,
  onPostJob,
}: Props) {

  async function cancelJob(job: Job) {
    Alert.alert(
      'Cancel listing',
      `Are you sure you want to cancel "${job.title}"? This cannot be undone.`,
      [
        { text: 'Keep listing', style: 'cancel' },
        {
          text: 'Cancel listing',
          style: 'destructive',
          onPress: async () => {
            try {
              await api('/v1/business/jobs/' + job.id, token, {
                method: 'PATCH',
                body: JSON.stringify({ status: 'cancelled' }),
              });
              await onRefresh();
            } catch (e) {
              Alert.alert(
                'Could not cancel',
                e instanceof Error ? e.message : 'Try again',
              );
            }
          },
        },
      ],
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>Your Job Listings</Text>
      <Text style={s.subtitle}>Manage active shifts and view applicants.</Text>

      <View style={[s.row, { marginTop: 14 }]}>
        <Pressable onPress={onRefresh} style={[s.button, s.buttonSecondary, { flex: 0, paddingHorizontal: 20 }]}>
          <Text style={[s.buttonText, s.buttonTextAccent]}>↻ Refresh</Text>
        </Pressable>
        <Pressable onPress={onPostJob} style={[s.button, s.buttonPrimary, { flex: 0, paddingHorizontal: 20 }]}>
          <Text style={[s.buttonText, s.buttonTextWhite]}>+ New Job</Text>
        </Pressable>
      </View>

      {loading && jobs.length === 0 ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : jobs.length === 0 ? (
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>📋</Text>
          <Text style={s.emptyTitle}>No job listings yet</Text>
          <Text style={s.emptyBody}>Post your first shift to start hiring workers.</Text>
          <Pressable onPress={onPostJob} style={[s.button, s.buttonPrimary, { marginTop: 14 }]}>
            <Text style={[s.buttonText, s.buttonTextWhite]}>Post a Job</Text>
          </Pressable>
        </View>
      ) : (
        jobs.map(job => {
          const { bg, text } = badgeColors(job.status);
          return (
            <View key={job.id} style={s.card}>
              <View style={s.cardTop}>
                <View style={[s.pill, { backgroundColor: bg }]}>
                  <Text style={{ color: text, fontSize: 9, fontWeight: '900' }}>
                    {job.status.replace('_', ' ').toUpperCase()}
                  </Text>
                </View>
                <Text style={s.pay}>{hourlyRateDisplay(job.hourlyRatePaise)}</Text>
              </View>
              <Text style={s.cardTitle}>{job.title}</Text>
              <Text style={s.muted}>{job.category.charAt(0).toUpperCase() + job.category.slice(1)}</Text>
              <Text style={s.muted}>
                {job.locationText}, {job.city}
              </Text>
              <Text style={s.muted}>
                {dateLabel(job.startsAt)}, {timeLabel(job.startsAt)} – {timeLabel(job.endsAt)}
              </Text>
              <Text style={s.muted}>{job.workersNeeded} worker position{job.workersNeeded !== 1 ? 's' : ''}</Text>
              <View style={s.row}>
                <Pressable onPress={() => onApplicants(job)} style={[s.button, s.buttonSecondary]}>
                  <Text style={[s.buttonText, s.buttonTextAccent]}>Applicants</Text>
                </Pressable>
                <Pressable onPress={() => onShifts(job)} style={[s.button, s.buttonSecondary]}>
                  <Text style={[s.buttonText, s.buttonTextAccent]}>Attendance</Text>
                </Pressable>
              </View>
              {job.status === 'published' && (
                <Pressable onPress={() => cancelJob(job)} style={[s.button, s.buttonDanger]}>
                  <Text style={[s.buttonText, s.buttonTextDanger]}>Cancel listing</Text>
                </Pressable>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
