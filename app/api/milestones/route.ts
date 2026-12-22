// app/api/milestones/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { backendRest, getAuthenticatedUser } from '@/lib/server-backend';
import type { Milestone } from '@/lib/amplify';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const projectId = req.nextUrl.searchParams.get('project_id');
  if (!projectId) {
    return NextResponse.json(
      { error: 'project_id is required' },
      { status: 400 }
    );
  }

  try {
    const milestones = await backendRest<Milestone[]>(
      `milestones?project_id=eq.${encodeURIComponent(projectId)}&select=*&order=created_at.desc`,
      { cookieHeader: auth.cookieHeader }
    );
    return NextResponse.json(milestones);
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.userId) {
    return NextResponse.json(
      { error: auth.error || 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const created = await backendRest<Milestone[]>('milestones?select=*', {
      method: 'POST',
      cookieHeader: auth.cookieHeader,
      body: JSON.stringify({
        project_id: body.project_id,
        title: body.title,
        description: body.description ?? null,
        commit_sha: body.commit_sha ?? null,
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
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  try {
    const body = await req.json();
    const updated = await backendRest<Milestone[]>(
      `milestones?id=eq.${encodeURIComponent(id)}&select=*`,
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