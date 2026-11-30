import axios, { AxiosError } from 'axios';

export const TOKEN_KEY = 'spendwise-token';
const base = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');

export const api = axios.create({ baseURL: `${base}/api/v1`, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (error: AxiosError) => {
    const url = error.config?.url ?? '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/demo-login');
    if (error.response?.status === 401 && !isAuthCall) {
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new Event('spendwise:unauthorized'));
    }
    return Promise.reject(error);
  },
);

/** Turn any thrown error into a user-friendly message. */
export function errorMessage(err: unknown): string {
  const e = err as AxiosError<{ error?: { message?: string }; detail?: unknown }>;
  if (e?.response) {
    const m = e.response.data?.error?.message;
    if (m) return m;
    if (typeof e.response.data?.detail === 'string') return e.response.data.detail;
    return `Request failed (${e.response.status})`;
  }
  if (e?.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
  if (e?.request) return 'Cannot reach the server. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}
