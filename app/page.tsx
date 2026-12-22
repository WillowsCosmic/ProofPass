import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center px-6">
      <div className="max-w-xl w-full text-center space-y-6">
        <span className="inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          AWS KMS Verified QA Certificates
        </span>
        <h1 className="text-4xl font-bold tracking-tight">ProofPass</h1>
        <p className="text-slate-400 text-sm sm:text-base">
          Generate AI acceptance tests, verify milestones in split-screen, and
          publish cryptographically signed audit certificates.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            href="/dashboard"
            className="rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 transition"
          >
            Open Dashboard
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-900 transition"
          >
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}