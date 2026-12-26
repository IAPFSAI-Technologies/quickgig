/**
 * QuickGig Worker App — redesigned from the prototype HTML
 * Dark surface system (#0b0d0c bg, lime #c9ff4a accent) matching the
 * definitive style reference (docs/quickgig main html.html).
 *
 * Tabs: Home · Find Work · My Applications · Shifts · History · Profile · Notifications
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  AppStateStatus,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';

import { CATEGORIES, AGREEMENT_VERSION, pricingDefaults, TIER_THRESHOLDS } from '@quickgig/shared';
import {
  api,
  ApiError,
  money,
  moneyShift,
  dateLabel,
  timeLabel,
  dateTimeLabel,
  hoursFromMinutes,
  initials,
  API,
  deleteAccount,
  type Job,
  type Assignment,
  type ApplicationRow,
  type WorkerProfile,
  type ProfilePayload,
  type ReviewsPayload,
  type WorkHistoryPayload,
  type NotificationRow,
} from '../lib/api';
import { useSession, clearToken } from '../lib/store';
import { enqueue, drain, listPending, offlineNotice, type QueuedAttendance } from '../lib/attendance-queue';
import { colors, s as ts } from '../lib/theme';
import { usePushNotifications } from '../src/hooks/usePushNotifications';

// ─── constants ────────────────────────────────────────────────────────────────

const CURRENCY = pricingDefaults.currency;

const BENGALURU_AREAS = [
  'Indiranagar', 'Koramangala', 'Whitefield', 'HSR Layout', 'Bellandur',
  'Electronic City', 'BTM Layout', 'Jayanagar', 'Banashankari', 'Rajajinagar',
  'Malleshwaram', 'Yelahanka', 'Hebbal', 'JP Nagar', 'Sarjapur Road',
  'Marathahalli', 'Bommanahalli', 'Basavanagudi', 'Vijayanagar', 'Nagarbhavi',
];

type TabId = 'home' | 'jobs' | 'applications' | 'shifts' | 'history' | 'profile' | 'notifications';

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'home',          label: 'Home',         icon: '⌂' },
  { id: 'jobs',          label: 'Find Work',     icon: '⌕' },
  { id: 'applications',  label: 'Applied',       icon: '📋' },
  { id: 'shifts',        label: 'Shifts',        icon: '▤' },
  { id: 'history',       label: 'History',       icon: '★' },
  { id: 'profile',       label: 'Profile',       icon: '◉' },
  { id: 'notifications', label: 'Updates',       icon: '🔔' },
];

// ─── types ────────────────────────────────────────────────────────────────────

interface LocalProfile extends WorkerProfile {
  skills: string[];
  languages: string[];
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function statusColor(status: string) {
  switch (status.toLowerCase()) {
    case 'pending': return { bg: '#252d1c', text: colors.lime };
    case 'shortlisted': return { bg: '#1a2d26', text: '#6ee4b4' };
    case 'assigned':
    case 'accepted': return { bg: '#1a2d26', text: '#6ee4b4' };
    case 'rejected': return { bg: '#3a1a1a', text: '#ff9e9e' };
    case 'withdrawn': return { bg: '#2a2518', text: '#d4b870' };
    default: return { bg: '#252d27', text: colors.lime };
  }
}

function tierInfo(completed: number): {
  name: string; emoji: string; next: string | null; target: number | null; progress: number;
} {
  if (completed >= TIER_THRESHOLDS.gold)
    return { name: 'Gold', emoji: '🥇', next: null, target: null, progress: 100 };
  if (completed >= TIER_THRESHOLDS.silver)
    return {
      name: 'Silver', emoji: '🥈',
      next: 'Gold', target: TIER_THRESHOLDS.gold,
      progress: Math.round(((completed - TIER_THRESHOLDS.silver) / (TIER_THRESHOLDS.gold - TIER_THRESHOLDS.silver)) * 100),
    };
  if (completed >= TIER_THRESHOLDS.bronze)
    return {
      name: 'Bronze', emoji: '🥉',
      next: 'Silver', target: TIER_THRESHOLDS.silver,
      progress: Math.round(((completed - TIER_THRESHOLDS.bronze) / (TIER_THRESHOLDS.silver - TIER_THRESHOLDS.bronze)) * 100),
    };
  return {
    name: 'Newcomer', emoji: '🌱',
    next: 'Bronze', target: TIER_THRESHOLDS.bronze,
    progress: Math.round((completed / TIER_THRESHOLDS.bronze) * 100),
  };
}

function shiftHours(job: Job): number {
  return Math.max(1, Math.round((new Date(job.endsAt).getTime() - new Date(job.startsAt).getTime()) / 3600000));
}

// ─── small atoms ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const { bg, text } = statusColor(status);
  return (
    <View style={[st.badge, { backgroundColor: bg }]}>
      <Text style={[st.badgeText, { color: text }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

function CategoryPill({ label }: { label: string }) {
  return (
    <View style={st.categoryPill}>
      <Text style={st.categoryPillText}>{label.toUpperCase()}</Text>
    </View>
  );
}

function Chip({
  label, active, onPress,
}: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[ts.chip, active && ts.chipActive]}>
      <Text style={[ts.chipText, active && ts.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function PrimaryButton({
  label, onPress, disabled,
}: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [ts.button, ts.buttonPrimary, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
    >
      <Text style={[ts.buttonText, ts.buttonTextInk]}>{label}</Text>
    </Pressable>
  );
}

function SecondaryButton({
  label, onPress, disabled,
}: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [ts.button, ts.buttonSecondary, disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
    >
      <Text style={[ts.buttonText, ts.buttonTextLime]}>{label}</Text>
    </Pressable>
  );
}

function FieldInput({
  label, value, onChange, placeholder, keyboardType, multiline, editable = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'phone-pad' | 'number-pad' | 'numeric';
  multiline?: boolean;
  editable?: boolean;
}) {
  return (
    <View style={st.field}>
      <Text style={ts.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? ''}
        placeholderTextColor={colors.mutedDim}
        style={[ts.input, multiline && { minHeight: 80, textAlignVertical: 'top' }]}
        keyboardType={keyboardType}
        multiline={multiline}
        editable={editable}
      />
    </View>
  );
}

// ─── job card ─────────────────────────────────────────────────────────────────

function JobCard({ job, onPress }: { job: Job; onPress: () => void }) {
  const hrs = shiftHours(job);
  const estEarnings = Math.round((job.hourlyRatePaise * hrs) / 100).toLocaleString('en-IN');
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [ts.card, ts.cardAccent, pressed && { opacity: 0.9 }]}
    >
      <View style={ts.cardTop}>
        <CategoryPill label={job.category} />
        <Text style={ts.pay}>{money(job.hourlyRatePaise)}</Text>
      </View>
      <Text style={ts.cardTitle}>{job.title}</Text>
      <Text style={ts.muted}>{job.locationText} · {job.city}</Text>
      <Text style={ts.muted}>{dateLabel(job.startsAt)} · {timeLabel(job.startsAt)}</Text>
      <View style={st.infoRow}>
        <Text style={st.infoTag}>⏱ {hrs}h shift</Text>
        <Text style={st.infoTag}>₹{estEarnings} est.</Text>
        <Text style={st.infoTag}>👥 {job.workersNeeded} spots</Text>
      </View>
      <Text style={ts.link}>View shift details →</Text>
    </Pressable>
  );
}

// ─── job detail sheet ─────────────────────────────────────────────────────────

function JobDetail({
  job,
  onBack,
  onApply,
  busy,
}: {
  job: Job;
  onBack: () => void;
  onApply: (j: Job) => void;
  busy: boolean;
}) {
  const hrs = shiftHours(job);
  const workerRateRs = Math.round(job.hourlyRatePaise / 100);
  const estEarnings = Math.round((job.hourlyRatePaise * hrs) / 100).toLocaleString('en-IN');

  return (
    <ScrollView contentContainerStyle={st.sheetContent}>
      <Pressable onPress={onBack} style={st.backRow}>
        <Text style={ts.link}>← Back to jobs</Text>
      </Pressable>

      <View style={ts.cardTop}>
        <CategoryPill label={job.category} />
        <Text style={ts.pay}>{money(job.hourlyRatePaise)}</Text>
      </View>
      <Text style={ts.title}>{job.title}</Text>
      <Text style={ts.subtitle}>{job.locationText}, {job.city}</Text>

      {/* key info grid */}
      <View style={ts.sheetGrid}>
        <View style={ts.sheetInfo}>
          <Text style={ts.sheetInfoLabel}>DATE</Text>
          <Text style={ts.sheetInfoValue}>{dateLabel(job.startsAt)}</Text>
        </View>
        <View style={ts.sheetInfo}>
          <Text style={ts.sheetInfoLabel}>TIME</Text>
          <Text style={ts.sheetInfoValue}>{timeLabel(job.startsAt)} – {timeLabel(job.endsAt)}</Text>
        </View>
        <View style={ts.sheetInfo}>
          <Text style={ts.sheetInfoLabel}>DURATION</Text>
          <Text style={ts.sheetInfoValue}>{hrs} hours</Text>
        </View>
        <View style={ts.sheetInfo}>
          <Text style={ts.sheetInfoLabel}>OPENINGS</Text>
          <Text style={ts.sheetInfoValue}>{job.workersNeeded} workers</Text>
        </View>
      </View>

      {/* earnings estimate */}
      <View style={st.earningsBox}>
        <Text style={st.earningsEyebrow}>ESTIMATED EARNINGS</Text>
        <Text style={st.earningsValue}>₹{estEarnings}</Text>
        <Text style={st.earningsNote}>
          ₹{workerRateRs}/hr × {hrs}h = ₹{estEarnings} {CURRENCY} (estimate, subject to approved hours)
        </Text>
        <Text style={st.earningsNote}>
          Platform fee is deducted by the business — no money collection from you.
        </Text>
      </View>

      {/* job description */}
      <View style={ts.sheetBlock}>
        <Text style={ts.sheetBlockTitle}>About this shift</Text>
        <Text style={ts.sheetBlockBody}>{job.description}</Text>
      </View>

      {/* logistics */}
      <View style={ts.sheetBlock}>
        <Text style={ts.sheetBlockTitle}>Logistics</Text>
        {job.reportingInstructions ? (
          <Text style={ts.sheetBlockBody}>📍 Reporting: {job.reportingInstructions}</Text>
        ) : null}
        {job.dressCode ? (
          <Text style={ts.sheetBlockBody}>👔 Dress code: {job.dressCode}</Text>
        ) : null}
        <Text style={ts.sheetBlockBody}>
          🍽 Meals: {job.mealsProvided ? 'Provided' : 'Not provided'}{'\n'}
          🚌 Transport: {job.transportProvided ? 'Provided' : 'Not provided'}
        </Text>
      </View>

      {/* agreement */}
      <View style={ts.sheetBlock}>
        <Text style={ts.sheetBlockTitle}>Worker Agreement ({AGREEMENT_VERSION})</Text>
        <Text style={ts.sheetBlockBody}>
          By applying, I confirm my profile information is accurate. I will report on time, follow
          venue instructions and dress code, use attendance check-in/out honestly, and notify the
          business if I cannot attend. I understand the business reviews attendance and shift
          completion before approving hours.
        </Text>
      </View>

      <PrimaryButton
        label={busy ? 'Submitting…' : 'I agree — Apply for this shift'}
        onPress={() => onApply(job)}
        disabled={busy}
      />
    </ScrollView>
  );
}

// ─── HOME screen ──────────────────────────────────────────────────────────────

function HomeScreen({
  token,
  jobs,
  assignments,
  applications,
  reviews,
  onExploreJobs,
  onJobPress,
}: {
  token: string;
  jobs: Job[];
  assignments: Assignment[];
  applications: ApplicationRow[];
  reviews: ReviewsPayload | null;
  onExploreJobs: () => void;
  onJobPress: (j: Job) => void;
}) {
  const completedShifts = reviews?.completedShifts ?? 0;
  const tier = tierInfo(completedShifts);

  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.eyebrow}>WORKER NETWORK · BENGALURU</Text>

      {/* hero */}
      <View style={ts.hero}>
        <Text style={ts.heroEyebrow}>YOUR NEXT SHIFT</Text>
        <Text style={ts.heroTitle}>
          More choice.{'\n'}Better shifts.{'\n'}On your terms.
        </Text>
        <Text style={ts.heroBody}>
          Discover verified gig opportunities near you. Clear rates, transparent shift details.
        </Text>
        <PrimaryButton label="Explore jobs →" onPress={onExploreJobs} />
      </View>

      {/* stats grid */}
      {token ? (
        <View style={ts.statGrid}>
          <View style={ts.statTile}>
            <Text style={ts.statLabel}>SHIFTS</Text>
            <Text style={[ts.statValue, ts.statValueLime]}>{assignments.length}</Text>
          </View>
          <View style={ts.statTile}>
            <Text style={ts.statLabel}>APPLIED</Text>
            <Text style={[ts.statValue, ts.statValueLime]}>{applications.length}</Text>
          </View>
          <View style={ts.statTile}>
            <Text style={ts.statLabel}>RATING</Text>
            <Text style={[ts.statValue, ts.statValueLime]}>
              {reviews?.averageRating ? reviews.averageRating.toFixed(1) : '—'}
            </Text>
          </View>
        </View>
      ) : null}

      {/* tier badge if signed in */}
      {token && completedShifts > 0 ? (
        <View style={[ts.tierBadge, { marginTop: 14 }]}>
          <Text style={ts.tierBadgeText}>{tier.emoji} {tier.name} tier · {completedShifts} shifts</Text>
        </View>
      ) : null}

      {/* category chips */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionTitle}>Categories</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[ts.chipRow, { flexWrap: 'nowrap' }]}>
          {CATEGORIES.map(c => (
            <View key={c.id} style={ts.chip}>
              <Text style={ts.chipText}>{c.name}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* latest jobs */}
      <View style={ts.sectionHead}>
        <View>
          <Text style={ts.sectionEyebrow}>LATEST OPPORTUNITIES</Text>
          <Text style={ts.sectionTitle}>Open shifts</Text>
        </View>
      </View>

      {jobs.length === 0 ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={ts.emptyIcon}>📋</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 10 }]}>No shifts yet</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>Check back soon for new opportunities.</Text>
        </View>
      ) : (
        jobs.slice(0, 4).map(j => (
          <JobCard key={j.id} job={j} onPress={() => onJobPress(j)} />
        ))
      )}

      <SecondaryButton label="See all jobs" onPress={onExploreJobs} />
    </ScrollView>
  );
}

// ─── FIND WORK screen ─────────────────────────────────────────────────────────

function FindWorkScreen({
  jobs,
  loading,
  error,
  query,
  setQuery,
  category,
  setCategory,
  selectedAreas,
  toggleArea,
  fromDate,
  setFromDate,
  toDate,
  setToDate,
  onSearch,
  onJobPress,
}: {
  jobs: Job[];
  loading: boolean;
  error: string;
  query: string;
  setQuery: (v: string) => void;
  category: string;
  setCategory: (v: string) => void;
  selectedAreas: string[];
  toggleArea: (area: string) => void;
  fromDate: string;
  setFromDate: (v: string) => void;
  toDate: string;
  setToDate: (v: string) => void;
  onSearch: () => void;
  onJobPress: (j: Job) => void;
}) {
  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.sectionEyebrow}>BENGALURU</Text>
      <Text style={ts.title}>Find your{'\n'}<Text style={ts.titleAccent}>next shift</Text></Text>

      {/* search bar */}
      <View style={st.searchBar}>
        <Text style={st.searchIcon}>⌕</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Role, skills or keyword…"
          placeholderTextColor={colors.mutedDim}
          style={st.searchInput}
          returnKeyType="search"
          onSubmitEditing={onSearch}
        />
      </View>

      {/* category filter chips */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionEyebrow}>CATEGORY</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[ts.chipRow, { flexWrap: 'nowrap' }]}>
          <Chip label="All" active={category === 'all'} onPress={() => setCategory('all')} />
          {CATEGORIES.map(c => (
            <Chip key={c.id} label={c.name} active={category === c.id} onPress={() => setCategory(c.id)} />
          ))}
        </View>
      </ScrollView>

      {/* area chips */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionEyebrow}>AREA · BENGALURU</Text>
      </View>
      <View style={ts.chipRow}>
        {BENGALURU_AREAS.map(area => (
          <Chip key={area} label={area} active={selectedAreas.includes(area)} onPress={() => toggleArea(area)} />
        ))}
      </View>

      {/* date range */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionEyebrow}>DATE RANGE</Text>
      </View>
      <View style={st.dateRow}>
        <View style={{ flex: 1 }}>
          <FieldInput label="FROM (YYYY-MM-DD)" value={fromDate} onChange={setFromDate} placeholder="2027-01-01" />
        </View>
        <View style={{ flex: 1 }}>
          <FieldInput label="TO (YYYY-MM-DD)" value={toDate} onChange={setToDate} placeholder="2027-01-31" />
        </View>
      </View>

      <SecondaryButton label="Search shifts" onPress={onSearch} />

      {/* error state */}
      {error ? (
        <View style={[ts.notice, ts.noticeErr]}>
          <Text style={ts.noticeErrText}>{error}</Text>
        </View>
      ) : null}

      {/* loading state */}
      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 24 }}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : null}

      {/* results */}
      {!loading && !error && (
        <View style={ts.sectionHead}>
          <Text style={ts.sectionTitle}>{jobs.length} shift{jobs.length !== 1 ? 's' : ''} found</Text>
        </View>
      )}

      {!loading && jobs.length === 0 && !error ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={ts.emptyIcon}>🔍</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 10 }]}>No matching shifts</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>
            Try another area, category or date range.
          </Text>
        </View>
      ) : (
        jobs.map(j => <JobCard key={j.id} job={j} onPress={() => onJobPress(j)} />)
      )}
    </ScrollView>
  );
}

// ─── APPLICATIONS screen ──────────────────────────────────────────────────────

function ApplicationsScreen({
  applications,
  loading,
  error,
}: {
  applications: ApplicationRow[];
  loading: boolean;
  error: string;
}) {
  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.sectionEyebrow}>TRACK</Text>
      <Text style={ts.title}>My <Text style={ts.titleAccent}>Applications</Text></Text>
      <Text style={ts.subtitle}>All your job applications and their current status.</Text>

      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : error ? (
        <View style={[ts.notice, ts.noticeErr]}>
          <Text style={ts.noticeErrText}>{error}</Text>
        </View>
      ) : applications.length === 0 ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 32 }]}>
          <Text style={ts.emptyIcon}>📝</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 12 }]}>No applications yet</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>
            Browse jobs and apply to see your applications here.
          </Text>
        </View>
      ) : (
        applications.map(row => (
          <View key={row.application.id} style={ts.card}>
            <View style={ts.cardTop}>
              <CategoryPill label={row.job.category} />
              <StatusBadge status={row.application.status} />
            </View>
            <Text style={ts.cardTitle}>{row.job.title}</Text>
            <Text style={ts.muted}>{row.job.locationText} · {row.job.city}</Text>
            <Text style={ts.muted}>{dateLabel(row.job.startsAt)} · {timeLabel(row.job.startsAt)}</Text>
            <Text style={ts.pay}>{money(row.job.hourlyRatePaise)}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ─── SHIFTS screen ────────────────────────────────────────────────────────────

function ShiftsScreen({
  assignments,
  pendingQueue,
  loading,
  error,
  onCheckIn,
  onCheckOut,
  busy,
}: {
  assignments: Assignment[];
  pendingQueue: QueuedAttendance[];
  loading: boolean;
  error: string;
  onCheckIn: (a: Assignment) => void;
  onCheckOut: (a: Assignment) => void;
  busy: boolean;
}) {
  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.sectionEyebrow}>ASSIGNED</Text>
      <Text style={ts.title}>My <Text style={ts.titleAccent}>Shifts</Text></Text>

      {pendingQueue.length > 0 ? (
        <View style={[ts.notice, ts.noticeOk]}>
          <Text style={ts.queueBadge}>📤 {pendingQueue.length} attendance record{pendingQueue.length !== 1 ? 's' : ''} queued for upload</Text>
          <Text style={ts.noticeOkText}>They will be submitted automatically when you&apos;re back online.</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : error ? (
        <View style={[ts.notice, ts.noticeErr]}>
          <Text style={ts.noticeErrText}>{error}</Text>
        </View>
      ) : assignments.length === 0 ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 32 }]}>
          <Text style={ts.emptyIcon}>📅</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 12 }]}>No assigned shifts yet</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>
            Apply to a job and check here when a business selects you.
          </Text>
        </View>
      ) : (
        assignments.map(a => {
          const checkedIn = !!a.attendance?.checkInAt;
          const checkedOut = !!a.attendance?.checkOutAt;
          const hrs = shiftHours(a.job);
          const estEarnings = Math.round((a.job.hourlyRatePaise * hrs) / 100).toLocaleString('en-IN');

          return (
            <View key={a.assignment.id} style={ts.card}>
              <View style={ts.cardTop}>
                <CategoryPill label={a.job.category} />
                <StatusBadge status={a.assignment.status} />
              </View>
              <Text style={ts.cardTitle}>{a.job.title}</Text>
              <Text style={ts.muted}>{a.job.locationText} · {a.job.city}</Text>
              <Text style={ts.muted}>{dateLabel(a.job.startsAt)} · {timeLabel(a.job.startsAt)}</Text>
              <Text style={ts.pay}>{money(a.job.hourlyRatePaise)} · ₹{estEarnings} est. for {hrs}h</Text>

              <View style={ts.attendanceWrap}>
                <Text style={ts.attendanceEyebrow}>ATTENDANCE</Text>
                <Text style={ts.attendanceTitle}>{a.job.title}</Text>

                <View style={ts.attendanceRecord}>
                  <View style={ts.attendanceRow}>
                    <Text style={ts.attendanceRowLabel}>Check-in</Text>
                    <Text style={ts.attendanceRowValue}>
                      {checkedIn ? dateTimeLabel(a.attendance!.checkInAt!) : 'Not recorded'}
                    </Text>
                  </View>
                  <View style={ts.attendanceRow}>
                    <Text style={ts.attendanceRowLabel}>Check-out</Text>
                    <Text style={ts.attendanceRowValue}>
                      {checkedOut ? dateTimeLabel(a.attendance!.checkOutAt!) : 'Not recorded'}
                    </Text>
                  </View>
                  {a.attendance?.approvedMinutes ? (
                    <View style={ts.attendanceRow}>
                      <Text style={ts.attendanceRowLabel}>Approved hours</Text>
                      <Text style={[ts.attendanceRowValue, { color: colors.lime }]}>
                        {hoursFromMinutes(a.attendance.approvedMinutes)}h ✓
                      </Text>
                    </View>
                  ) : null}
                </View>

                {!checkedIn ? (
                  <PrimaryButton
                    label={busy ? 'Processing…' : 'Capture arrival photo & Check in'}
                    onPress={() => onCheckIn(a)}
                    disabled={busy}
                  />
                ) : !checkedOut ? (
                  <SecondaryButton
                    label={busy ? 'Processing…' : 'Capture departure photo & Check out'}
                    onPress={() => onCheckOut(a)}
                    disabled={busy}
                  />
                ) : (
                  <View style={[ts.notice, ts.noticeOk]}>
                    <Text style={ts.noticeOkText}>
                      {a.attendance?.approvedMinutes
                        ? `✓ Approved — ${hoursFromMinutes(a.attendance.approvedMinutes)}h`
                        : '✓ Attendance submitted · Awaiting business approval'}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

// ─── HISTORY screen ───────────────────────────────────────────────────────────

function HistoryScreen({
  workHistory,
  reviews,
  loading,
  error,
}: {
  workHistory: WorkHistoryPayload;
  reviews: ReviewsPayload | null;
  loading: boolean;
  error: string;
}) {
  const completedShifts = reviews?.completedShifts ?? 0;
  const tier = tierInfo(completedShifts);
  const nextTarget = tier.target ?? (TIER_THRESHOLDS.bronze);

  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.sectionEyebrow}>VERIFIED</Text>
      <Text style={ts.title}>Work <Text style={ts.titleAccent}>Passport</Text></Text>
      <Text style={ts.subtitle}>
        A portable record of completed shifts and business-approved hours. No wallet or payment tracking.
      </Text>

      {/* tier badge */}
      <View style={ts.tierBadge}>
        <Text style={ts.tierBadgeText}>{tier.emoji} {tier.name} · {completedShifts} completed shifts</Text>
      </View>

      {/* progress bar to next tier */}
      {tier.next ? (
        <View style={{ marginTop: 14 }}>
          <Text style={[ts.muted, { marginBottom: 6 }]}>
            Next tier: {tier.next} ({tier.target} shifts) · {tier.progress}% progress
          </Text>
          <View style={ts.progressTrack}>
            <View style={[ts.progressFill, { width: `${tier.progress}%` as `${number}%` }]} />
          </View>
        </View>
      ) : null}

      {/* tier reference row */}
      <View style={ts.tierRow}>
        <View style={ts.tierTile}>
          <Text style={ts.tierTileEmoji}>🌱</Text>
          <Text style={ts.tierTileName}>Newcomer</Text>
          <Text style={ts.tierTileJobs}>0 shifts</Text>
        </View>
        <View style={[ts.tierTile, completedShifts >= TIER_THRESHOLDS.bronze && { borderColor: colors.lime }]}>
          <Text style={ts.tierTileEmoji}>🥉</Text>
          <Text style={ts.tierTileName}>Bronze</Text>
          <Text style={ts.tierTileJobs}>{TIER_THRESHOLDS.bronze} shifts</Text>
        </View>
        <View style={[ts.tierTile, completedShifts >= TIER_THRESHOLDS.silver && { borderColor: colors.lime }]}>
          <Text style={ts.tierTileEmoji}>🥈</Text>
          <Text style={ts.tierTileName}>Silver</Text>
          <Text style={ts.tierTileJobs}>{TIER_THRESHOLDS.silver} shifts</Text>
        </View>
        <View style={[ts.tierTile, completedShifts >= TIER_THRESHOLDS.gold && { borderColor: colors.lime }]}>
          <Text style={ts.tierTileEmoji}>🥇</Text>
          <Text style={ts.tierTileName}>Gold</Text>
          <Text style={ts.tierTileJobs}>{TIER_THRESHOLDS.gold} shifts</Text>
        </View>
      </View>

      {/* stats */}
      <View style={ts.statGrid}>
        <View style={ts.statTile}>
          <Text style={ts.statLabel}>VERIFIED SHIFTS</Text>
          <Text style={[ts.statValue, ts.statValueLime]}>{workHistory.verifiedCompleted}</Text>
        </View>
        <View style={ts.statTile}>
          <Text style={ts.statLabel}>APPROVED HRS</Text>
          <Text style={[ts.statValue, ts.statValueLime]}>
            {hoursFromMinutes(workHistory.totalApprovedMinutes)}
          </Text>
        </View>
        <View style={ts.statTile}>
          <Text style={ts.statLabel}>RATING</Text>
          <Text style={[ts.statValue, ts.statValueLime]}>
            {reviews?.averageRating ? reviews.averageRating.toFixed(1) : '—'}
          </Text>
        </View>
      </View>

      {/* work records */}
      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : error ? (
        <View style={[ts.notice, ts.noticeErr]}>
          <Text style={ts.noticeErrText}>{error}</Text>
        </View>
      ) : workHistory.records.length === 0 ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 32 }]}>
          <Text style={ts.emptyIcon}>📜</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 12 }]}>Your work record starts here</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>
            After you complete a shift and the business approves your attendance, the verified record
            will appear here.
          </Text>
        </View>
      ) : (
        workHistory.records.map(r => (
          <View key={r.assignment.id} style={ts.card}>
            <CategoryPill label={r.job.category} />
            <Text style={ts.cardTitle}>{r.job.title}</Text>
            <Text style={ts.muted}>{r.job.locationText} · {r.job.city}</Text>
            <Text style={ts.muted}>{dateLabel(r.job.startsAt)} – {dateLabel(r.job.endsAt)}</Text>
            <Text style={[ts.muted, { color: colors.lime, marginTop: 8 }]}>
              ✓ Completed · {hoursFromMinutes(r.attendance?.approvedMinutes)} approved hours
            </Text>
            {r.review ? (
              <View style={{ marginTop: 10 }}>
                <Text style={ts.body}>
                  {'★'.repeat(r.review.rating)}{'☆'.repeat(5 - r.review.rating)}
                  {r.review.comment ? ' · ' + r.review.comment : ''}
                </Text>
                {r.review.tags?.length ? (
                  <View style={ts.tagRow}>
                    {r.review.tags.map(tag => (
                      <View key={tag} style={ts.tag}>
                        <Text style={{ color: '#c9d5c4', fontSize: 10, fontWeight: '700' }}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

// ─── PROFILE screen ───────────────────────────────────────────────────────────

function ProfileScreen({
  token,
  profile,
  setProfile,
  serviceAreasText,
  setServiceAreasText,
  availabilityDate,
  setAvailabilityDate,
  availabilityStart,
  setAvailabilityStart,
  availabilityEnd,
  setAvailabilityEnd,
  reviews,
  onSave,
  onSignIn,
  onSignOut,
  onRequestOtp,
  phone,
  setPhone,
  otp,
  setOtp,
  otpSent,
  busy,
}: {
  token: string;
  profile: LocalProfile;
  setProfile: (p: LocalProfile) => void;
  serviceAreasText: string;
  setServiceAreasText: (v: string) => void;
  availabilityDate: string;
  setAvailabilityDate: (v: string) => void;
  availabilityStart: string;
  setAvailabilityStart: (v: string) => void;
  availabilityEnd: string;
  setAvailabilityEnd: (v: string) => void;
  reviews: ReviewsPayload | null;
  onSave: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onRequestOtp: () => void;
  phone: string;
  setPhone: (v: string) => void;
  otp: string;
  setOtp: (v: string) => void;
  otpSent: boolean;
  busy: boolean;
}) {
  const completedShifts = reviews?.completedShifts ?? 0;
  const tier = tierInfo(completedShifts);

  if (!token) {
    return (
      <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
        <Text style={ts.eyebrow}>WORKER SIGN IN</Text>
        <Text style={ts.title}>Welcome to{'\n'}<Text style={ts.titleAccent}>QuickGig</Text></Text>
        <Text style={ts.subtitle}>Sign in with your phone number to apply for jobs and manage your shifts.</Text>

        <View style={ts.card}>
          <FieldInput
            label="PHONE NUMBER"
            value={phone}
            onChange={setPhone}
            placeholder="+91XXXXXXXXXX"
            keyboardType="phone-pad"
          />

          {!otpSent ? (
            <PrimaryButton
              label={busy ? 'Sending OTP…' : 'Send OTP'}
              onPress={onRequestOtp}
              disabled={busy}
            />
          ) : (
            <>
              <FieldInput
                label="6-DIGIT OTP"
                value={otp}
                onChange={setOtp}
                placeholder="000000"
                keyboardType="number-pad"
              />
              <PrimaryButton
                label={busy ? 'Verifying…' : 'Verify & Continue'}
                onPress={onSignIn}
                disabled={busy}
              />
              <SecondaryButton
                label="Resend OTP"
                onPress={onRequestOtp}
                disabled={busy}
              />
            </>
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.eyebrow}>YOUR PROFILE</Text>

      {/* avatar + name */}
      <View style={ts.profileTop}>
        <View style={ts.avatar}>
          <Text style={ts.avatarText}>{initials(profile.fullName)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={ts.profileName}>{profile.fullName || 'Worker'}</Text>
          <Text style={ts.muted}>{profile.headline || 'QuickGig Worker'}</Text>
        </View>
      </View>

      {/* tier */}
      <View style={ts.tierBadge}>
        <Text style={ts.tierBadgeText}>{tier.emoji} {tier.name} · {completedShifts} shifts</Text>
      </View>

      {/* availability toggle */}
      <Pressable
        onPress={() => setProfile({ ...profile, isAvailable: !profile.isAvailable })}
        style={[ts.toggle, profile.isAvailable && { borderColor: colors.lime, backgroundColor: '#1a2814' }]}
      >
        <Text style={ts.toggleText}>
          {profile.isAvailable ? '✓ Available for work' : 'Mark yourself available for work'}
        </Text>
      </Pressable>

      {/* personal info */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionTitle}>Personal info</Text>
      </View>
      <View style={ts.card}>
        <FieldInput
          label="FULL NAME"
          value={profile.fullName ?? ''}
          onChange={v => setProfile({ ...profile, fullName: v })}
          placeholder="Your name"
        />
        <FieldInput
          label="PROFESSIONAL HEADLINE"
          value={profile.headline ?? ''}
          onChange={v => setProfile({ ...profile, headline: v })}
          placeholder="e.g. Event crew / Store assistant"
        />
        <FieldInput
          label="SKILLS (comma separated)"
          value={Array.isArray(profile.skills) ? profile.skills.join(', ') : profile.skills ?? ''}
          onChange={v => setProfile({ ...profile, skills: v.split(',').map(x => x.trim()).filter(Boolean) })}
          placeholder="Hospitality, customer service"
        />
        <FieldInput
          label="LANGUAGES"
          value={Array.isArray(profile.languages) ? profile.languages.join(', ') : profile.languages ?? ''}
          onChange={v => setProfile({ ...profile, languages: v.split(',').map(x => x.trim()).filter(Boolean) })}
          placeholder="Hindi, Kannada, English"
        />
        <FieldInput
          label="EXPERIENCE (years)"
          value={String(profile.experienceYears ?? 0)}
          onChange={v => setProfile({ ...profile, experienceYears: Number(v) || 0 })}
          keyboardType="number-pad"
        />
      </View>

      {/* work areas */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionTitle}>Preferred work areas</Text>
      </View>
      <View style={ts.card}>
        <FieldInput
          label="SERVICE AREAS (comma separated)"
          value={serviceAreasText}
          onChange={setServiceAreasText}
          placeholder="Indiranagar, Koramangala, Whitefield"
        />
      </View>

      {/* availability */}
      <View style={ts.sectionHead}>
        <Text style={ts.sectionTitle}>Availability</Text>
      </View>
      <View style={ts.card}>
        <FieldInput
          label="AVAILABLE DATE (YYYY-MM-DD)"
          value={availabilityDate}
          onChange={setAvailabilityDate}
          placeholder="2027-01-05"
        />
        <View style={st.dateRow}>
          <View style={{ flex: 1 }}>
            <FieldInput
              label="FROM (HH:MM)"
              value={availabilityStart}
              onChange={setAvailabilityStart}
              placeholder="09:00"
            />
          </View>
          <View style={{ flex: 1 }}>
            <FieldInput
              label="UNTIL (HH:MM)"
              value={availabilityEnd}
              onChange={setAvailabilityEnd}
              placeholder="17:00"
            />
          </View>
        </View>
      </View>

      <PrimaryButton label={busy ? 'Saving…' : 'Save profile & availability'} onPress={onSave} disabled={busy} />

      {/* reviews */}
      {reviews && reviews.total > 0 ? (
        <>
          <View style={ts.sectionHead}>
            <Text style={ts.sectionTitle}>Business reviews</Text>
          </View>
          <View style={ts.card}>
            <Text style={ts.cardTitle}>
              {'★'.repeat(Math.round(reviews.averageRating ?? 0))} {(reviews.averageRating ?? 0).toFixed(1)} / 5
            </Text>
            <Text style={ts.muted}>{reviews.total} review{reviews.total !== 1 ? 's' : ''}</Text>
            {reviews.reviews.slice(0, 5).map(r => (
              <View key={r.id} style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: colors.lineSoft, paddingTop: 10 }}>
                <Text style={ts.body}>{'★'.repeat(r.rating)} {r.comment}</Text>
                {r.tags?.length ? (
                  <View style={ts.tagRow}>
                    {r.tags.map(tag => (
                      <View key={tag} style={ts.tag}>
                        <Text style={{ color: '#c9d5c4', fontSize: 10, fontWeight: '700' }}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </>
      ) : null}

      <SecondaryButton label="Sign out" onPress={onSignOut} />

      {/* ── account & legal ─────────────────────────────────── */}
      <View style={{ marginTop: 24, gap: 12 }}>
        <Pressable
          onPress={() => {
            Alert.alert(
              'Delete Account',
              'This will permanently delete your account. Are you sure?',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await deleteAccount(token!);
                      await clearToken();
                    } catch(e) {
                      Alert.alert('Error', 'Could not delete account');
                    }
                  },
                },
              ],
            );
          }}
        >
          <Text style={{ color: '#ff4444', textAlign: 'center', fontSize: 14, fontWeight: '600', paddingVertical: 10 }}>
            Delete My Account
          </Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL('https://quickgig.in/privacy')}>
          <Text style={{ color: colors.mutedDim, textAlign: 'center', fontSize: 13, paddingVertical: 6 }}>
            Privacy Policy
          </Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL('https://quickgig.in/terms')}>
          <Text style={{ color: colors.mutedDim, textAlign: 'center', fontSize: 13, paddingVertical: 6 }}>
            Terms &amp; Conditions
          </Text>
        </Pressable>
        <Text style={{ color: colors.mutedDim, textAlign: 'center', fontSize: 11, paddingHorizontal: 24, paddingVertical: 8, lineHeight: 16 }}>
          QuickGig uses your location and camera only during shift check-in and check-out to verify attendance at the assigned venue. No continuous background tracking.
        </Text>
      </View>
    </ScrollView>
  );
}

// ─── NOTIFICATIONS screen ─────────────────────────────────────────────────────

function NotificationsScreen({
  notifications,
  loading,
  error,
  onMarkRead,
}: {
  notifications: NotificationRow[];
  loading: boolean;
  error: string;
  onMarkRead: (id: string) => void;
}) {
  const unread = notifications.filter(n => !n.readAt).length;

  return (
    <ScrollView contentContainerStyle={[ts.content, st.tabContent]}>
      <Text style={ts.sectionEyebrow}>IN-APP</Text>
      <Text style={ts.title}>
        Updates{unread > 0 ? (
          <Text style={ts.titleAccent}> ({unread})</Text>
        ) : null}
      </Text>

      {loading ? (
        <View style={{ alignItems: 'center', paddingVertical: 32 }}>
          <ActivityIndicator color={colors.lime} />
        </View>
      ) : error ? (
        <View style={[ts.notice, ts.noticeErr]}>
          <Text style={ts.noticeErrText}>{error}</Text>
        </View>
      ) : notifications.length === 0 ? (
        <View style={[ts.card, { alignItems: 'center', paddingVertical: 32 }]}>
          <Text style={ts.emptyIcon}>🔔</Text>
          <Text style={[ts.cardTitle, { textAlign: 'center', marginTop: 12 }]}>You&apos;re all caught up</Text>
          <Text style={[ts.body, { textAlign: 'center' }]}>No new updates right now.</Text>
        </View>
      ) : (
        notifications.map(n => (
          <Pressable
            key={n.id}
            onPress={() => onMarkRead(n.id)}
            style={[ts.card, !n.readAt && { borderColor: 'rgba(201,255,74,.4)' }]}
          >
            {!n.readAt ? (
              <View style={st.unreadDot} />
            ) : null}
            <Text style={ts.cardTitle}>{n.title}</Text>
            <Text style={ts.body}>{n.body}</Text>
            <Text style={ts.muted}>{dateTimeLabel(n.createdAt)}</Text>
            {!n.readAt ? (
              <Text style={[ts.link, { fontSize: 11 }]}>Tap to mark as read</Text>
            ) : null}
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

// ─── NAV BAR ──────────────────────────────────────────────────────────────────

function NavBar({
  active,
  onPress,
  unreadNotifications,
  pendingQueueCount,
}: {
  active: TabId;
  onPress: (tab: TabId) => void;
  unreadNotifications: number;
  pendingQueueCount: number;
}) {
  return (
    <View style={ts.navBar}>
      {TABS.map(tab => {
        const isActive = tab.id === active;
        const badge =
          tab.id === 'notifications' && unreadNotifications > 0
            ? unreadNotifications
            : tab.id === 'shifts' && pendingQueueCount > 0
            ? pendingQueueCount
            : 0;
        return (
          <Pressable
            key={tab.id}
            onPress={() => onPress(tab.id)}
            style={[ts.navItem, isActive && ts.navItemActive]}
          >
            <Text style={[ts.navGlyph, isActive && ts.navGlyphActive]}>{tab.icon}</Text>
            {badge > 0 ? (
              <View style={st.navBadge}>
                <Text style={st.navBadgeText}>{badge > 9 ? '9+' : badge}</Text>
              </View>
            ) : null}
            <Text style={[ts.navLabel, isActive && ts.navLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ─── ROOT ─────────────────────────────────────────────────────────────────────

export default function WorkerApp() {
  const { token, ready, signIn, signOut } = useSession();

  // Wire push notifications — registers/deregisters token with the backend when auth state changes
  usePushNotifications(API, token);

  const [tab, setTab] = useState<TabId>('home');
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  // auth state
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);

  // data
  const [jobs, setJobs] = useState<Job[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [applications, setApplications] = useState<ApplicationRow[]>([]);
  const [reviews, setReviews] = useState<ReviewsPayload | null>(null);
  const [workHistory, setWorkHistory] = useState<WorkHistoryPayload>({
    records: [], totalCompleted: 0, verifiedCompleted: 0, totalApprovedMinutes: 0,
  });
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [profile, setProfile] = useState<LocalProfile>({
    userId: '',
    fullName: '',
    headline: '',
    bio: '',
    skills: [],
    languages: [],
    city: 'Bengaluru',
    experienceYears: 0,
    isAvailable: true,
  });
  const [serviceAreasText, setServiceAreasText] = useState('');
  const [availabilityDate, setAvailabilityDate] = useState('');
  const [availabilityStart, setAvailabilityStart] = useState('09:00');
  const [availabilityEnd, setAvailabilityEnd] = useState('17:00');

  // find work filters
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // loading / error per data source
  const [jobsLoading, setJobsLoading] = useState(false);
  const [jobsError, setJobsError] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userError, setUserError] = useState('');

  // offline queue
  const [pendingQueue, setPendingQueue] = useState<QueuedAttendance[]>([]);

  // foreground AppState
  const appState = useRef<AppStateStatus>(
    (AppState.currentState ?? 'active') as AppStateStatus,
  );

  // ── data fetching ──────────────────────────────────────────────────────────

  const fetchJobs = useCallback(async (tok?: string) => {
    setJobsLoading(true);
    setJobsError('');
    try {
      const areasParam = selectedAreas.join(',');
      const url =
        '/v1/jobs?city=Bengaluru' +
        (areasParam ? '&areas=' + encodeURIComponent(areasParam) : '') +
        (query ? '&q=' + encodeURIComponent(query) : '') +
        (category && category !== 'all' ? '&category=' + encodeURIComponent(category) : '') +
        (fromDate ? '&from=' + encodeURIComponent(fromDate) : '') +
        (toDate ? '&to=' + encodeURIComponent(toDate) : '');
      const data = await api<Job[]>(url, tok);
      setJobs(data);
    } catch (err) {
      setJobsError(err instanceof Error ? err.message : 'Could not load jobs');
    } finally {
      setJobsLoading(false);
    }
  }, [query, category, selectedAreas, fromDate, toDate]);

  const fetchUserData = useCallback(async (tok: string) => {
    if (!tok) return;
    setUserLoading(true);
    setUserError('');
    try {
      const [profilePayload, assignData, appData, notifData, reviewData, histData] =
        await Promise.all([
          api<ProfilePayload>('/v1/me/profile', tok),
          api<Assignment[]>('/v1/me/assignments', tok),
          api<ApplicationRow[]>('/v1/me/applications', tok),
          api<NotificationRow[]>('/v1/me/notifications', tok),
          api<ReviewsPayload>('/v1/me/reviews', tok),
          api<WorkHistoryPayload>('/v1/me/work-history', tok),
        ]);

      const p = profilePayload.profile;
      setProfile({
        userId: p?.userId ?? '',
        fullName: p?.fullName ?? '',
        headline: p?.headline ?? '',
        bio: p?.bio ?? '',
        skills: p?.skills ?? [],
        languages: p?.languages ?? [],
        city: p?.city ?? 'Bengaluru',
        experienceYears: p?.experienceYears ?? 0,
        verificationStatus: p?.verificationStatus,
        isAvailable: p?.isAvailable ?? true,
      });
      setServiceAreasText((profilePayload.serviceAreas ?? []).map(a => a.areaName).join(', '));
      if (profilePayload.availability?.[0]) {
        const slot = profilePayload.availability[0];
        setAvailabilityDate(slot.availableDate);
        setAvailabilityStart(slot.startTime);
        setAvailabilityEnd(slot.endTime);
      }
      setAssignments(assignData);
      setApplications(appData);
      setNotifications(notifData);
      setReviews(reviewData);
      setWorkHistory(histData);
    } catch (err) {
      setUserError(err instanceof Error ? err.message : 'Could not load profile data');
    } finally {
      setUserLoading(false);
    }
  }, []);

  const refreshQueue = useCallback(async () => {
    const q = await listPending();
    setPendingQueue(q);
  }, []);

  // ── drain queue on foreground ──────────────────────────────────────────────

  const drainQueue = useCallback(async (tok: string) => {
    if (!tok) return;
    const outcome = await drain(tok);
    if (outcome.submitted > 0) {
      await refreshQueue();
      await fetchUserData(tok);
    } else {
      await refreshQueue();
    }
  }, [fetchUserData, refreshQueue]);

  // ── initial boot ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (!ready) return;
    fetchJobs(token || undefined);
    if (token) {
      fetchUserData(token);
      drainQueue(token);
    }
    refreshQueue();
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── foreground drain ──────────────────────────────────────────────────────

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      const prev = appState.current;
      appState.current = next;
      if (next === 'active' && prev !== 'active' && token) {
        drainQueue(token);
      }
    });
    return () => sub.remove();
  }, [token, drainQueue]);

  // ── tab change refresh ────────────────────────────────────────────────────

  useEffect(() => {
    if (!ready || !token) return;
    fetchUserData(token);
    drainQueue(token);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── auth ──────────────────────────────────────────────────────────────────

  async function handleRequestOtp() {
    setBusy(true);
    try {
      await api('/v1/auth/otp/request', undefined, {
        method: 'POST',
        body: JSON.stringify({ phone, role: 'worker' }),
      });
      setOtpSent(true);
      Alert.alert('OTP sent', 'Enter the 6-digit code sent to your phone.');
    } catch (err) {
      Alert.alert('Could not send OTP', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignIn() {
    setBusy(true);
    try {
      const result = await api<{ token: string }>('/v1/auth/otp/verify', undefined, {
        method: 'POST',
        body: JSON.stringify({ phone, code: otp, role: 'worker' }),
      });
      await signIn(result.token);
      setOtp('');
      setOtpSent(false);
      setTab('home');
      await fetchUserData(result.token);
    } catch (err) {
      Alert.alert('Sign in failed', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut();
    setAssignments([]);
    setApplications([]);
    setNotifications([]);
    setReviews(null);
    setWorkHistory({ records: [], totalCompleted: 0, verifiedCompleted: 0, totalApprovedMinutes: 0 });
    setTab('home');
  }

  // ── apply ─────────────────────────────────────────────────────────────────

  async function handleApply(job: Job) {
    if (!token) {
      setSelectedJob(null);
      setTab('profile');
      Alert.alert('Sign in required', 'Sign in before applying.');
      return;
    }
    setBusy(true);
    try {
      await api('/v1/jobs/' + job.id + '/agreement', token, {
        method: 'POST',
        body: JSON.stringify({ accepted: true, agreementVersion: AGREEMENT_VERSION }),
      });
      await api('/v1/jobs/' + job.id + '/apply', token, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      Alert.alert('Applied!', 'Your agreement and application have been recorded.');
      setSelectedJob(null);
      setTab('applications');
      await fetchUserData(token);
    } catch (err) {
      Alert.alert('Could not apply', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  // ── attendance ────────────────────────────────────────────────────────────

  async function handleAttendance(shift: Assignment, kind: 'check-in' | 'check-out') {
    if (!token) return;
    setBusy(true);
    try {
      const permResult = await Location.requestForegroundPermissionsAsync();
      if (!permResult.granted) {
        throw new Error('Location permission is needed to verify the shift venue.');
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      if (position.coords.accuracy && position.coords.accuracy > 100) {
        throw new Error('GPS accuracy is too low. Move to an open area and retry.');
      }
      const photo = await ImagePicker.launchCameraAsync({
        mediaTypes: 'images',
        quality: 0.75,
      });
      if (photo.canceled || !photo.assets?.[0]) {
        setBusy(false);
        return;
      }
      const asset = photo.assets[0];
      const form = new FormData();
      form.append('file', {
        uri: asset.uri,
        name: asset.fileName ?? 'attendance.jpg',
        type: asset.mimeType ?? 'image/jpeg',
      } as unknown as Blob);

      let photoKey = '';
      try {
        const uploaded = await api<{ photoKey: string }>(
          '/v1/assignments/' + shift.assignment.id + '/attendance-photo',
          token,
          { method: 'POST', body: form },
        );
        photoKey = uploaded.photoKey;
      } catch {
        // Photo upload failed — queue without photoKey; server will accept when retried online
        photoKey = '';
      }

      const entry: QueuedAttendance = {
        assignmentId: shift.assignment.id,
        jobId: shift.job.id,
        kind,
        photoKey,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyM: position.coords.accuracy ?? 999,
        capturedAt: Date.now(),
        queuedAt: Date.now(),
      };

      try {
        await api(
          '/v1/assignments/' + shift.assignment.id + '/' + kind,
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
          { 'Idempotency-Key': 'attendance-' + shift.assignment.id + '-' + kind },
        );
        Alert.alert(
          kind === 'check-in' ? 'Checked in ✓' : 'Checked out ✓',
          kind === 'check-in' ? 'Your arrival evidence has been recorded.' : 'Your departure evidence has been recorded.',
        );
        await fetchUserData(token);
      } catch (submitErr) {
        if (
          submitErr instanceof ApiError &&
          (submitErr.code === 'ALREADY_CHECKED_IN' || submitErr.code === 'ALREADY_CHECKED_OUT')
        ) {
          Alert.alert('Already recorded', 'Your attendance was already recorded.');
        } else {
          // Network failed — enqueue for retry
          await enqueue(entry);
          await refreshQueue();
          Alert.alert('Saved offline', offlineNotice(kind));
        }
      }
    } catch (err) {
      Alert.alert('Attendance failed', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  // ── save profile ──────────────────────────────────────────────────────────

  async function handleSaveProfile() {
    if (!token) return;
    setBusy(true);
    try {
      await api('/v1/me/profile', token, {
        method: 'PUT',
        body: JSON.stringify({
          ...profile,
          skills: profile.skills,
          languages: profile.languages,
        }),
      });
      await api('/v1/me/service-areas', token, {
        method: 'PUT',
        body: JSON.stringify({
          areas: serviceAreasText
            .split(',')
            .map(x => x.trim())
            .filter(Boolean)
            .map(areaName => ({ areaName, city: profile.city ?? 'Bengaluru' })),
        }),
      });
      if (availabilityDate) {
        await api('/v1/me/availability', token, {
          method: 'PUT',
          body: JSON.stringify({
            slots: [{ availableDate: availabilityDate, startTime: availabilityStart, endTime: availabilityEnd, isAvailable: true }],
          }),
        });
      }
      Alert.alert('Saved', 'Your profile and availability have been updated.');
      await fetchUserData(token);
    } catch (err) {
      Alert.alert('Save failed', err instanceof Error ? err.message : 'Try again');
    } finally {
      setBusy(false);
    }
  }

  // ── mark notification read ────────────────────────────────────────────────

  async function handleMarkRead(id: string) {
    if (!token) return;
    try {
      await api('/v1/me/notifications/' + id + '/read', token, { method: 'POST', body: JSON.stringify({}) });
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
    } catch {
      // best effort
    }
  }

  // ── area toggle ───────────────────────────────────────────────────────────

  function toggleArea(area: string) {
    setSelectedAreas(prev =>
      prev.includes(area) ? prev.filter(a => a !== area) : [...prev, area],
    );
  }

  // ── render ────────────────────────────────────────────────────────────────

  if (!ready) {
    return (
      <View style={[ts.screen, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.lime} size="large" />
      </View>
    );
  }

  const unreadNotifications = notifications.filter(n => !n.readAt).length;

  return (
    <SafeAreaView style={ts.screen}>
      {/* app header */}
      <View style={st.header}>
        <View style={st.brandRow}>
          <View style={st.brandMark}>
            <Text style={st.brandMarkText}>QG</Text>
          </View>
          <Text style={ts.brand}>Quick<Text style={ts.brandDot}>Gig</Text></Text>
        </View>
        <View style={ts.headerPill}>
          <Text style={ts.headerPillText}>BENGALURU</Text>
        </View>
      </View>

      {/* job detail overlay */}
      {selectedJob ? (
        <JobDetail
          job={selectedJob}
          onBack={() => setSelectedJob(null)}
          onApply={handleApply}
          busy={busy}
        />
      ) : (
        <>
          {tab === 'home' && (
            <HomeScreen
              token={token}
              jobs={jobs}
              assignments={assignments}
              applications={applications}
              reviews={reviews}
              onExploreJobs={() => setTab('jobs')}
              onJobPress={j => { setSelectedJob(j); }}
            />
          )}

          {tab === 'jobs' && (
            <FindWorkScreen
              jobs={jobs}
              loading={jobsLoading}
              error={jobsError}
              query={query}
              setQuery={setQuery}
              category={category}
              setCategory={setCategory}
              selectedAreas={selectedAreas}
              toggleArea={toggleArea}
              fromDate={fromDate}
              setFromDate={setFromDate}
              toDate={toDate}
              setToDate={setToDate}
              onSearch={() => fetchJobs(token || undefined)}
              onJobPress={j => { setSelectedJob(j); }}
            />
          )}

          {tab === 'applications' && (
            <ApplicationsScreen
              applications={applications}
              loading={userLoading}
              error={userError}
            />
          )}

          {tab === 'shifts' && (
            <ShiftsScreen
              assignments={assignments}
              pendingQueue={pendingQueue}
              loading={userLoading}
              error={userError}
              onCheckIn={a => handleAttendance(a, 'check-in')}
              onCheckOut={a => handleAttendance(a, 'check-out')}
              busy={busy}
            />
          )}

          {tab === 'history' && (
            <HistoryScreen
              workHistory={workHistory}
              reviews={reviews}
              loading={userLoading}
              error={userError}
            />
          )}

          {tab === 'profile' && (
            <ProfileScreen
              token={token}
              profile={profile}
              setProfile={setProfile}
              serviceAreasText={serviceAreasText}
              setServiceAreasText={setServiceAreasText}
              availabilityDate={availabilityDate}
              setAvailabilityDate={setAvailabilityDate}
              availabilityStart={availabilityStart}
              setAvailabilityStart={setAvailabilityStart}
              availabilityEnd={availabilityEnd}
              setAvailabilityEnd={setAvailabilityEnd}
              reviews={reviews}
              onSave={handleSaveProfile}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRequestOtp={handleRequestOtp}
              phone={phone}
              setPhone={setPhone}
              otp={otp}
              setOtp={setOtp}
              otpSent={otpSent}
              busy={busy}
            />
          )}

          {tab === 'notifications' && (
            <NotificationsScreen
              notifications={notifications}
              loading={userLoading}
              error={userError}
              onMarkRead={handleMarkRead}
            />
          )}
        </>
      )}

      <NavBar
        active={tab}
        onPress={t => { setSelectedJob(null); setTab(t); }}
        unreadNotifications={unreadNotifications}
        pendingQueueCount={pendingQueue.length}
      />

      {busy && (
        <View style={st.busyOverlay}>
          <ActivityIndicator color={colors.lime} size="large" />
        </View>
      )}
    </SafeAreaView>
  );
}

// ─── extra styles not in theme.ts ─────────────────────────────────────────────

const st = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: { color: colors.limeInk, fontWeight: '900', fontSize: 14 },
  tabContent: { paddingBottom: 110 },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.6 },
  categoryPill: {
    backgroundColor: '#252d1c',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  categoryPillText: { color: colors.lime, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  infoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  infoTag: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.inkSoft,
    backgroundColor: '#222923',
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
    overflow: 'hidden',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: colors.lineInput,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginTop: 16,
    gap: 10,
  },
  searchIcon: { fontSize: 18, color: colors.mutedDim },
  searchInput: {
    flex: 1,
    paddingVertical: 14,
    color: colors.ink,
    fontSize: 14,
  },
  dateRow: { flexDirection: 'row', gap: 10 },
  field: { marginTop: 10 },
  sheetContent: { padding: 20, paddingTop: 24, paddingBottom: 120 },
  backRow: { marginBottom: 16 },
  earningsBox: {
    backgroundColor: '#1a2614',
    borderWidth: 1,
    borderColor: 'rgba(201,255,74,.3)',
    borderRadius: 18,
    padding: 16,
    marginTop: 14,
  },
  earningsEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4, color: colors.lime },
  earningsValue: { fontSize: 28, fontWeight: '900', letterSpacing: -0.8, color: colors.lime, marginTop: 6 },
  earningsNote: { fontSize: 11, lineHeight: 17, color: colors.muted, marginTop: 7 },
  navBadge: {
    position: 'absolute',
    top: 2,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  navBadgeText: { fontSize: 9, fontWeight: '900', color: colors.limeInk },
  unreadDot: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.lime,
  },
  busyOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
