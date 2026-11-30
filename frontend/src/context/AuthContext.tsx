import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import { api, TOKEN_KEY } from '../api/client';
import type { User } from '../types';

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  demoLogin: () => Promise<void>;
  register: (full_name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (u: User) => void;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(!!localStorage.getItem(TOKEN_KEY));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    api.get<User>('/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('spendwise:unauthorized', onUnauthorized);
    return () => window.removeEventListener('spendwise:unauthorized', onUnauthorized);
  }, []);

  const finish = (data: { access_token: string; user: User }) => {
    localStorage.setItem(TOKEN_KEY, data.access_token);
    setUser(data.user);
  };
  const login = async (email: string, password: string) => finish((await api.post('/auth/login', { email, password })).data);
  const demoLogin = async () => finish((await api.post('/auth/demo-login')).data);
  const register = async (full_name: string, email: string, password: string) =>
    finish((await api.post('/auth/register', { full_name, email, password })).data);

  return <Ctx.Provider value={{ user, loading, login, demoLogin, register, logout, setUser }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
