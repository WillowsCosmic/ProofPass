// lib/amplify.ts
import { createClient } from '@aws-amplifygen3/backend-client-js';

export const AMPLIFY_BACKEND_URL =
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_URL || 'http://localhost:3001';
export const AMPLIFY_BACKEND_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY || 'hpk_v1.local';

export const amplify = createClient(
  AMPLIFY_BACKEND_URL,
  AMPLIFY_BACKEND_PUBLISHABLE_KEY
);

export interface Project {
  id: string;
  owner_id: string;
  name: string;
  repo_url: string | null;
  target_preview_url: string | null;
  public_slug: string;
  created_at: string;
  updated_at: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string | null;
  commit_sha: string | null;
  status: 'DRAFT' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED';
  certificate_hash: string | null;
  kms_signature: string | null;
  kms_key_id: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TestCase {
  id: string;
  milestone_id: string;
  title: string;
  expected_behavior: string;
  target_route: string;
  status: 'PENDING' | 'PASS' | 'FAIL';
  evidence_json: Record<string, unknown>;
  screenshot_url: string | null;
  tester_notes: string | null;
  created_at: string;
  updated_at: string;
}
export interface AuditEvent {
  id: string;
  project_id: string;
  milestone_id: string | null;
  actor_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  prev_event_hash: string;
  event_hash: string;
  kms_signature: string | null;
  created_at: string;
}

// --- Better Auth Helpers ---

function extractUserId(payload: unknown): string | null {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const p = payload as any;
  const uid =
    p?.user?.id ||
    p?.session?.userId ||
    p?.data?.user?.id ||
    p?.data?.session?.userId ||
    p?.userId ||
    null;
  return uid ? String(uid) : null;
}

export async function signUpEmail(email: string, password: string, name: string) {
  const res = await fetch(`${AMPLIFY_BACKEND_URL}/auth/sign-up/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    },
    credentials: 'include',
    body: JSON.stringify({ email, password, name }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Sign-up failed');
  const uid = extractUserId(data);
  const token = data?.token || data?.session?.token || data?.data?.token;
  if (typeof window !== 'undefined') {
    if (uid) sessionStorage.setItem('proofpass_uid', uid);
    if (token) sessionStorage.setItem('proofpass_token', String(token));
  }
  return data;
}

export async function signInEmail(email: string, password: string) {
  const res = await fetch(`${AMPLIFY_BACKEND_URL}/auth/sign-in/email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    },
    credentials: 'include',
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Sign-in failed');
  const uid = extractUserId(data);
  const token = data?.token || data?.session?.token || data?.data?.token;
  if (typeof window !== 'undefined') {
    if (uid) sessionStorage.setItem('proofpass_uid', uid);
    if (token) sessionStorage.setItem('proofpass_token', String(token));
  }
  return data;
}

export async function getSession() {
  try {
    const res = await fetch(`${AMPLIFY_BACKEND_URL}/auth/get-session`, {
      headers: {
        apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      },
      credentials: 'include',
    });
    if (res.ok) {
      const data = await res.json();
      const uid = extractUserId(data);
      if (uid) return { userId: uid };
    }
  } catch {
    // Fall through to cached session user ID
  }

  if (typeof window !== 'undefined') {
    const cachedUid = sessionStorage.getItem('proofpass_uid');
    if (cachedUid) return { userId: cachedUid };
  }
  return null;
}

export async function signOut() {
  if (typeof window !== 'undefined') {
    sessionStorage.removeItem('proofpass_uid');
    sessionStorage.removeItem('proofpass_token');
  }
  await fetch(`${AMPLIFY_BACKEND_URL}/auth/sign-out`, {
    method: 'POST',
    headers: {
      apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    },
    credentials: 'include',
  });
}

// --- Public Unauthenticated Helper (for /verify/[slug]) ---

export async function anonRestQuery<T>(path: string): Promise<T> {
  const res = await fetch(`${AMPLIFY_BACKEND_URL}/rest/${path}`, {
    headers: {
      'Content-Type': 'application/json',
      apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`REST ${res.status}: ${errText}`);
  }
  return res.json();
}
async function authedRest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${AMPLIFY_BACKEND_URL}/rest/${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      apikey: AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      Prefer: 'return=representation',
      ...((options.headers as Record<string, string>) || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(text || `REST ${res.status}`);
  }
  return text ? (JSON.parse(text) as T) : ([] as unknown as T);
}
// --- Domain Queries via Official SDK Query Builder ---

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const client = amplify as any;

export const db = {
  listProjects: async (): Promise<Project[]> => {
    const { data, error } = await client
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data as Project[]) || [];
  },

  createProject: async (payload: {
    owner_id: string;
    name: string;
    public_slug: string;
    repo_url?: string;
    target_preview_url?: string;
  }): Promise<Project[]> => {
    const { data, error } = await client
      .from('projects')
      .insert(payload)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as Project[]) || [];
  },

  listMilestones: async (projectId: string): Promise<Milestone[]> => {
    const { data, error } = await client
      .from('milestones')
      .select('*')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data as Milestone[]) || [];
  },

  createMilestone: async (payload: {
    project_id: string;
    title: string;
    description?: string;
    commit_sha?: string;
  }): Promise<Milestone[]> => {
    const { data, error } = await client
      .from('milestones')
      .insert(payload)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as Milestone[]) || [];
  },


  listTestCases: async (milestoneId: string): Promise<TestCase[]> => {
    const { data, error } = await client
      .from('test_cases')
      .select('*')
      .eq('milestone_id', milestoneId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data as TestCase[]) || [];
  },

  createTestCase: async (payload: {
    milestone_id: string;
    title: string;
    expected_behavior: string;
    target_route?: string;
  }): Promise<TestCase[]> => {
    const { data, error } = await client
      .from('test_cases')
      .insert(payload)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as TestCase[]) || [];
  },
  updateTestCaseStatus: async (
    id: string,
    status: TestCase['status']
  ): Promise<TestCase[]> => {
    const { data, error } = await client
      .from('test_cases')
      .update({
        status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as TestCase[]) || [];
  },

  updateTestCaseEvidence: async (
    id: string,
    evidence_json: Record<string, unknown>
  ): Promise<TestCase[]> => {
    const { data, error } = await client
      .from('test_cases')
      .update({
        evidence_json,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as TestCase[]) || [];
  },

  // Public unauthenticated lookup for /verify/[slug]
  getPublicCertificate: async (slug: string) => {
    const projects = await anonRestQuery<Project[]>(
      `projects?public_slug=eq.${encodeURIComponent(slug)}&select=*`
    );
    if (!projects.length) return null;
    const project = projects[0];
    const milestones = await anonRestQuery<Milestone[]>(
      `milestones?project_id=eq.${project.id}&status=eq.VERIFIED&select=*&order=verified_at.desc`
    );
    return { project, milestones };
  },
listAuditEvents: async (milestoneId: string): Promise<AuditEvent[]> => {
    const { data, error } = await client
      .from('audit_events')
      .select('*')
      .eq('milestone_id', milestoneId)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    return (data as AuditEvent[]) || [];
  },

  appendAuditEvent: async (payload: {
    project_id: string;
    milestone_id: string;
    actor_id: string;
    event_type: string;
    payload: Record<string, unknown>;
    prev_event_hash: string;
    event_hash: string;
    kms_signature: string;
  }): Promise<AuditEvent[]> => {
    const { data, error } = await client
      .from('audit_events')
      .insert(payload)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as AuditEvent[]) || [];
  },

  updateMilestoneStatus: async (
    id: string,
    status: Milestone['status'],
    extra: Partial<Milestone> = {}
  ): Promise<Milestone[]> => {
    const { data, error } = await client
      .from('milestones')
      .update({
        status,
        updated_at: new Date().toISOString(),
        ...extra,
      })
      .eq('id', id)
      .select('*');
    if (error) throw new Error(error.message);
    return (data as Milestone[]) || [];
  },
};