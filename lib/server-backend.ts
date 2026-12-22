// lib/server-backend.ts
import { NextRequest } from 'next/server';

const BACKEND_URL =
  process.env.AMPLIFY_BACKEND_URL ||
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL ||
  '';

const PUBLISHABLE_KEY =
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
  '';

// Prefer a server-only secret key if configured in Amplify Gen 3 env vars;
// otherwise forward the caller's cookie directly (no CORS on server-to-server calls).
const SERVICE_KEY = process.env.AMPLIFY_BACKEND_SERVICE_KEY || '';
export async function getAuthenticatedUser(req: NextRequest): Promise<
  | { userId: string; cookieHeader: string; error?: undefined }
  | { userId?: undefined; cookieHeader?: undefined; error: string }
> {
  const cookieHeader = req.headers.get('cookie') || '';
  if (!cookieHeader) {
    return { error: 'missing_cookie' };
  }

  const res = await fetch(`${BACKEND_URL}/auth/get-session`, {
    headers: {
      apikey: PUBLISHABLE_KEY,
      cookie: cookieHeader,
    },
    cache: 'no-store',
  });

  const text = await res.text();
  if (!res.ok) {
    return { error: `get_session_http_${res.status}: ${text}` };
  }
  if (!text || text === 'null') {
    return { error: 'get_session_returned_null' };
  }

  try {
    const data = JSON.parse(text);
    const userId =
      data?.user?.id ||
      data?.session?.userId ||
      data?.data?.user?.id ||
      data?.data?.session?.userId ||
      null;
    if (!userId) return { error: `get_session_no_user_id: ${text}` };
    return { userId: String(userId), cookieHeader };
  } catch {
    return { error: `get_session_invalid_json: ${text}` };
  }
}
export async function backendRest<T>(
  path: string,
  options: RequestInit & { cookieHeader?: string } = {}
): Promise<T> {
  const { cookieHeader, ...fetchOptions } = options;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SERVICE_KEY || PUBLISHABLE_KEY,
    Prefer: 'return=representation',
    ...((fetchOptions.headers as Record<string, string>) || {}),
  };

  if (cookieHeader) {
    headers.cookie = cookieHeader;
  }

  const res = await fetch(`${BACKEND_URL}/rest/${path}`, {
    ...fetchOptions,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(text || `Backend REST ${res.status}`);
  }
  return text ? (JSON.parse(text) as T) : ([] as unknown as T);
}