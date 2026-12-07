const TOKEN_KEY = 'siagakarhutla_token';
const PUBLIC_AUTH_PATHS = new Set(['/auth/login', '/auth/register']);

export type UnauthorizedHandler = (message: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const normalizedPath = path.split('?')[0];
  const isPublicAuthRequest = PUBLIC_AUTH_PATHS.has(normalizedPath);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token && !isPublicAuthRequest) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (data as { error?: string }).error || `Permintaan gagal (${response.status})`;
    if (response.status === 401 && !isPublicAuthRequest) {
      // Clear stale token immediately and trigger centralized logout in AuthContext
      setStoredToken(null);
      if (unauthorizedHandler) {
        unauthorizedHandler(message);
      }
    }
    throw new Error(message);
  }

  return data as T;
}
