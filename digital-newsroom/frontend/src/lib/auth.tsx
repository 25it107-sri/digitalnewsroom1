import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, token } from './api';
import type { CurrentUser, Role } from './types';

interface AuthValue {
  user: CurrentUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<CurrentUser>;
  signOut: () => Promise<void>;
  can: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token.get()) return setLoading(false);
    api
      .get<CurrentUser>('/auth/me')
      .then(setUser)
      .catch(() => token.clear())
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      can: (...roles) => !!user && roles.includes(user.role),
      async signIn(email, password) {
        const res = await api.post<{ token: string; user: CurrentUser }>('/auth/login', { email, password });
        token.set(res.token);
        setUser(res.user);
        return res.user;
      },
      async signOut() {
        await api.post('/auth/logout').catch(() => undefined);
        token.clear();
        setUser(null);
      },
    }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** Where each role lands after signing in. */
export const HOME_FOR: Record<Role, string> = {
  REPORTER: '/my-stories',
  SUB_EDITOR: '/queue/sub-editing',
  SECTION_EDITOR: '/planning',
  LEGAL_REVIEWER: '/queue/legal',
  EDITOR_IN_CHIEF: '/queue/final-approval',
  ADMINISTRATOR: '/users',
};
