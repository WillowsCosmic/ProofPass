# ProofPass
 
**Cryptographically verifiable living acceptance certificates for software milestones.**
 
ProofPass turns staging previews and manual/telemetry-backed QA checks into tamper-evident, publicly auditable certificates signed with **AWS KMS (ECDSA P-256 / SHA-256)**.
 
- **Live Preview:** https://preview-xtvt--proofpass.amplify.app
- **Sample Public Certificate:** https://preview-xtvt--proofpass.amplify.app/verify/intervox
 
---
 
## Features
 
- **Workspace & Project Management:** Create projects with custom public slugs, Git repo links, and staging preview URLs.
- **Milestone & Acceptance Criteria Tracking:** Group test cases under milestones (with optional Git commit SHAs) and toggle `PASS` / `FAIL` states.
- **Live Staging Preview & Telemetry Probe:** Embed an HTTPS staging app that permits framing in the split-screen preview and stream runtime events to the dashboard using `/probe.js`.
- **AWS KMS Cryptographic Signing:** Canonicalize certified milestone snapshots, compute a SHA-256 digest, and sign it with AWS KMS (`ECDSA_SHA_256` on `ECC_NIST_P256`).
- **Publicly Auditable Certificates:** Share a read-only `/verify/[slug]` URL showing the verification status, timestamp, SHA-256 digest, KMS Key ID, signature, and all passed criteria.
 
---
 
## Architecture
 
ProofPass uses a **Next.js Backend-for-Frontend (BFF)** proxy pattern deployed on **AWS Amplify Gen 3**:
 
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend:** Amplify Gen 3 with PostgreSQL (RLS enabled) and a PostgREST-compatible Data API
- **Authentication:** Better Auth session cookies proxied through same-origin `/api/auth/*` routes
- **Signing:** AWS KMS (`@aws-sdk/client-kms`) via `/api/certify`
 
### Why the BFF Proxy?
 
Client requests go through same-origin Next.js API routes (`app/api/*`). This lets Better Auth's signed `Set-Cookie` headers work on the app domain without cross-origin CORS issues. The server routes enforce authentication and ownership (`owner_id`) before calling the Data API.
 
### Key API Routes
 
| Route | Purpose |
| :--- | :--- |
| `POST /api/auth/sign-in` | Proxies Better Auth sign-in and forwards session cookies on the same origin |
| `GET`, `POST /api/projects` | Lists and creates projects owned by the authenticated user |
| `/api/milestones` | Manages milestones per project |
| `/api/test-cases` | Manages acceptance criteria and `PASS` / `FAIL` updates |
| `POST /api/certify` | Computes the canonical SHA-256 digest and signs it with AWS KMS |
| `/api/audit-events` | Appends certification and verification audit records |
 
---
 
## Live Telemetry Integration (`/probe.js`)
 
To capture runtime events from your staging app inside the **Live Staging Preview** iframe, add the probe script to that app.
 
**Plain HTML / Vite:**
 
```html
<script src="https://preview-xtvt--proofpass.amplify.app/probe.js" defer></script>
```
 
**Next.js (App Router):**
 
```tsx
import Script from 'next/script';
 
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Script
          src="https://preview-xtvt--proofpass.amplify.app/probe.js"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
```
 
Your staging app must allow iframe embedding by ProofPass. Do not send `X-Frame-Options: DENY` or `SAMEORIGIN`. If you use a Content Security Policy, include:
 
```
Content-Security-Policy: frame-ancestors https://preview-xtvt--proofpass.amplify.app
```
 
---
 
## Environment Variables
 
Set these in `.env.local` for local development and in **Amplify Console → Environment variables (`preview`)** for deployment:
 
```env
# Amplify Gen 3 backend
NEXT_PUBLIC_AMPLIFY_BACKEND_URL=https://<your-backend-url>
NEXT_PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY=<your-publishable-key>
 
# AWS KMS signing
AWS_REGION=ap-south-1
PROOF_PASS_KMS_KEY_ID=<your-ecc-nist-p256-key-id>
 
# Scoped IAM signer credentials (works around Amplify runtime session policy limits)
KMS_SIGNER_ACCESS_KEY_ID=<your-access-key-id>
KMS_SIGNER_SECRET_ACCESS_KEY=<your-secret-access-key>
```
 
---
 
## Database Setup
 
SQL migrations live in `migrations/` and are applied automatically by `aws amplifygen3 deploy`.
 
Core tables:
 
- `public.projects`
- `public.milestones`
- `public.test_cases`
- `public.audit_events`
 
If the Data API returns `42501` (insufficient privilege) errors, check the `GRANT` statements and RLS policies, and fix them in a new migration (see `migrations/20261222160500_fix_core_table_grants.sql`).
 
---
 
## Deployment
 
Deploy the backend migrations and the Next.js app to the preview environment:
 
```bash
aws amplifygen3 deploy
```
 
To view deployment logs:
 
```bash
aws amplifygen3 logs get --log-type deployment --deployment-id <DEPLOYMENT_ID> --app proofpass --env preview
```
 
---
 
## Security Notes
 
- Scope the `proofpass-kms-signer` IAM user to `kms:Sign`, `kms:Verify`, `kms:GetPublicKey`, and `kms:DescribeKey` on the ProofPass KMS key ARN only.
- Never commit `.env.local` or IAM access keys.
- **Known limitation:** the current `anon` table grants are broad. Before production use, revoke direct `anon` write access and route writes through privileged server-side execution (for example, SigV4-signed requests in `backendRest`).
 