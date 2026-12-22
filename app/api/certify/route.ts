// app/api/certify/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { KMSClient, SignCommand } from '@aws-sdk/client-kms';

const kms = new KMSClient({
  region: process.env.AWS_REGION || 'ap-south-1',
  ...(process.env.KMS_SIGNER_ACCESS_KEY_ID &&
  process.env.KMS_SIGNER_SECRET_ACCESS_KEY
    ? {
        credentials: {
          accessKeyId: process.env.KMS_SIGNER_ACCESS_KEY_ID,
          secretAccessKey: process.env.KMS_SIGNER_SECRET_ACCESS_KEY,
        },
      }
    : {}),
});

export async function POST(req: NextRequest) {
  try {
    const keyId = process.env.PROOF_PASS_KMS_KEY_ID;
    if (!keyId) {
      return NextResponse.json(
        { error: 'PROOF_PASS_KMS_KEY_ID is not set in environment variables' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { project, milestone, testCases, prevEventHash, actorId } = body;

    if (!project?.id || !milestone?.id || !Array.isArray(testCases)) {
      return NextResponse.json(
        { error: 'Missing project, milestone, or testCases payload' },
        { status: 400 }
      );
    }

    const verifiedAt = new Date().toISOString();
    const previousHash =
      prevEventHash ||
      '0000000000000000000000000000000000000000000000000000000000000000';

    // Canonical snapshot of certified state
    const canonicalPayload = {
      projectId: project.id,
      projectSlug: project.public_slug,
      milestoneId: milestone.id,
      milestoneTitle: milestone.title,
      commitSha: milestone.commit_sha || null,
      verifiedAt,
      actorId: actorId || project.owner_id,
      prevEventHash: previousHash,
      checks: testCases.map(
        (tc: { id: string; title: string; status: string; target_route: string }) => ({
          id: tc.id,
          title: tc.title,
          status: tc.status,
          route: tc.target_route,
        })
      ),
    };

    const digestBuffer = crypto
      .createHash('sha256')
      .update(JSON.stringify(canonicalPayload))
      .digest();

    const certificateHash = digestBuffer.toString('hex');

    // Sign the 32-byte SHA-256 digest using ECC_NIST_P256 in AWS KMS
    const signResult = await kms.send(
      new SignCommand({
        KeyId: keyId,
        Message: digestBuffer,
        MessageType: 'DIGEST',
        SigningAlgorithm: 'ECDSA_SHA_256',
      })
    );

    if (!signResult.Signature) {
      throw new Error('AWS KMS returned an empty signature');
    }

    const kmsSignature = Buffer.from(signResult.Signature).toString('base64');

    return NextResponse.json({
      certificateHash,
      kmsSignature,
      kmsKeyId: keyId,
      verifiedAt,
      prevEventHash: previousHash,
      canonicalPayload,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'KMS certification failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}