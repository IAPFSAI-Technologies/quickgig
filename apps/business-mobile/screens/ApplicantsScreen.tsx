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
import { api, ApiError, ApplicantRow, Job } from '../lib/api';

function applicationBadge(status: string): { bg: string; text: string } {
  switch (status.toLowerCase()) {
    case 'pending':     return { bg: colors.badgePending,   text: colors.badgePendingText };
    case 'shortlisted': return { bg: '#FEF3C7',             text: '#B45309' };
    case 'accepted':    return { bg: colors.badgeActive,    text: colors.badgeActiveText };
    case 'rejected':    return { bg: colors.badgeCancelled, text: colors.badgeCancelledText };
    default:            return { bg: colors.badgePending,   text: colors.badgePendingText };
  }
}

function verificationBadge(status?: string | null): { icon: string; label: string; color: string } {
  switch ((status ?? '').toLowerCase()) {
    case 'verified':  return { icon: '✓', label: 'Verified',  color: colors.badgeActiveText };
    case 'pending':   return { icon: '◷', label: 'Pending',   color: colors.badgeFilledText };
    case 'rejected':  return { icon: '✗', label: 'Rejected',  color: colors.badgeCancelledText };
    default:          return { icon: '?', label: 'Unverified', color: colors.mutedDim };
  }
}

interface Props {
  token: string;
  selectedJob: Job | null;
  onSelectJob: () => void;
}

export default function ApplicantsScreen({ token, selectedJob, onSelectJob }: Props) {
  const [applicants, setApplicants]   = useState<ApplicantRow[]>([]);
  const [loading, setLoading]         = useState(false);
  const [actionBusy, setActionBusy]   = useState<string | null>(null);

  const loadApplicants = useCallback(async (job: Job) => {
    setLoading(true);
    try {
      const rows = await api<ApplicantRow[]>(
        '/v1/business/jobs/' + job.id + '/applicants',
        token,
      );
      setApplicants(rows);
    } catch (e) {
      Alert.alert('Applicants unavailable', e instanceof Error ? e.message : 'Try again');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (selectedJob && token) loadApplicants(selectedJob);
  }, [selectedJob, token, loadApplicants]);

  async function changeStatus(
    applicationId: string,
    status: 'shortlisted' | 'accepted' | 'rejected',
  ) {
    if (!selectedJob) return;
    // Warn if accepting and job is already filled
    if (status === 'accepted') {
      const accepted = applicants.filter(r => r.application.status === 'accepted').length;
      if (accepted >= selectedJob.workersNeeded) {
        Alert.alert(
          'Headcount warning',
          `This job requires ${selectedJob.workersNeeded} worker${selectedJob.workersNeeded !== 1 ? 's' : ''} and that position is already filled. Accepting another will exceed the headcount.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Accept anyway', onPress: () => doChange(applicationId, status) },
          ],
        );
        return;
      }
    }
    await doChange(applicationId, status);
  }

  async function doChange(
    applicationId: string,
    status: 'shortlisted' | 'accepted' | 'rejected',
  ) {
    setActionBusy(applicationId);
    try {
      await api('/v1/applications/' + applicationId + '/status', token, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (selectedJob) await loadApplicants(selectedJob);
      Alert.alert(
        'Updated',
        status === 'accepted'
          ? 'Worker has been assigned to this shift.'
          : 'Application status updated.',
      );
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not update. Try again.';
      Alert.alert('Update failed', msg);
    } finally {
      setActionBusy(null);
    }
  }

  if (!selectedJob) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Text style={s.title}>Applicants</Text>
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>📋</Text>
          <Text style={s.emptyTitle}>No job selected</Text>
          <Text style={s.emptyBody}>
            Tap "Applicants" on a job listing to review candidates.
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
      <Text style={s.title}>Applicants</Text>
      <Text style={s.subtitle}>{selectedJob.title}</Text>

      <View style={[s.notice, s.noticeInfo]}>
        <Text style={s.noticeInfoText}>
          {selectedJob.workersNeeded} position{selectedJob.workersNeeded !== 1 ? 's' : ''} required
          {' '}·{' '}
          {applicants.filter(r => r.application.status === 'accepted').length} accepted
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : applicants.length === 0 ? (
        <View style={s.emptyCard}>
          <Text style={s.emptyIcon}>👥</Text>
          <Text style={s.emptyTitle}>No applicants yet</Text>
          <Text style={s.emptyBody}>
            Workers who apply to this shift will appear here.
          </Text>
        </View>
      ) : (
        applicants.map(row => {
          const appBadge = applicationBadge(row.application.status);
          const vBadge   = verificationBadge(row.profile?.verificationStatus);
          const name     = row.worker?.fullName ?? row.profile?.fullName ?? 'Worker';
          const isBusy   = actionBusy === row.application.id;
          const isDone   = row.application.status === 'accepted' || row.application.status === 'rejected';
          return (
            <View key={row.application.id} style={s.card}>
              <View style={s.cardTop}>
                <Text style={s.cardTitle}>{name}</Text>
                <View style={[s.pill, { backgroundColor: appBadge.bg }]}>
                  <Text style={{ color: appBadge.text, fontSize: 9, fontWeight: '900' }}>
                    {row.application.status.toUpperCase()}
                  </Text>
                </View>
              </View>
              {row.profile?.headline ? (
                <Text style={s.muted}>{row.profile.headline}</Text>
              ) : null}
              <Text style={s.muted}>
                Experience: {row.profile?.experienceYears ?? 0} yr{(row.profile?.experienceYears ?? 0) !== 1 ? 's' : ''}
              </Text>
              {row.profile?.skills?.length ? (
                <Text style={s.muted}>Skills: {row.profile.skills.join(', ')}</Text>
              ) : null}
              <Text style={[s.muted, { color: vBadge.color }]}>
                {vBadge.icon} {vBadge.label}
              </Text>
              {!isDone && (
                <View style={s.row}>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => changeStatus(row.application.id, 'shortlisted')}
                    style={[s.button, s.buttonSecondary, isBusy && { opacity: 0.5 }]}
                  >
                    <Text style={[s.buttonText, s.buttonTextAccent]}>
                      {isBusy ? '…' : 'Shortlist'}
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => changeStatus(row.application.id, 'accepted')}
                    style={[s.button, s.buttonPrimary, isBusy && { opacity: 0.5 }]}
                  >
                    <Text style={[s.buttonText, s.buttonTextWhite]}>
                      {isBusy ? '…' : 'Accept & Assign'}
                    </Text>
                  </Pressable>
                  <Pressable
                    disabled={isBusy}
                    onPress={() => changeStatus(row.application.id, 'rejected')}
                    style={[s.button, s.buttonDanger, isBusy && { opacity: 0.5 }]}
                  >
                    <Text style={[s.buttonText, s.buttonTextDanger]}>
                      {isBusy ? '…' : 'Reject'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}
