// app/api/projects/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { backendRest, getAuthenticatedUser } from '@/lib/server-backend';
import type { Project } from '@/lib/amplify';

export async function GET(req: NextRequest) {
  const auth = await getAuthenticatedUser(req);
  if (!auth.userId) {
    return NextResponse.json(
      { error: auth.error || 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    const projects = await backendRest<Project[]>(
      `projects?owner_id=eq.${encodeURIComponent(auth.userId)}&select=*&order=created_at.desc`,
      { cookieHeader: auth.cookieHeader }
    );
    return NextResponse.json(projects);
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
    const created = await backendRest<Project[]>('projects?select=*', {
      method: 'POST',
      cookieHeader: auth.cookieHeader,
      body: JSON.stringify({
        owner_id: auth.userId,
        name: body.name,
        public_slug: body.public_slug,
        repo_url: body.repo_url ?? null,
        target_preview_url: body.target_preview_url ?? null,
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