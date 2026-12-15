'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { db, anonRestQuery, Project, Milestone, TestCase } from '@/lib/amplify';

function CertificateContent() {
    const params = useParams<{ slug: string }>();
    const [project, setProject] = useState<Project | null>(null);
    const [milestones, setMilestones] = useState<Milestone[]>([]);
    const [testsByMilestone, setTestsByMilestone] = useState<Record<string, TestCase[]>>({});
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!params?.slug) return;
        (async () => {
            try {
                const cert = await db.getPublicCertificate(params.slug);
                if (cert) {
                    setProject(cert.project);
                    setMilestones(cert.milestones);
                    const map: Record<string, TestCase[]> = {};
                    for (const m of cert.milestones) {
                        map[m.id] = await anonRestQuery<TestCase[]>(
                            `test_cases?milestone_id=eq.${m.id}&select=*&order=created_at.asc`
                        );
                    }
                    setTestsByMilestone(map);
                }
            } finally {
                setLoading(false);
            }
        })();
    }, [params?.slug]);

    if (loading) {
        return <main className="min-h-screen bg-slate-950 text-slate-300 p-8">Loading certificate...</main>;
    }

    if (!project) {
        return <main className="min-h-screen bg-slate-950 text-slate-300 p-8">Certificate not found.</main>;
    }

    return (
        <main className="min-h-screen bg-slate-950 text-slate-100 py-12 px-4">
            <div className="max-w-3xl mx-auto space-y-8">
                <div className="rounded-2xl border border-emerald-700/60 bg-slate-900 p-6">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                            ProofPass Living Verification Certificate
                        </span>
                        <span className="rounded-full bg-emerald-950 border border-emerald-700 px-3 py-0.5 text-xs text-emerald-300">
                            Publicly Auditable
                        </span>
                    </div>
                    <h1 className="text-3xl font-bold mt-2">{project.name}</h1>
                    {project.target_preview_url && (
                        <p className="text-xs text-slate-400 mt-1">
                            Staging Target: <span className="font-mono">{project.target_preview_url}</span>
                        </p>
                    )}
                </div>

                {milestones.length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">
                        No milestones have been certified and published for this project yet.
                    </div>
                ) : (
                    milestones.map((m) => (
                        <section key={m.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <h2 className="text-xl font-bold">{m.title}</h2>
                                    {m.commit_sha && (
                                        <p className="text-xs font-mono text-slate-400 mt-1">Commit SHA: {m.commit_sha}</p>
                                    )}
                                </div>
                                <span className="rounded bg-emerald-900/70 px-2.5 py-1 text-xs font-bold text-emerald-300">
                                    VERIFIED
                                </span>
                            </div>

                            {m.verified_at && (
                                <p className="text-xs text-slate-400">
                                    Certified at: {new Date(m.verified_at).toLocaleString()}
                                </p>
                            )}

                            {m.certificate_hash && (
                                <div className="rounded-xl border border-emerald-800/60 bg-slate-950 p-3.5 space-y-1.5 text-xs font-mono">
                                    <div className="text-emerald-400 font-sans font-semibold">
                                        Cryptographic Proof (AWS KMS ECDSA_SHA_256)
                                    </div>
                                    <div className="text-slate-400 break-all">
                                        <span className="text-slate-500">SHA-256 Digest: </span>
                                        {m.certificate_hash}
                                    </div>
                                    {m.kms_key_id && (
                                        <div className="text-slate-400 break-all">
                                            <span className="text-slate-500">KMS Key ID: </span>
                                            {m.kms_key_id}
                                        </div>
                                    )}
                                    {m.kms_signature && (
                                        <div className="text-slate-400 break-all">
                                            <span className="text-slate-500">Signature: </span>
                                            {m.kms_signature}
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="space-y-2 pt-2 border-t border-slate-800">
                                <h3 className="text-xs font-semibold uppercase text-slate-400">Verified Acceptance Criteria</h3>
                                {(testsByMilestone[m.id] || []).map((tc) => (
                                    <div
                                        key={tc.id}
                                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                                    >
                                        <div>
                                            <div className="font-medium">{tc.title}</div>
                                            <div className="text-slate-400">{tc.expected_behavior}</div>
                                        </div>
                                        <span className="rounded bg-emerald-950 border border-emerald-700 px-2 py-0.5 font-bold text-emerald-400">
                                            {tc.status}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    ))
                )}
            </div>
        </main>
    );
}

export default function PublicCertificatePage() {
    return (
        <Suspense fallback={<main className="min-h-screen bg-slate-950 text-slate-300 p-8">Loading certificate...</main>}>
            <CertificateContent />
        </Suspense>
    );
}