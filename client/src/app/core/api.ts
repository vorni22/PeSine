// Small fetch wrapper for the PeSine REST API (served under /api).

const TOKEN_KEY = 'pesine.token';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

type Params = Record<string, string | number | boolean | null | undefined>;

export async function api<T>(path: string, options: { method?: string; params?: Params; body?: unknown } = {}): Promise<T> {
  const url = new URL(`/api${path}`, location.origin);
  for (const [k, v] of Object.entries(options.params ?? {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = tokenStorage.get();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Eroare ${res.status}`);
  return data as T;
}

export interface StationRef {
  id: number; // GTFS stop id (stop_id in the gari layer)
  name: string;
  county?: string | null;
  lon?: number;
  lat?: number;
}

export const searchStations = (q: string) => api<StationRef[]>('/stations', { params: { q, limit: 8 } });
