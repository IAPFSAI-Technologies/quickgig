import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { colors, s } from '../lib/theme';
import { DashboardData, Job, dateLabel, timeLabel, hourlyRateDisplay } from '../lib/api';

function statusBadgeStyle(status: string) {
  switch (status.toLowerCase()) {
    case 'published': return { bg: s.pill, color: colors.badgePendingText, bgColor: colors.badgePending };
    case 'filled': return { bg: s.pill, color: colors.badgeFilledText, bgColor: colors.warnBg };
    case 'completed': return { bg: s.pill, color: colors.badgeActiveText, bgColor: colors.badgeActive };
    case 'cancelled': return { bg: s.pill, color: colors.badgeCancelledText, bgColor: colors.badgeCancelled };
    default: return { bg: s.pill, color: colors.badgePendingText, bgColor: colors.badgePending };
  }
}

interface Props {
  token: string;
  dashboard: DashboardData | null;
  jobs: Job[];
  loading: boolean;
  onPostJob: () => void;
  onViewJobs: () => void;
  onViewApplicants: (job: Job) => void;
  onViewShifts: (job: Job) => void;
}

export default function OverviewScreen({
  token,
  dashboard,
  jobs,
  loading,
  onPostJob,
  onViewJobs,
  onViewApplicants,
  onViewShifts,
}: Props) {
  const stats: { label: string; value: number; key: keyof DashboardData }[] = [
    { label: 'Active Jobs', value: dashboard?.active_jobs ?? 0, key: 'active_jobs' },
    { label: 'Pending Applicants', value: dashboard?.applicants_pending ?? 0, key: 'applicants_pending' },
    { label: 'Confirmed Workers', value: dashboard?.confirmed_workers ?? 0, key: 'confirmed_workers' },
    { label: 'Completed Jobs', value: dashboard?.completed_jobs ?? 0, key: 'completed_jobs' },
  ];

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.brand}>
        QuickGig<Text style={s.brandDot}>.</Text>
      </Text>
      <Text style={s.eyebrow}>BUSINESS WORKFORCE CONSOLE</Text>

      {/* hero */}
      <View style={s.hero}>
        <Text style={s.heroEyebrow}>WORKFORCE CONTROL CENTRE</Text>
        <Text style={s.heroTitle}>The right people for every shift.</Text>
        <Pressable
          onPress={onPostJob}
          style={[s.button, s.buttonPrimary, { marginTop: 16 }]}
        >
          <Text style={[s.buttonText, s.buttonTextWhite]}>+ Post a New Job</Text>
        </Pressable>
      </View>

      {/* stats grid */}
      {loading && !dashboard ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} />
      ) : (
        <View style={s.statGrid}>
          {stats.map(stat => (
            <View key={stat.key} style={s.statTile}>
              <Text style={s.statValue}>{stat.value}</Text>
              <Text style={s.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
      )}

      {/* quick actions */}
      <Text style={s.section}>Quick Actions</Text>
      <View style={s.actionGrid}>
        <Pressable style={s.actionTile} onPress={onPostJob}>
          <Text style={s.actionGlyph}>+</Text>
          <Text style={s.actionLabel}>Post Job</Text>
        </Pressable>
        <Pressable style={s.actionTile} onPress={onViewJobs}>
          <Text style={s.actionGlyph}>▤</Text>
          <Text style={s.actionLabel}>Manage Jobs</Text>
        </Pressable>
      </View>

      {/* recent jobs */}
      <Text style={s.section}>Recent Listings</Text>
      {loading && jobs.length === 0 ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
      ) : jobs.length === 0 ? (
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>📋</Text>
          <Text style={s.emptyTitle}>No jobs posted yet</Text>
          <Text style={s.emptyBody}>Create your first shift listing to start finding workers.</Text>
        </View>
      ) : (
        jobs.slice(0, 4).map(job => {
          const badge = statusBadgeStyle(job.status);
          return (
            <View key={job.id} style={s.card}>
              <View style={s.cardTop}>
                <View style={[s.pill, { backgroundColor: badge.bgColor }]}>
                  <Text style={{ color: badge.color, fontSize: 9, fontWeight: '900' }}>
                    {job.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={s.pay}>{hourlyRateDisplay(job.hourlyRatePaise)}</Text>
              </View>
              <Text style={s.cardTitle}>{job.title}</Text>
              <Text style={s.muted}>
                {job.locationText} · {dateLabel(job.startsAt)}, {timeLabel(job.startsAt)}
              </Text>
              <Text style={s.muted}>{job.workersNeeded} worker positions</Text>
              <View style={s.row}>
                <Pressable
                  onPress={() => onViewApplicants(job)}
                  style={[s.button, s.buttonSecondary]}
                >
                  <Text style={[s.buttonText, s.buttonTextAccent]}>Applicants</Text>
                </Pressable>
                <Pressable
                  onPress={() => onViewShifts(job)}
                  style={[s.button, s.buttonSecondary]}
                >
                  <Text style={[s.buttonText, s.buttonTextAccent]}>Attendance</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      {!token && (
        <View style={[s.notice, s.noticeInfo]}>
          <Text style={s.noticeInfoText}>Sign in via Business tab to manage your jobs.</Text>
        </View>
      )}
    </ScrollView>
  );
}
