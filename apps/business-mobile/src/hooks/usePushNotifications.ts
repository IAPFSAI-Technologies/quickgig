import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function usePushNotifications(apiBaseUrl: string, authToken: string | null) {
  useEffect(() => {
    if (!authToken) return;
    let pushToken: string | null = null;

    async function register() {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') return;
      const tokenData = await Notifications.getExpoPushTokenAsync();
      pushToken = tokenData.data;
      const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      await fetch(`${apiBaseUrl}/v1/me/push-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
        body: JSON.stringify({ platform, token: pushToken }),
      }).catch(err => console.warn('[push] token register failed', err));
    }

    register();

    return () => {
      if (pushToken && authToken) {
        fetch(`${apiBaseUrl}/v1/me/push-token`, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + authToken },
          body: JSON.stringify({ token: pushToken }),
        }).catch(() => {});
      }
    };
  }, [authToken, apiBaseUrl]);
}
