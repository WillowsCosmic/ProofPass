'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    db,
    getSession,
    signOut,
    Project,
    Milestone,
    TestCase,
} from '@/lib/amplify';

export default function DashboardPage() {
    const router = useRouter();
    const [userId, setUserId] = useState<string | null>(null);
    const [projects, setProjects] = useState<Project[]>([]);
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [selectedMilestone, setSelectedMilestone] = useState<Milestone | null>(null);
    const [testCases, setTestCases] = useState<TestCase[]>([]);
    const [error, setError] = useState('');

    // Form states
    const [projectName, setProjectName] = useState('');
    const [projectSlug, setProjectSlug] = useState('');
    const [previewUrl, setPreviewUrl] = useState('');

    const [milestoneTitle, setMilestoneTitle] = useState('');
    const [commitSha, setCommitSha] = useState('');

    const [testTitle, setTestTitle] = useState('');
    const [expectedBehavior, setExpectedBehavior] = useState('');
    const [targetRoute, setTargetRoute] = useState('/');
    const [showPreview, setShowPreview] = useState(false);
    const [probeEvents, setProbeEvents] = useState<
        Array<{ type: string; route: string; timestamp: string; payload: Record<string, unknown> }>
    >([]);
    const [activeRoute, setActiveRoute] = useState<string>('/');

    async function selectProject(proj: Project) {
        setSelectedProject(proj);
        setSelectedMilestone(null);
        setTestCases([]);
        const ms = await db.listMilestones(proj.id);
        setMilestones(ms);
        if (ms.length) {
            await selectMilestone(ms[0]);
        }
    }

    async function selectMilestone(ms: Milestone) {
        setSelectedMilestone(ms);
        const tcs = await db.listTestCases(ms.id);
        setTestCases(tcs);
    }

    async function handleCreateProject(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (!userId) return;
        setError('');
        try {
            const slug = projectSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
            const [created] = await db.createProject({
                owner_id: userId,
                name: projectName.trim(),
                public_slug: slug,
                target_preview_url: previewUrl.trim() || undefined,
            });
            setProjectName('');
            setProjectSlug('');
            setPreviewUrl('');
            await refreshProjects();
            if (created) await selectProject(created);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to create project');
        }
    }

    async function handleCreateMilestone(e: React.FormEvent) {
        e.preventDefault();
        if (!selectedProject) return;
        setError('');
        try {
            const [created] = await db.createMilestone({
                project_id: selectedProject.id,
                title: milestoneTitle.trim(),
                commit_sha: commitSha.trim() || undefined,
            });
            setMilestoneTitle('');
            setCommitSha('');
            const ms = await db.listMilestones(selectedProject.id);
            setMilestones(ms);
            if (created) await selectMilestone(created);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to create milestone');
        }
    }

    async function handleCreateTestCase(e: React.FormEvent) {
        e.preventDefault();
        if (!selectedMilestone) return;
        setError('');
        try {
            await db.createTestCase({
                milestone_id: selectedMilestone.id,
                title: testTitle.trim(),
                expected_behavior: expectedBehavior.trim(),
                target_route: targetRoute.trim() || '/',
            });
            setTestTitle('');
            setExpectedBehavior('');
            setTargetRoute('/');
            await selectMilestone(selectedMilestone);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to add test case');
        }
    }

    async function toggleTestStatus(tc: TestCase, status: TestCase['status']) {
        try {
            await db.updateTestCaseStatus(tc.id, status);
            if (selectedMilestone) await selectMilestone(selectedMilestone);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to update test case');
        }
    }

    async function handleVerifyMilestone() {
        if (!selectedMilestone || !selectedProject || !userId) return;
        setError('');
        try {
            // 1. Fetch existing audit chain for this milestone to link prev_event_hash
            const existingEvents = await db.listAuditEvents(selectedMilestone.id);
            const lastHash =
                existingEvents.length > 0
                    ? existingEvents[existingEvents.length - 1].event_hash
                    : '0000000000000000000000000000000000000000000000000000000000000000';

            // 2. Call server-side /api/certify to hash & sign with AWS KMS
            const res = await fetch('/api/certify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    project: selectedProject,
                    milestone: selectedMilestone,
                    testCases,
                    prevEventHash: lastHash,
                    actorId: userId,
                }),
            });

            const rawText = await res.text();
            let signed;
            try {
                signed = JSON.parse(rawText);
            } catch {
                throw new Error(
                    `/api/certify returned HTTP ${res.status} (HTML instead of JSON). Check that app/api/certify/route.ts exists and @aws-sdk/client-kms is installed.`
                );
            }

            if (!res.ok) throw new Error(signed.error || 'KMS signing failed');

            // 3. Append tamper-evident entry to audit_events
            await db.appendAuditEvent({
                project_id: selectedProject.id,
                milestone_id: selectedMilestone.id,
                actor_id: userId,
                event_type: 'MILESTONE_CERTIFIED',
                payload: signed.canonicalPayload,
                prev_event_hash: signed.prevEventHash,
                event_hash: signed.certificateHash,
                kms_signature: signed.kmsSignature,
            });

            // 4. Update milestone with cryptographic proof
            await db.updateMilestoneStatus(selectedMilestone.id, 'VERIFIED', {
                verified_at: signed.verifiedAt,
                certificate_hash: signed.certificateHash,
                kms_signature: signed.kmsSignature,
                kms_key_id: signed.kmsKeyId,
            });

            const ms = await db.listMilestones(selectedProject.id);
            setMilestones(ms);
            const updated = ms.find((m) => m.id === selectedMilestone.id);
            if (updated) setSelectedMilestone(updated);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to verify milestone');
        }
    }

    async function refreshProjects() {
        try {
            const list = await db.listProjects();
            setProjects(list);
            if (list.length && !selectedProject) {
                await selectProject(list[0]);
            }
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to load projects');
        }
    }

    useEffect(() => {
        (async () => {
            const session = await getSession();
            if (!session?.userId) {
                router.push('/login');
                return;
            }
            setUserId(session.userId);
            await refreshProjects();
        })();
    }, [router]);

    async function handleGenerateAiTests() {
        if (!selectedMilestone || !selectedProject) return;
        setError('');
        try {
            const res = await fetch('/api/generate-tests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    projectName: selectedProject.name,
                    milestoneTitle: selectedMilestone.title,
                    commitSha: selectedMilestone.commit_sha,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'AI generation failed');

            for (const tc of data.tests || []) {
                await db.createTestCase({
                    milestone_id: selectedMilestone.id,
                    title: tc.title,
                    expected_behavior: tc.expected_behavior,
                    target_route: tc.target_route || '/',
                });
            }
            await selectMilestone(selectedMilestone);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to generate AI test cases');
        }
    }

    useEffect(() => {
        function handleProbeMessage(event: MessageEvent) {
            if (event.data?.source !== 'proofpass-probe') return;
            const { type, route, timestamp, payload } = event.data;
            if (route) setActiveRoute(route);
            setProbeEvents((prev) => [{ type, route, timestamp, payload }, ...prev].slice(0, 20));
        }
        window.addEventListener('message', handleProbeMessage);
        return () => window.removeEventListener('message', handleProbeMessage);
    }, []);

    async function handleAttachEvidence(tcId: string) {
        try {
            await db.updateTestCaseEvidence(tcId, {
                captured_at: new Date().toISOString(),
                active_route: activeRoute,
                error_count: probeEvents.filter((e) => e.type !== 'ROUTE_CHANGE').length,
                events: probeEvents.slice(0, 10),
            });
            if (selectedMilestone) await selectMilestone(selectedMilestone);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Failed to attach evidence');
        }
    }

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100">
            <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <span className="text-lg font-bold text-emerald-400">ProofPass</span>
                    <span className="text-xs rounded bg-slate-800 px-2 py-0.5 text-slate-300">Workspace</span>
                </div>
                <button
                    onClick={async () => {
                        await signOut();
                        router.push('/login');
                    }}
                    className="text-xs text-slate-400 hover:text-white"
                >
                    Sign Out
                </button>
            </header>

            {error && (
                <div className="mx-6 mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-2 text-xs text-red-200">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6">
                {/* Column 1: Projects */}
                <section className="lg:col-span-3 space-y-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                        <h2 className="text-sm font-semibold mb-3">New Project</h2>
                        <form onSubmit={handleCreateProject} className="space-y-2.5">
                            <input
                                placeholder="Project Name"
                                value={projectName}
                                onChange={(e) => setProjectName(e.target.value)}
                                required
                                className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <input
                                placeholder="Public Slug (e.g. acme-portal)"
                                value={projectSlug}
                                onChange={(e) => setProjectSlug(e.target.value)}
                                required
                                className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <input
                                placeholder="Staging URL (optional)"
                                value={previewUrl}
                                onChange={(e) => setPreviewUrl(e.target.value)}
                                className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <button className="w-full rounded bg-emerald-600 hover:bg-emerald-500 py-1.5 text-xs font-semibold">
                                Create Project
                            </button>
                        </form>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                        <h2 className="text-sm font-semibold">Your Projects</h2>
                        {projects.length === 0 && <p className="text-xs text-slate-500">No projects yet.</p>}
                        {projects.map((p) => (
                            <div
                                key={p.id}
                                onClick={() => selectProject(p)}
                                className={`cursor-pointer rounded-lg border p-2.5 text-xs transition ${selectedProject?.id === p.id ? 'border-emerald-500 bg-emerald-950/30' : 'border-slate-800 hover:border-slate-700' }`} > <div className="font-semibold">{p.name}</div> <div className="text-slate-400 mt-0.5">/verify/{p.public_slug}</div> </div> ))} </div> </section>  {/* Column 2: Milestones */} <section className="lg:col-span-4 space-y-4"> {selectedProject ? ( <> <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3"> <div> <h2 className="text-base font-bold">{selectedProject.name}</h2> <p className="text-xs text-slate-400">Slug: {selectedProject.public_slug}</p> </div> <div className="flex flex-wrap items-center gap-2"> <Link href={`/verify/${selectedProject.public_slug}`}
                                        target="_blank"
                                        className="rounded border border-emerald-600 px-2.5 py-1 text-xs text-emerald-400 hover:bg-emerald-950"
                                    >
                                        Open Public Certificate ↗
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setShowPreview((v) => !v)}
                                        className="rounded border border-sky-600/70 bg-sky-950/50 hover:bg-sky-900/50 px-2.5 py-1 text-xs font-medium text-sky-300"
                                    >
                                        {showPreview ? 'Hide Staging Preview' : 'Split-Screen Preview'}
                                    </button>
                                </div>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                                <h3 className="text-sm font-semibold mb-3">Add Milestone</h3>
                                <form onSubmit={handleCreateMilestone} className="space-y-2.5">
                                    <input
                                        placeholder="Milestone Title (e.g. Sprint 1 Checkout)"
                                        value={milestoneTitle}
                                        onChange={(e) => setMilestoneTitle(e.target.value)}
                                        required
                                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                                    />
                                    <input
                                        placeholder="Git Commit SHA (optional)"
                                        value={commitSha}
                                        onChange={(e) => setCommitSha(e.target.value)}
                                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                                    />
                                    <button className="w-full rounded bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-semibold">
                                        + Add Milestone
                                    </button>
                                </form>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
                                <h3 className="text-sm font-semibold">Milestones</h3>
                                {milestones.map((m) => (
                                    <div
                                        key={m.id}
                                        onClick={() => selectMilestone(m)}
                                        className={`cursor-pointer rounded-lg border p-3 text-xs transition ${selectedMilestone?.id === m.id
                                            ? 'border-emerald-500 bg-emerald-950/30'
                                            : 'border-slate-800 hover:border-slate-700'
                                            }`}
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold">{m.title}</span>
                                            <span
                                                className={`rounded px-2 py-0.5 text-[10px] font-bold ${m.status === 'VERIFIED'
                                                    ? 'bg-emerald-900 text-emerald-300'
                                                    : 'bg-amber-900/60 text-amber-300'
                                                    }`}
                                            >
                                                {m.status}
                                            </span>
                                        </div>
                                        {m.commit_sha && (
                                            <div className="text-slate-400 font-mono mt-1">Commit: {m.commit_sha}</div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </>
                    ) : (
                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-xs text-slate-400">
                            Select or create a project on the left to manage milestones.
                        </div>
                    )}
                </section>

                {/* Column 3: Test Cases & Certification */}
                <section className="lg:col-span-5 space-y-4">
                    {selectedMilestone ? (
                        <>
                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex items-center justify-between">
                                <div>
                                    <h3 className="text-base font-bold">{selectedMilestone.title}</h3>
                                    <p className="text-xs text-slate-400">
                                        {testCases.filter((t) => t.status === 'PASS').length} / {testCases.length} checks passed
                                    </p>
                                </div>
                                <button
                                    onClick={handleVerifyMilestone}
                                    disabled={testCases.length === 0 || testCases.some((t) => t.status !== 'PASS')}
                                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3 py-2 text-xs font-semibold text-white"
                                >
                                    {selectedMilestone.status === 'VERIFIED' ? 'Re-Certify Milestone' : 'Certify & Publish'}
                                </button>
                            </div>

                            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                                <h4 className="text-sm font-semibold mb-3">Add Acceptance Test Case</h4>
                                <form onSubmit={handleCreateTestCase} className="space-y-2.5">
                                    <input
                                        placeholder="Test Title (e.g. User login redirects to dashboard)"
                                        value={testTitle}
                                        onChange={(e) => setTestTitle(e.target.value)}
                                        required
                                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                                    />
                                    <input
                                        placeholder="Expected Behavior"
                                        value={expectedBehavior}
                                        onChange={(e) => setExpectedBehavior(e.target.value)}
                                        required
                                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                                    />
                                    <input
                                        placeholder="Target Route (e.g. /login)"
                                        value={targetRoute}
                                        onChange={(e) => setTargetRoute(e.target.value)}
                                        className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs"
                                    />
                                    <button className="w-full rounded bg-slate-800 hover:bg-slate-700 py-1.5 text-xs font-semibold">
                                        + Add Test Case
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleGenerateAiTests}
                                        className="w-full rounded border border-indigo-600/70 bg-indigo-950/50 hover:bg-indigo-900/50 py-1.5 text-xs font-semibold text-indigo-300"
                                    >
                                        Generate 3 Tests with AI
                                    </button>
                                </form>
                            </div>

                            <div className="space-y-2">
                                {testCases.map((tc) => (
                                    <div
                                        key={tc.id}
                                        className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex items-start justify-between gap-4"
                                    >
                                        <div className="text-xs">
                                            <div className="font-semibold text-slate-100">{tc.title}</div>
                                            <div className="text-slate-400 mt-0.5">{tc.expected_behavior}</div>
                                            <div className="text-slate-500 font-mono mt-1">Route: {tc.target_route}</div>
                                        </div>
                                        <div className="flex gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleAttachEvidence(tc.id)}
                                                className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                                            >
                                                Attach Probe
                                            </button>
                                            <button
                                                onClick={() => toggleTestStatus(tc, 'PASS')}
                                                className={`rounded px-2.5 py-1 text-xs font-semibold ${tc.status === 'PASS'
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-800 text-slate-300 hover:bg-emerald-950'
                                                    }`}
                                            >
                                                PASS
                                            </button>
                                            <button
                                                onClick={() => toggleTestStatus(tc, 'FAIL')}
                                                className={`rounded px-2.5 py-1 text-xs font-semibold ${tc.status === 'FAIL'
                                                    ? 'bg-red-600 text-white'
                                                    : 'bg-slate-800 text-slate-300 hover:bg-red-950'
                                                    }`}
                                            >
                                                FAIL
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </>
                    ) : (
                        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-xs text-slate-400">
                            Select a milestone to add acceptance criteria and run Pass/Fail checks.
                        </div>
                    )}
                </section>
            </div>

            {showPreview && selectedProject && (
                <section className="mx-6 mb-6 grid grid-cols-1 lg:grid-cols-3 gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-4">
                    <div className="lg:col-span-2 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">
                                Live Staging Preview — <span className="font-mono text-sky-400">{activeRoute}</span>
                            </span>
                            <span className="font-mono text-slate-500 truncate max-w-xs">
                                {selectedProject.target_preview_url || 'No staging URL configured'}
                            </span>
                        </div>
                        {selectedProject.target_preview_url ? (
                            <iframe
                                src={selectedProject.target_preview_url}
                                title="Staging Preview"
                                className="w-full h-[460px] rounded-xl border border-slate-700 bg-white"
                                sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
                            />
                        ) : (
                            <div className="flex h-[460px] items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950 text-xs text-slate-400">
                                Add a Staging URL to this project to inspect it live side-by-side.
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-200">
                                Probe Telemetry ({probeEvents.length})
                            </span>
                            <button
                                type="button"
                                onClick={() => setProbeEvents([])}
                                className="text-slate-400 hover:text-slate-200"
                            >
                                Clear
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto h-[460px] rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2 text-[11px] font-mono">
                            {probeEvents.length === 0 ? (
                                <p className="text-slate-500">
                                    Waiting for events from <code className="text-slate-300">/probe.js</code>...
                                </p>
                            ) : (
                                probeEvents.map((ev, idx) => (
                                    <div key={idx} className="rounded border border-slate-800 bg-slate-900 p-2 space-y-1">
                                        <div className="flex items-center justify-between">
                                            <span
                                                className={
                                                    ev.type === 'ROUTE_CHANGE'
                                                        ? 'text-sky-400 font-bold'
                                                        : 'text-rose-400 font-bold'
                                                }
                                            >
                                                {ev.type}
                                            </span>
                                            <span className="text-slate-500">
                                                {new Date(ev.timestamp).toLocaleTimeString()}
                                            </span>
                                        </div>
                                        <div className="text-slate-400 break-all">{ev.route}</div>
                                        <div className="text-slate-300 break-all">{JSON.stringify(ev.payload)}</div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </section>
            )}
        </div>
    );
}