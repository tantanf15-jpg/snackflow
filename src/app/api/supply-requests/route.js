import { NextResponse } from 'next/server';
import { getSupplyRequests, create_supply_request } from '@/lib/actions';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const requests = await getSupplyRequests();
    return NextResponse.json({ requests });
  } catch (e) {
    console.error('[api/supply-requests GET]', e.message);
    return NextResponse.json({ error: 'Failed to load supply requests.' }, { status: 500 });
  }
}

// POST body: { only_low_stock?: boolean, items?: [{name, amount}], note?: string }
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await create_supply_request(body);
    if (result.error) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  } catch (e) {
    console.error('[api/supply-requests POST]', e.message);
    return NextResponse.json({ error: 'Failed to create supply request.' }, { status: 500 });
  }
}
