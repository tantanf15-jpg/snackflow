import { NextResponse } from 'next/server';
import { runCommand } from '@/lib/gemini';

export const dynamic = 'force-dynamic';

// POST /api/command  { text: string, history?: Content[] }
// Server-only. GEMINI_API_KEY is read here and never sent to the browser.
// `history` is the prior conversation (Gemini contents) replayed for memory.
export async function POST(req) {
  try {
    const { text, history } = await req.json().catch(() => ({}));
    if (!text || !text.trim()) {
      return NextResponse.json({ error: 'Please type a command.' }, { status: 400 });
    }
    if (!process.env.GEMINI_API_KEY) {
      console.error('[api/command] GEMINI_API_KEY is not set');
      return NextResponse.json(
        { summary: 'AI is not configured on the server.', actions: [], failed: true },
        { status: 200 }
      );
    }

    const result = await runCommand(history, text.trim());
    return NextResponse.json({ ...result, failed: false });
  } catch (e) {
    // Say what actually broke. A Supabase outage used to be reported as "AI is
    // busy", which sent us debugging the wrong system entirely.
    //
    // Shapes differ in a way we can rely on:
    //  - Supabase: postgrest-js turns BOTH query errors and network/DNS
    //    failures into a plain object with `details` + `hint` (so it is not an
    //    Error, and `code` is '' for network failures). actions.js rethrows it.
    //  - Gemini: @google/genai throws an ApiError (a real Error) carrying a
    //    numeric HTTP `status` — 429 quota, 400/403 key, 404 model.
    const isDbError =
      (e instanceof Error && /SUPABASE_(URL|SERVICE_ROLE_KEY)/.test(e.message || '')) ||
      (!!e && typeof e === 'object' && 'details' in e && 'hint' in e);
    const isAiError = !isDbError && typeof e?.status === 'number';
    const kind = isDbError ? 'database' : isAiError ? 'ai' : 'unexpected';

    // Server-side only (Vercel runtime logs): keep the real error so the next
    // failure is diagnosable. Never returned to the browser — the response
    // below still leaks no key, no stack, no connection details.
    console.error('[api/command]', kind, {
      status: e?.status,
      code: e?.code,
      message: e?.message,
      details: e?.details,
    });

    const summary = isDbError
      ? 'Database unavailable — could not reach the inventory. Please try again shortly.'
      : isAiError
        ? 'AI is busy right now — please try again in a moment.'
        : 'Something went wrong — please try again.';

    return NextResponse.json({ summary, actions: [], failed: true }, { status: 200 });
  }
}
