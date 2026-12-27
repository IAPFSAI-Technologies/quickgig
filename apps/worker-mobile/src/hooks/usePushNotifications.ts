import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

// Set foreground notification display behaviour once at module load.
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
 * getExpoPushTokenAsync() requires an EAS projectId when running in a
 * production build. During development (Expo Go / dev client) the projectId
 * can be omitted and Expo infers it from app.json. For production builds set
 * EXPO_PUBLIC_EAS_PROJECT_ID in your environment / EAS environment variables.
 */
export function usePushNotifications(apiBaseUrl: string, authToken: string | null) {
  // Keep a ref so the cleanup closure always has the latest token value.
  const pushTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!authToken) return;

    let cancelled = false;

    async function register() {
      try {
        // Check/request permissions.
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

        // On Android a notification channel is required for Expo SDK 51+.
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'QuickGig',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
          });
        }

        // projectId is required for standalone/EAS builds; in Expo Go it is
        // inferred automatically. EXPO_PUBLIC_EAS_PROJECT_ID must be set in
        // EAS environment variables for production builds.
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
        // Never crash the app over push registration failure.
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
