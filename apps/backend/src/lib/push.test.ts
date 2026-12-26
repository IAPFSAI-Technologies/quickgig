import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { sendPushNotification } from './push';

describe('sendPushNotification', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ status: 'ok', id: 'ticket1' }] }),
      text: async () => '',
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does nothing when tokens array is empty', async () => {
    await sendPushNotification([], 'Title', 'Body');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a single batch for <= 100 tokens', async () => {
    const tokens = Array.from({ length: 50 }, (_, i) => `ExponentPushToken[token${i}]`);
    await sendPushNotification(tokens, 'Hello', 'World');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const body = JSON.parse(opts.body);
    expect(body).toHaveLength(50);
    expect(body[0]).toMatchObject({ to: 'ExponentPushToken[token0]', title: 'Hello', body: 'World' });
  });

  it('batches > 100 tokens into multiple requests', async () => {
    const tokens = Array.from({ length: 250 }, (_, i) => `ExponentPushToken[t${i}]`);
    await sendPushNotification(tokens, 'T', 'B');
    expect(fetchMock).toHaveBeenCalledTimes(3); // 100 + 100 + 50
    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(firstBody).toHaveLength(100);
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondBody).toHaveLength(100);
    const thirdBody = JSON.parse(fetchMock.mock.calls[2][1].body);
    expect(thirdBody).toHaveLength(50);
  });

  it('includes Authorization header when expoAccessToken is provided', async () => {
    await sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B', {}, 'my-expo-token');
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.headers['Authorization']).toBe('Bearer my-expo-token');
  });

  it('omits Authorization header when no expoAccessToken', async () => {
    await sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B');
    const [, opts] = fetchMock.mock.calls[0];
    expect(opts.headers['Authorization']).toBeUndefined();
  });

  it('does not throw when fetch rejects', async () => {
    fetchMock.mockRejectedValue(new Error('Network error'));
    await expect(sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B')).resolves.toBeUndefined();
  });

  it('does not throw when API returns non-ok status', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 429,
      text: async () => 'Rate limit exceeded',
    });
    await expect(sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B')).resolves.toBeUndefined();
  });

  it('logs ticket errors without throwing', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: [{ status: 'error', message: 'DeviceNotRegistered', details: { error: 'DeviceNotRegistered' } }] }),
      text: async () => '',
    });
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B')).resolves.toBeUndefined();
    expect(consoleSpy).toHaveBeenCalledWith('[push] ticket error', 'DeviceNotRegistered', expect.any(Object));
    consoleSpy.mockRestore();
  });

  it('passes data payload to messages', async () => {
    await sendPushNotification(['ExponentPushToken[abc]'], 'T', 'B', { jobId: 'job-123' });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body[0].data).toEqual({ jobId: 'job-123' });
  });
});
