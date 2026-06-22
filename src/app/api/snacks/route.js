import { NextResponse } from 'next/server';
import { getSnacks, add_snack } from '@/lib/actions';

// Always run fresh against the DB (no caching of inventory reads).
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const snacks = await getSnacks();
    return NextResponse.json({ snacks });
  } catch (e) {
    console.error('[api/snacks GET]', e.message);
    return NextResponse.json({ error: 'Failed to load snacks.' }, { status: 500 });
  }
}

// POST /api/snacks — create a snack via the SAME add_snack function used by the
// AI command bar (single source of truth, incl. unique-name validation).
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await add_snack(body);
    // Expected problems (duplicate/empty name) come back as { error } -> 400.
    if (result.error) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  } catch (e) {
    console.error('[api/snacks POST]', e.message);
    return NextResponse.json({ error: 'Failed to add snack.' }, { status: 500 });
  }
}
