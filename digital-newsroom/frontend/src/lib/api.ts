const TOKEN_KEY = 'newsroom.token';
const configuredApiUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, '');
const API_ROOT = configuredApiUrl ? `${configuredApiUrl}/api` : '/api';

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
    public fields?: Record<string, string[]>,
  ) {
    super(message);
  }
}

const UNREACHABLE = 'Cannot reach the newsroom API. Check the server connection, then try again.';

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const t = token.get();
  if (t) headers.set('Authorization', `Bearer ${t}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');

  let res: Response;
  try {
    res = await fetch(`${API_ROOT}${path}`, { ...init, headers });
  } catch {
    // The dev server itself is unreachable, or the network call was refused.
    throw new ApiError(0, UNREACHABLE, 'API_UNREACHABLE');
  }

  if (res.ok) return res.status === 204 ? (undefined as T) : res.json();

  // Read the body once, then work out what kind of failure this is.
  const raw = await res.text();
  let payload: { error?: string; code?: string; fields?: Record<string, string[]> } | null = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }

  // A 5xx with no JSON body means the request never reached the API: the Vite
  // dev proxy answers an unreachable backend with an empty text/plain 500.
  // Reporting res.statusText here is what produced a bare "Internal Server Error".
  if (!payload && res.status >= 500) {
    throw new ApiError(res.status, UNREACHABLE, 'API_UNREACHABLE');
  }

  // Only a rejected *session* should sign the user out. A failed sign-in is an
  // ordinary error and must stay on the page so the reason can be shown.
  if (res.status === 401 && !path.startsWith('/auth/login')) {
    token.clear();
    if (!location.pathname.startsWith('/login')) {
      location.href = '/newsroom/login?expired=1';
    }
  }

  throw new ApiError(
    res.status,
    payload?.error ?? res.statusText ?? 'Request failed',
    payload?.code,
    payload?.fields,
  );
}

export const api = {
  get: <T,>(p: string) => request<T>(p),
  post: <T,>(p: string, body?: unknown) =>
    request<T>(p, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) }),
  patch: <T,>(p: string, body: unknown) => request<T>(p, { method: 'PATCH', body: JSON.stringify(body) }),
  del: <T,>(p: string, keepalive = false) => request<T>(p, { method: 'DELETE', keepalive }),
};
