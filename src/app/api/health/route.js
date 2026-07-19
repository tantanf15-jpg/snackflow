import { NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

// GET /api/health — liveness probe AND Supabase keep-alive.
//
// Supabase free-tier projects pause after ~7 days with no activity, which takes
// the whole app down. A scheduled daily hit on this route runs one real query,
// so the project never goes idle long enough to pause (see vercel.json crons).
//
// Deliberately does NOT call Gemini: pinging this costs zero AI quota.
//
// force-dynamic is load-bearing. A cached/prerendered response would return 200
// without ever touching Postgres — the ping would look healthy while the
// project quietly paused anyway.
export const dynamic = 'force-dynamic';

export async function GET() {
  const startedAt = Date.now();
  try {
    const supabase = getSupabase();
    // Smallest useful real read. The row itself is never returned to the
    // caller, so this stays safe to expose publicly.
    const { error } = await supabase.from('snacks').select('id').limit(1);
    if (error) throw error;

    return NextResponse.json(
      { ok: true, db: 'up', ms: Date.now() - startedAt },
      { status: 200 }
    );
  } catch (e) {
    // Real cause to the server log only (Vercel runtime logs), never to the
    // caller — no key, no stack, no connection details.
    console.error('[api/health]', {
      code: e?.code,
      message: e?.message,
      details: e?.details,
    });
    // 503 rather than 200 so an uptime monitor actually alerts instead of
    // treating a dead database as a healthy response.
    return NextResponse.json({ ok: false, db: 'down' }, { status: 503 });
  }
}
