// app/api/test-cases/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { backendRest, getAuthenticatedUser } from '@/lib/server-backend';
import type { TestCase } from '@/lib/amplify';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const milestoneId = req.nextUrl.searchParams.get('milestone_id');
  if (!milestoneId) {
    return NextResponse.json(
      { error: 'milestone_id is required' },
      { status: 400 }
    );
  }

  try {
    const testCases = await backendRest<TestCase[]>(
      `test_cases?milestone_id=eq.${encodeURIComponent(milestoneId)}&select=*&order=created_at.asc`,
      { cookieHeader: auth.cookieHeader }
    );
    return NextResponse.json(testCases);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const created = await backendRest<TestCase[]>('test_cases?select=*', {
      method: 'POST',
      cookieHeader: auth.cookieHeader,
      body: JSON.stringify({
        milestone_id: body.milestone_id,
        title: body.title,
        expected_behavior: body.expected_behavior,
        target_route: body.target_route ?? '/',
      }),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.userId) {
    return NextResponse.json(
      { error: auth.error || 'Unauthorized' },
      { status: 401 }
    );
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const updated = await backendRest<TestCase[]>(
      `test_cases?id=eq.${encodeURIComponent(id)}&select=*`,
      {
        method: 'PATCH',
        cookieHeader: auth.cookieHeader,
        body: JSON.stringify({
          ...body,
          updated_at: new Date().toISOString(),
        }),
      }
    );
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}