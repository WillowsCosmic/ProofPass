// app/api/auth/sign-in/route.ts
import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL =
  process.env.AMPLIFY_BACKEND_URL ||
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL ||
  '';
const PUBLISHABLE_KEY =
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY ||
  '';

export async function POST(req: NextRequest) {
  const body = await req.text();
  const res = await fetch(`${BACKEND_URL}/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: PUBLISHABLE_KEY,
    },
    body,
    cache: 'no-store',
  });

  const data = await res.text();
  const response = new NextResponse(data, {
    status: res.status,
    headers: { 'Content-Type': 'application/json' },
  });

  // Forward the exact signed Set-Cookie header(s) from Better Auth
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie')].filter(Boolean) as string[];

  for (const cookie of setCookies) {
    // Strip the backend's Domain attribute so the browser stores it on preview-xtvt--proofpass.amplify.app
    response.headers.append(
      'set-cookie',
      cookie.replace(/;\s*Domain=[^;]+/i, '')
    );
  }

  return response;
}