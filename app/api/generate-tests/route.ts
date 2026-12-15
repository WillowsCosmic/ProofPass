// app/api/generate-tests/route.ts
import { NextRequest, NextResponse } from 'next/server';

const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is missing in .env.local' },
        { status: 500 }
      );
    }

    const { projectName, milestoneTitle, commitSha } = await req.json();
    if (!milestoneTitle) {
      return NextResponse.json({ error: 'Milestone title is required' }, { status: 400 });
    }

    const prompt = `Generate 3 concise QA acceptance test cases for a software release milestone.
Project: ${projectName || 'Web App'}
Milestone: ${milestoneTitle}
Commit: ${commitSha || 'N/A'}

Return ONLY a valid JSON array with objects containing: "title", "expected_behavior", and "target_route" (starting with /). No markdown fences.`;

    let text = '';
    let lastError = 'Gemini API request failed';

    for (const model of GEMINI_MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      const data = await res.json();
      if (res.ok) {
        text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (text) break;
      } else {
        lastError = data?.error?.message || `HTTP ${res.status}`;
      }
    }

    if (!text) {
      return NextResponse.json({ error: lastError }, { status: 500 });
    }

    const match = text.match(/\[[\s\S]*\]/);
    const tests = JSON.parse(match ? match[0] : '[]');

    return NextResponse.json({ tests });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI test generation failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}