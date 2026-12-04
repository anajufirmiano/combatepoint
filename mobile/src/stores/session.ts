import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { API_URL } from '@/api/config';
import { fetchWithTimeout } from '@/api/http';
import type { AuthOut, TokenPair, UserOut } from '@/api/types';

const REFRESH_KEY = 'combatspot.refresh_token';

type Status = 'loading' | 'signedOut' | 'signedIn';

type SessionState = {
  status: Status;
  user: UserOut | null;
  accessToken: string | null;
  refreshToken: string | null;
  bootstrap: () => Promise<void>;
  signIn: (auth: AuthOut) => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: UserOut) => void;
  refresh: () => Promise<boolean>;
};

let refreshInFlight: Promise<boolean> | null = null;

async function fetchMe(accessToken: string): Promise<UserOut | null> {
  const res = await fetchWithTimeout(`${API_URL}/api/v1/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.ok ? ((await res.json()) as UserOut) : null;
}

export const useSession = create<SessionState>((set, get) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  refreshToken: null,

  bootstrap: async () => {
    try {
      const stored = await SecureStore.getItemAsync(REFRESH_KEY);
      if (!stored) {
        set({ status: 'signedOut' });
        return;
      }
      set({ refreshToken: stored });
      const ok = await get().refresh();
      if (!ok) return;
      const user = await fetchMe(get().accessToken!);
      if (user) set({ user, status: 'signedIn' });
      else await get().signOut();
    } catch {
      // Sem rede no início: o usuário entra de novo quando a API estiver acessível
      set({ status: 'signedOut' });
    }
  },

  signIn: async (auth) => {
    await SecureStore.setItemAsync(REFRESH_KEY, auth.refresh_token);
    set({
      status: 'signedIn',
      user: auth.user,
      accessToken: auth.access_token,
      refreshToken: auth.refresh_token,
    });
  },

  signOut: async () => {
    const token = get().refreshToken;
    set({ status: 'signedOut', user: null, accessToken: null, refreshToken: null });
    await SecureStore.deleteItemAsync(REFRESH_KEY);
    if (token) {
      fetchWithTimeout(`${API_URL}/api/v1/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token }),
      }).catch(() => undefined);
    }
  },

  setUser: (user) => set({ user }),

  /** Troca o refresh token por um novo par. Várias chamadas simultâneas viram uma só. */
  refresh: () => {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
      const token = get().refreshToken;
      if (!token) return false;
      const res = await fetchWithTimeout(`${API_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: token }),
      });
      if (!res.ok) {
        await get().signOut();
        return false;
      }
      const pair = (await res.json()) as TokenPair;
      await SecureStore.setItemAsync(REFRESH_KEY, pair.refresh_token);
      set({ accessToken: pair.access_token, refreshToken: pair.refresh_token });
      return true;
    })().finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  },
}));
