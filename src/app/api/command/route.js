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
    // Gemini error / rate limit / anything unexpected: friendly message, no DB
    // change happened past the point of failure, never leak the key or a stack.
    console.error('[api/command]', e?.status, e?.message);
    return NextResponse.json(
      { summary: 'AI is busy right now — please try again in a moment.', actions: [], failed: true },
      { status: 200 }
    );
  }
}
