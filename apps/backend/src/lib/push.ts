type PushMessage = {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

// Send push notifications via Expo Push API (no FCM/APNs credentials needed server-side).
// Batches up to 100 tokens per request. Logs errors, never throws.
export async function sendPushNotification(
  tokens: string[],
  title: string,
  body: string,
  data: Record<string, unknown> = {},
  expoAccessToken?: string,
): Promise<void> {
  if (!tokens.length) return;
  const messages: PushMessage[] = tokens.map(to => ({ to, title, body, data }));
  // Batch into groups of 100
  const batches: PushMessage[][] = [];
  for (let i = 0; i < messages.length; i += 100) {
    batches.push(messages.slice(i, i + 100));
  }
  for (const batch of batches) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      };
      if (expoAccessToken) headers['Authorization'] = 'Bearer ' + expoAccessToken;
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(batch),
      });
      if (!res.ok) {
        console.error('[push] Expo Push API error', res.status, await res.text().catch(() => ''));
      } else {
        const json: any = await res.json().catch(() => null);
        if (json?.data) {
          for (const ticket of json.data) {
            if (ticket.status === 'error') console.error('[push] ticket error', ticket.message, ticket.details);
          }
        }
      }
    } catch (err) {
      console.error('[push] Failed to send push batch', err);
    }
  }
}
