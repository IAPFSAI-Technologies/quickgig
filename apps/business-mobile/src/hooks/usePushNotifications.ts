import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Registers an Expo push token with the QuickGig backend after sign-in and
 * deregisters it on sign-out or component unmount.
 *
 * EXPO_PUBLIC_EAS_PROJECT_ID must be set in EAS environment variables for
 * production builds. In Expo Go / dev client it is inferred from app.json.
 */
export function usePushNotifications(apiBaseUrl: string, authToken: string | null) {
  const pushTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authToken) return;

    let cancelled = false;

    async function register() {
      try {
        const { status: existing } = await Notifications.getPermissionsAsync();
        let final = existing;
        if (existing !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync();
          final = status;
        }
        if (final !== 'granted') {
          console.info('[push] notification permission not granted');
          return;
        }

        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'QuickGig Business',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
          });
        }

        const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
        const tokenOptions = projectId ? { projectId } : undefined;

        const tokenData = await Notifications.getExpoPushTokenAsync(tokenOptions);
        if (cancelled) return;

        pushTokenRef.current = tokenData.data;
        const platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android';

        await fetch(`${apiBaseUrl}/v1/me/push-token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + authToken,
          },
          body: JSON.stringify({ platform, token: tokenData.data }),
        }).catch(err => console.warn('[push] token register failed', err));
      } catch (err) {
        console.warn('[push] registration error', err);
      }
    }

    register();

    return () => {
      cancelled = true;
      const token = pushTokenRef.current;
      if (token) {
        fetch(`${apiBaseUrl}/v1/me/push-token`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + authToken,
          },
          body: JSON.stringify({ token }),
        }).catch(() => {});
        pushTokenRef.current = null;
      }
    };
  }, [authToken, apiBaseUrl]);
}
