// app/api/audit-events/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { backendRest, getAuthenticatedUser } from '@/lib/server-backend';
import type { AuditEvent } from '@/lib/amplify';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.userId) {
    return NextResponse.json(
      { error: auth.error || 'Unauthorized' },
      { status: 401 }
    );
  }

  const milestoneId = req.nextUrl.searchParams.get('milestone_id');
  if (!milestoneId) {
    return NextResponse.json(
      { error: 'milestone_id is required' },
      { status: 400 }
    );
  }

  try {
    const events = await backendRest<AuditEvent[]>(
      `audit_events?milestone_id=eq.${encodeURIComponent(milestoneId)}&select=*&order=created_at.asc`,
      { cookieHeader: auth.cookieHeader }
    );
    return NextResponse.json(events);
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
    const created = await backendRest<AuditEvent[]>('audit_events?select=*', {
      method: 'POST',
      cookieHeader: auth.cookieHeader,
      body: JSON.stringify({
        project_id: body.project_id,
        milestone_id: body.milestone_id,
        actor_id: auth.userId,
        event_type: body.event_type,
        payload: body.payload,
        prev_event_hash: body.prev_event_hash,
        event_hash: body.event_hash,
        kms_signature: body.kms_signature,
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