import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { colors, s } from '../lib/theme';
import { API, api, BusinessProfile, registerPushToken, deregisterPushToken, deleteAccount } from '../lib/api';

interface Props {
  token: string;
  onSignIn: (token: string) => void;
  onSignOut: () => void;
}

function LabeledField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'url';
  multiline?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words';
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
        autoCapitalize={autoCapitalize}
        style={[s.input, multiline && s.multiline]}
      />
    </View>
  );
}

export default function BusinessScreen({ token, onSignIn, onSignOut }: Props) {
  const [phone, setPhone]           = useState('+91');
  const [otp, setOtp]               = useState('');
  const [otpSent, setOtpSent]       = useState(false);
  const [authBusy, setAuthBusy]     = useState(false);
  const expoPushTokenRef            = useRef<string | null>(null);
  const [profile, setProfile]       = useState<BusinessProfile>({
    name: '', description: '', city: 'Bengaluru',
    phone: '', email: '', address: '', category: '', website: '',
  });
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!token) return;
    try {
      const p = await api<BusinessProfile>('/v1/business/profile', token);
      setProfile({
        name:        p?.name        ?? '',
        description: p?.description ?? '',
        city:        p?.city        ?? 'Bengaluru',
        phone:       p?.phone       ?? '',
        email:       p?.email       ?? '',
        address:     p?.address     ?? '',
        category:    p?.category    ?? '',
        website:     p?.website     ?? '',
      });
      setProfileLoaded(true);
    } catch {
      /* fail silently — user can still edit */
    }
  }, [token]);

  useEffect(() => { if (token) loadProfile(); }, [token, loadProfile]);

  async function requestOtp() {
    if (!phone.trim() || phone === '+91') {
      Alert.alert('Phone required', 'Enter your registered mobile number.');
      return;
    }
    setAuthBusy(true);
    try {
      const r = await fetch(API + '/v1/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), role: 'business' }),
      });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(v?.error?.message ?? 'OTP request failed');
      setOtpSent(true);
      Alert.alert('OTP sent', 'Enter the 6-digit code sent to your mobile number.');
    } catch (e) {
      Alert.alert('Could not send OTP', e instanceof Error ? e.message : 'Try again');
    } finally {
      setAuthBusy(false);
    }
  }

  async function verifyOtp() {
    if (!otp.trim()) {
      Alert.alert('OTP required', 'Enter the 6-digit code from your SMS.');
      return;
    }
    setAuthBusy(true);
    try {
      const r = await fetch(API + '/v1/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), code: otp.trim(), role: 'business' }),
      });
      const v = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(v?.error?.message ?? 'Verification failed');
      onSignIn(v.data.token);
      setOtpSent(false);
      setOtp('');
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') {
        const tokenData = await Notifications.getExpoPushTokenAsync();
        expoPushTokenRef.current = tokenData.data;
        registerPushToken(tokenData.data, Platform.OS === 'ios' ? 'ios' : 'android', v.data.token).catch(() => {});
      }
    } catch (e) {
      Alert.alert('Sign in failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setAuthBusy(false);
    }
  }

  async function saveProfile() {
    if (!token) return;
    setProfileBusy(true);
    try {
      const saved = await api<BusinessProfile>('/v1/business/profile', token, {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      setProfile({
        name:        saved?.name        ?? profile.name,
        description: saved?.description ?? profile.description,
        city:        saved?.city        ?? profile.city,
        phone:       saved?.phone       ?? profile.phone,
        email:       saved?.email       ?? profile.email,
        address:     saved?.address     ?? profile.address,
        category:    saved?.category    ?? profile.category,
        website:     saved?.website     ?? profile.website,
      });
      Alert.alert('Saved', 'Business profile updated successfully.');
    } catch (e) {
      Alert.alert('Save failed', e instanceof Error ? e.message : 'Try again');
    } finally {
      setProfileBusy(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(
      'Sign out',
      'Sign out of your business account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out',
          style: 'destructive',
          onPress: () => {
            if (expoPushTokenRef.current && token) {
              deregisterPushToken(expoPushTokenRef.current, token).catch(() => {});
            }
            onSignOut();
          },
        },
      ],
    );
  }

  if (!token) {
    return (
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Text style={s.title}>Business Sign In</Text>
        <Text style={s.subtitle}>
          Sign in to manage your jobs, workers and shifts.
        </Text>

        <View style={s.card}>
          <Text style={[s.section, { marginTop: 0 }]}>OTP Sign In</Text>
          <LabeledField
            label="MOBILE NUMBER"
            value={phone}
            onChangeText={setPhone}
            placeholder="+91XXXXXXXXXX"
            keyboardType="phone-pad"
            autoCapitalize="none"
          />
          {otpSent && (
            <LabeledField
              label="6-DIGIT OTP"
              value={otp}
              onChangeText={setOtp}
              placeholder="000000"
              keyboardType="phone-pad"
              autoCapitalize="none"
            />
          )}
          <Pressable
            onPress={otpSent ? verifyOtp : requestOtp}
            disabled={authBusy}
            style={[s.button, s.buttonPrimary, authBusy && { opacity: 0.6 }]}
          >
            {authBusy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={[s.buttonText, s.buttonTextWhite]}>
                {otpSent ? 'Verify & Sign In' : 'Send OTP'}
              </Text>
            )}
          </Pressable>
          {otpSent && (
            <Pressable
              onPress={() => { setOtpSent(false); setOtp(''); }}
              style={[s.button, s.buttonSecondary]}
            >
              <Text style={[s.buttonText, s.buttonTextAccent]}>← Change number</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <Text style={s.title}>Business Profile</Text>
      <Text style={s.subtitle}>
        Your registered business details. Keep this up to date so workers know who they are working for.
      </Text>

      {!profileLoaded && (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 20 }} />
      )}

      <View style={s.card}>
        <LabeledField
          label="BUSINESS NAME"
          value={profile.name ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, name: v }))}
          placeholder="Registered business name"
        />
        <LabeledField
          label="DESCRIPTION"
          value={profile.description ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, description: v }))}
          placeholder="About the company"
          multiline
        />
        <LabeledField
          label="CITY"
          value={profile.city ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, city: v }))}
          placeholder="Bengaluru"
        />
        <LabeledField
          label="PHONE"
          value={profile.phone ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, phone: v }))}
          placeholder="+91..."
          keyboardType="phone-pad"
        />
        <LabeledField
          label="EMAIL"
          value={profile.email ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, email: v }))}
          placeholder="contact@company.in"
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <LabeledField
          label="ADDRESS"
          value={profile.address ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, address: v }))}
          placeholder="Registered / operating address"
          multiline
        />
        <LabeledField
          label="BUSINESS CATEGORY"
          value={profile.category ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, category: v }))}
          placeholder="Hospitality, Events, Retail…"
        />
        <LabeledField
          label="WEBSITE"
          value={profile.website ?? ''}
          onChangeText={v => setProfile(p => ({ ...p, website: v }))}
          placeholder="https://yourcompany.in"
          keyboardType="url"
          autoCapitalize="none"
        />

        <Pressable
          onPress={saveProfile}
          disabled={profileBusy}
          style={[s.button, s.buttonPrimary, profileBusy && { opacity: 0.6 }]}
        >
          {profileBusy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={[s.buttonText, s.buttonTextWhite]}>Save Profile</Text>
          )}
        </Pressable>

        <Pressable
          onPress={confirmSignOut}
          style={[s.button, s.buttonDanger, { marginTop: 6 }]}
        >
          <Text style={[s.buttonText, s.buttonTextDanger]}>Sign Out</Text>
        </Pressable>

        {/* ── account & legal ─────────────────────────── */}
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
                      await deleteAccount(token);
                    } catch { /* ignore */ }
                    onSignOut();
                  },
                },
              ],
            );
          }}
          style={{ marginTop: 12 }}
        >
          <Text style={{ color: '#ff4444', textAlign: 'center', fontSize: 14, fontWeight: '600', paddingVertical: 10 }}>
            Delete My Account
          </Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL('https://quickgig.in/privacy')}>
          <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 13, paddingVertical: 6 }}>
            Privacy Policy
          </Text>
        </Pressable>
        <Pressable onPress={() => Linking.openURL('https://quickgig.in/terms')}>
          <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 13, paddingVertical: 6 }}>
            Terms &amp; Conditions
          </Text>
        </Pressable>
        <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 11, paddingHorizontal: 24, paddingVertical: 8, lineHeight: 16 }}>
          QuickGig uses your location and camera only during shift check-in and check-out to verify attendance at the assigned venue. No continuous background tracking.
        </Text>
      </View>
    </ScrollView>
  );
}
