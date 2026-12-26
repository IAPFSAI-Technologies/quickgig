import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CATEGORIES } from '@quickgig/shared';
import { colors, s } from '../lib/theme';
import { api, Job, shiftHours } from '../lib/api';

interface PostJobForm {
  businessName: string;
  title: string;
  description: string;
  category: string;
  city: string;
  locationText: string;
  startsAt: string;
  endsAt: string;
  workersNeeded: string;
  hourlyRate: string;
  reportingInstructions: string;
  dressCode: string;
  mealsProvided: boolean;
  transportProvided: boolean;
  latitude: string;
  longitude: string;
  attendanceRadiusMeters: string;
}

type FieldErrors = Partial<Record<keyof PostJobForm, string>>;

interface Props {
  token: string;
  onJobPosted: (job: Job) => void;
  onSignInRequired: () => void;
}

function LabeledField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  error,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'phone-pad';
  multiline?: boolean;
  error?: string;
}) {
  return (
    <View style={s.fieldWrap}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedDim}
        keyboardType={keyboardType ?? 'default'}
        multiline={multiline}
        style={[s.input, multiline && s.multiline, error ? s.inputError : undefined]}
      />
      {error ? <Text style={s.errorText}>{error}</Text> : null}
    </View>
  );
}

function Toggle({
  label,
  value,
  onPress,
}: {
  label: string;
  value: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={s.toggle}>
      <View style={[s.toggleBox, value && s.toggleBoxActive]}>
        {value && <Text style={{ color: '#fff', fontSize: 13, fontWeight: '900' }}>✓</Text>}
      </View>
      <Text style={s.toggleLabel}>{label}</Text>
    </Pressable>
  );
}

export default function PostJobScreen({ token, onJobPosted, onSignInRequired }: Props) {
  const [form, setForm] = useState<PostJobForm>({
    businessName: '',
    title: '',
    description: '',
    category: 'hospitality',
    city: 'Bengaluru',
    locationText: '',
    startsAt: '',
    endsAt: '',
    workersNeeded: '1',
    hourlyRate: '150',
    reportingInstructions: '',
    dressCode: '',
    mealsProvided: false,
    transportProvided: false,
    latitude: '',
    longitude: '',
    attendanceRadiusMeters: '100',
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);

  function set<K extends keyof PostJobForm>(key: K, value: PostJobForm[K]) {
    setForm(p => ({ ...p, [key]: value }));
    if (errors[key]) setErrors(p => ({ ...p, [key]: undefined }));
  }

  function validate(): FieldErrors {
    const e: FieldErrors = {};
    if (!form.title.trim())        e.title        = 'Job title is required.';
    if (!form.description.trim())  e.description  = 'Description is required.';
    if (!form.locationText.trim()) e.locationText = 'Venue address is required.';
    if (!form.startsAt.trim())     e.startsAt     = 'Shift start date/time is required.';
    if (!form.endsAt.trim())       e.endsAt       = 'Shift end date/time is required.';
    if (!form.latitude.trim())     e.latitude     = 'Venue latitude is required for attendance geofence.';
    if (!form.longitude.trim())    e.longitude    = 'Venue longitude is required for attendance geofence.';
    const lat = Number(form.latitude);
    const lng = Number(form.longitude);
    if (form.latitude && (isNaN(lat) || lat < -90 || lat > 90))
      e.latitude = 'Enter a valid latitude between -90 and 90.';
    if (form.longitude && (isNaN(lng) || lng < -180 || lng > 180))
      e.longitude = 'Enter a valid longitude between -180 and 180.';
    const rate = Number(form.hourlyRate);
    if (isNaN(rate) || rate < 1) e.hourlyRate = 'Enter a valid hourly rate.';
    const workers = Number(form.workersNeeded);
    if (isNaN(workers) || workers < 1) e.workersNeeded = 'At least 1 worker required.';
    if (form.startsAt && form.endsAt) {
      const start = new Date(form.startsAt);
      const end   = new Date(form.endsAt);
      if (isNaN(start.getTime())) e.startsAt = 'Enter a valid date/time, e.g. 2027-01-10T09:00';
      if (isNaN(end.getTime()))   e.endsAt   = 'Enter a valid date/time, e.g. 2027-01-10T17:00';
      if (!e.startsAt && !e.endsAt && end <= start) e.endsAt = 'End time must be after start time.';
    }
    return e;
  }

  // Estimated shift info (informational only — not a payment amount)
  let estimateHours = 0;
  let estimateCost = '';
  if (form.startsAt && form.endsAt) {
    const s_ = new Date(form.startsAt);
    const e_ = new Date(form.endsAt);
    if (!isNaN(s_.getTime()) && !isNaN(e_.getTime()) && e_ > s_) {
      estimateHours = shiftHours(form.startsAt, form.endsAt);
      const rate = Number(form.hourlyRate);
      if (!isNaN(rate) && rate > 0) {
        estimateCost = '₹' + Math.round(rate * estimateHours).toLocaleString('en-IN');
      }
    }
  }

  async function publish() {
    if (!token) { onSignInRequired(); return; }
    const fieldErrors = validate();
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setBusy(true);
    try {
      const payload = {
        businessName: form.businessName || undefined,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        city: form.city.trim(),
        locationText: form.locationText.trim(),
        startsAt: new Date(form.startsAt).toISOString(),
        endsAt: new Date(form.endsAt).toISOString(),
        workersNeeded: Number(form.workersNeeded),
        hourlyRatePaise: Math.round(Number(form.hourlyRate) * 100),
        reportingInstructions: form.reportingInstructions.trim() || undefined,
        dressCode: form.dressCode.trim() || undefined,
        mealsProvided: form.mealsProvided,
        transportProvided: form.transportProvided,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        attendanceRadiusMeters: form.attendanceRadiusMeters
          ? Number(form.attendanceRadiusMeters)
          : 100,
      };
      const job = await api<Job>('/v1/jobs', token, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      Alert.alert('Job published', 'Your shift is now visible to workers.');
      setForm(p => ({
        ...p,
        title: '',
        description: '',
        locationText: '',
        startsAt: '',
        endsAt: '',
        latitude: '',
        longitude: '',
      }));
      setErrors({});
      onJobPosted(job);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Check all required fields and try again.';
      Alert.alert('Could not publish', msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>Post a Shift</Text>
      <Text style={s.subtitle}>
        Share the role, schedule and workplace requirements.
      </Text>

      <View style={s.card}>
        <LabeledField
          label="BUSINESS NAME"
          value={form.businessName}
          onChangeText={v => set('businessName', v)}
          placeholder="Company / venue name"
          error={errors.businessName}
        />
        <LabeledField
          label="JOB TITLE *"
          value={form.title}
          onChangeText={v => set('title', v)}
          placeholder="Event crew, store assistant…"
          error={errors.title}
        />
        <LabeledField
          label="DESCRIPTION & REQUIREMENTS *"
          value={form.description}
          onChangeText={v => set('description', v)}
          placeholder="Duties, experience and requirements"
          multiline
          error={errors.description}
        />

        {/* Category chips */}
        <View style={s.fieldWrap}>
          <Text style={s.label}>CATEGORY</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {CATEGORIES.map(cat => (
              <Pressable
                key={cat.id}
                onPress={() => set('category', cat.id)}
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 8,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: form.category === cat.id ? colors.accent : colors.lineInput,
                  backgroundColor: form.category === cat.id ? colors.accentSoft : colors.input,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: form.category === cat.id ? colors.accent : colors.mutedDim }}>
                  {cat.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <LabeledField
          label="CITY"
          value={form.city}
          onChangeText={v => set('city', v)}
          placeholder="Bengaluru"
          error={errors.city}
        />
        <LabeledField
          label="VENUE / ADDRESS *"
          value={form.locationText}
          onChangeText={v => set('locationText', v)}
          placeholder="Area, street, venue name"
          error={errors.locationText}
        />
        <LabeledField
          label="SHIFT START *  (e.g. 2027-01-10T09:00)"
          value={form.startsAt}
          onChangeText={v => set('startsAt', v)}
          placeholder="2027-01-10T09:00"
          error={errors.startsAt}
        />
        <LabeledField
          label="SHIFT END *  (e.g. 2027-01-10T17:00)"
          value={form.endsAt}
          onChangeText={v => set('endsAt', v)}
          placeholder="2027-01-10T17:00"
          error={errors.endsAt}
        />

        {estimateHours > 0 && (
          <View style={[s.notice, s.noticeInfo]}>
            <Text style={s.noticeInfoText}>
              Estimated shift duration: {estimateHours} hour{estimateHours !== 1 ? 's' : ''}
              {estimateCost
                ? `  ·  Estimated worker cost: ${estimateCost} (rate × hours — informational only)`
                : ''}
            </Text>
          </View>
        )}

        <LabeledField
          label="WORKERS REQUIRED"
          value={form.workersNeeded}
          onChangeText={v => set('workersNeeded', v)}
          placeholder="1"
          keyboardType="numeric"
          error={errors.workersNeeded}
        />
        <LabeledField
          label="HOURLY RATE (₹) — INFORMATIONAL"
          value={form.hourlyRate}
          onChangeText={v => set('hourlyRate', v)}
          placeholder="150"
          keyboardType="decimal-pad"
          error={errors.hourlyRate}
        />
        <LabeledField
          label="REPORTING INSTRUCTIONS"
          value={form.reportingInstructions}
          onChangeText={v => set('reportingInstructions', v)}
          placeholder="Where to report and whom to contact"
          multiline
        />
        <LabeledField
          label="DRESS CODE"
          value={form.dressCode}
          onChangeText={v => set('dressCode', v)}
          placeholder="Uniform / formal / casual"
        />

        <Toggle
          label="Meals provided"
          value={form.mealsProvided}
          onPress={() => set('mealsProvided', !form.mealsProvided)}
        />
        <Toggle
          label="Transport provided"
          value={form.transportProvided}
          onPress={() => set('transportProvided', !form.transportProvided)}
        />

        {/* Coordinates — required for geofence */}
        <View style={[s.notice, s.noticeWarn]}>
          <Text style={s.noticeWarnText}>
            Latitude and longitude are required so workers can check in via GPS at the venue.
          </Text>
        </View>
        <LabeledField
          label="VENUE LATITUDE *  (e.g. 12.9716)"
          value={form.latitude}
          onChangeText={v => set('latitude', v)}
          placeholder="12.9716"
          keyboardType="decimal-pad"
          error={errors.latitude}
        />
        <LabeledField
          label="VENUE LONGITUDE *  (e.g. 77.5946)"
          value={form.longitude}
          onChangeText={v => set('longitude', v)}
          placeholder="77.5946"
          keyboardType="decimal-pad"
          error={errors.longitude}
        />
        <LabeledField
          label="ATTENDANCE RADIUS (metres)"
          value={form.attendanceRadiusMeters}
          onChangeText={v => set('attendanceRadiusMeters', v)}
          placeholder="100"
          keyboardType="numeric"
        />

        <Pressable
          onPress={publish}
          disabled={busy}
          style={[s.button, s.buttonPrimary, busy && { opacity: 0.6 }, { marginTop: 20 }]}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[s.buttonText, s.buttonTextWhite]}>Publish Shift</Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
  );
}
