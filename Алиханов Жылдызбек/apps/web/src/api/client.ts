import type { ApiErrorBody, AuthTokens } from "@ajybek/shared/constants";

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1";
const RT_KEY = "ajybek.rt";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let onSessionChange: (t: AuthTokens | null) => void = () => {};

export const tokenStore = {
  setListener(fn: (t: AuthTokens | null) => void) {
    onSessionChange = fn;
  },
  set(t: AuthTokens | null) {
    accessToken = t?.accessToken ?? null;
    try {
      if (t) localStorage.setItem(RT_KEY, t.refreshToken);
      else localStorage.removeItem(RT_KEY);
    } catch {
      /* ignore */
    }
    onSessionChange(t);
  },
  refreshToken(): string | null {
    try {
      return localStorage.getItem(RT_KEY);
    } catch {
      return null;
    }
  },
  hasAccess: () => accessToken !== null,
};

/** Бир эле учурда бир гана refresh (бир нече суроо 401 алса да) */
export function refreshSession(): Promise<boolean> {
  const rt = tokenStore.refreshToken();
  if (!rt) return Promise.resolve(false);
  refreshInFlight ??= fetch(`${BASE}/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken: rt }),
  })
    .then(async (r) => {
      if (!r.ok) {
        if (r.status === 401) tokenStore.set(null);
        return false;
      }
      tokenStore.set((await r.json()) as AuthTokens);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const doFetch = () =>
    fetch(`${BASE}${path}`, {
      method: init.method ?? "GET",
      signal: init.signal,
      headers: {
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });

  let res: Response;
  try {
    res = await doFetch();
    if (res.status === 401 && tokenStore.refreshToken() && !path.startsWith("/auth/")) {
      if (await refreshSession()) res = await doFetch();
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "network", navigator.onLine ? "Сервер жеткиликсиз" : "Интернет жок");
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(res.status, body?.error.code ?? "http_error", body?.error.message ?? res.statusText);
  }
  return (await res.json()) as T;
}
