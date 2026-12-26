import { useCallback, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

export const TOKEN_KEY = 'quickgig.worker.token';

export async function readToken(): Promise<string> {
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY)) ?? '';
  } catch {
    return '';
  }
}

export async function writeToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* token already absent */
  }
}

/** Loads the durable worker session token once per screen mount. */
export function useSession() {
  const [token, setToken] = useState('');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    readToken().then(value => {
      if (!alive) return;
      setToken(value);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  const signIn = useCallback(async (value: string) => {
    await writeToken(value);
    setToken(value);
  }, []);
  const signOut = useCallback(async () => {
    await clearToken();
    setToken('');
  }, []);
  return { token, ready, signIn, signOut };
}
