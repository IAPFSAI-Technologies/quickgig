/**
 * QuickGig Business App — redesigned from the prototype HTML.
 * Blue / indigo surface system (#1C3269 brand, #3158C8 accent).
 *
 * Tabs: Overview · Jobs · Post Job · Applicants · Shifts · Records · Business
 */
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  Text,
  View,
} from 'react-native';

import { useSession } from '../lib/store';
import { api, Job, DashboardData, API } from '../lib/api';
import { colors, s } from '../lib/theme';
import { usePushNotifications } from '../src/hooks/usePushNotifications';

import OverviewScreen   from '../screens/OverviewScreen';
import JobsScreen       from '../screens/JobsScreen';
import PostJobScreen    from '../screens/PostJobScreen';
import ApplicantsScreen from '../screens/ApplicantsScreen';
import ShiftsScreen     from '../screens/ShiftsScreen';
import RecordsScreen    from '../screens/RecordsScreen';
import BusinessScreen   from '../screens/BusinessScreen';

// ─── tab definition ───────────────────────────────────────────────────────────

type TabId = 'overview' | 'jobs' | 'post' | 'applicants' | 'shifts' | 'records' | 'business';

const TABS: { id: TabId; label: string; glyph: string }[] = [
  { id: 'overview',   label: 'Overview',   glyph: '⌂' },
  { id: 'jobs',       label: 'Jobs',       glyph: '▤' },
  { id: 'post',       label: 'Post Job',   glyph: '+' },
  { id: 'applicants', label: 'Applicants', glyph: '◎' },
  { id: 'shifts',     label: 'Shifts',     glyph: '◷' },
  { id: 'records',    label: 'Records',    glyph: '▣' },
  { id: 'business',   label: 'Business',   glyph: '◉' },
];

// ─── root component ───────────────────────────────────────────────────────────

export default function BusinessApp() {
  const { token, ready, signIn, signOut } = useSession();

  // Wire push notifications
  usePushNotifications(API, token);

  const [tab, setTab]           = useState<TabId>('overview');
  const [jobs, setJobs]         = useState<Job[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [globalBusy, setGlobalBusy]   = useState(false);
  const [recordsTrigger, setRecordsTrigger] = useState(0);

  // ── data loading ────────────────────────────────────────────────────────────
  const loadAll = useCallback(async (t: string) => {
    if (!t) return;
    try {
      const [j, d] = await Promise.all([
        api<Job[]>('/v1/business/jobs', t),
        api<DashboardData>('/v1/business/dashboard', t),
      ]);
      setJobs(j);
      setDashboard(d);
    } catch (e) {
      Alert.alert(
        'QuickGig',
        e instanceof Error ? e.message : 'Could not load business data',
      );
    }
  }, []);

  useEffect(() => {
    if (ready && token) loadAll(token);
  }, [ready, token, loadAll]);

  // Reload when switching to tabs that need fresh data
  useEffect(() => {
    if (!token) return;
    if (tab === 'overview' || tab === 'jobs') loadAll(token);
    if (tab === 'records') setRecordsTrigger(n => n + 1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  // ── navigation helpers ──────────────────────────────────────────────────────
  function openApplicants(job: Job) {
    setSelectedJob(job);
    setTab('applicants');
  }

  function openShifts(job: Job) {
    setSelectedJob(job);
    setTab('shifts');
  }

  async function handleJobPosted(job: Job) {
    setSelectedJob(job);
    setTab('jobs');
    await loadAll(token);
  }

  async function handleJobCompleted() {
    setTab('jobs');
    await loadAll(token);
  }

  async function handleSignIn(t: string) {
    setGlobalBusy(true);
    try {
      await signIn(t);
      await loadAll(t);
      setTab('overview');
    } finally {
      setGlobalBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    setJobs([]);
    setDashboard(null);
    setSelectedJob(null);
    setTab('overview');
  }

  // ── loading gate ────────────────────────────────────────────────────────────
  if (!ready) {
    return (
      <View style={[s.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.screen}>
      {/* active screen */}
      <View style={{ flex: 1 }}>
        {tab === 'overview' && (
          <OverviewScreen
            token={token}
            dashboard={dashboard}
            jobs={jobs}
            loading={globalBusy}
            onPostJob={() => setTab('post')}
            onViewJobs={() => setTab('jobs')}
            onViewApplicants={openApplicants}
            onViewShifts={openShifts}
          />
        )}
        {tab === 'jobs' && (
          <JobsScreen
            token={token}
            jobs={jobs}
            loading={globalBusy}
            onRefresh={() => loadAll(token)}
            onApplicants={openApplicants}
            onShifts={openShifts}
            onPostJob={() => setTab('post')}
          />
        )}
        {tab === 'post' && (
          <PostJobScreen
            token={token}
            onJobPosted={handleJobPosted}
            onSignInRequired={() => setTab('business')}
          />
        )}
        {tab === 'applicants' && (
          <ApplicantsScreen
            token={token}
            selectedJob={selectedJob}
            onSelectJob={() => setTab('jobs')}
          />
        )}
        {tab === 'shifts' && (
          <ShiftsScreen
            token={token}
            selectedJob={selectedJob}
            onSelectJob={() => setTab('jobs')}
            onJobCompleted={handleJobCompleted}
          />
        )}
        {tab === 'records' && (
          <RecordsScreen
            token={token}
            refreshTrigger={recordsTrigger}
          />
        )}
        {tab === 'business' && (
          <BusinessScreen
            token={token}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}
      </View>

      {/* bottom nav */}
      <View style={s.navBar}>
        {TABS.map(t => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              style={s.navItem}
            >
              <Text style={[s.navGlyph, active && s.navGlyphActive]}>{t.glyph}</Text>
              <Text style={[s.navLabel, active && s.navLabelActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
