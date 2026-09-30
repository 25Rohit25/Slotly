'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, User } from '@/lib/api';

type AuthContextValue = {
  user: User | null; token: string | null; ready: boolean;
  signIn: (email: string, password: string) => Promise<User>;
  register: (data: { email: string; password: string; firstName: string; lastName: string; role: 'CUSTOMER' | 'PROVIDER' }) => Promise<User>;
  signOut: () => Promise<void>;
  refresh: () => Promise<string | null>;
};
const AuthContext = createContext<AuthContextValue | null>(null);
type AuthResponse = { accessToken: string; user: User };

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const result = await api<AuthResponse>('/auth/refresh', { method: 'POST' });
      setUser(result.user); setToken(result.accessToken);
      return result.accessToken;
    } catch { setUser(null); setToken(null); return null; }
    finally { setReady(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const signIn = async (email: string, password: string) => {
    const result = await api<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    setUser(result.user); setToken(result.accessToken); return result.user;
  };
  const register = async (data: { email: string; password: string; firstName: string; lastName: string; role: 'CUSTOMER' | 'PROVIDER' }) => {
    const result = await api<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(data) });
    setUser(result.user); setToken(result.accessToken); return result.user;
  };
  const signOut = async () => { try { await api('/auth/logout', { method: 'POST' }); } finally { setUser(null); setToken(null); } };
  return <AuthContext.Provider value={{ user, token, ready, signIn, register, signOut, refresh }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
