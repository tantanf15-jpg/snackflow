import { NextResponse } from 'next/server';
import { deleteSupplyRequest } from '@/lib/actions';

// DELETE /api/supply-requests/:id
// Removes the request; its items are removed by the ON DELETE CASCADE FK.
export async function DELETE(req, { params }) {
  try {
    const { id } = await params;
    const result = await deleteSupplyRequest(id);
    return NextResponse.json(result);
  } catch (e) {
    console.error('[api/supply-requests DELETE]', e.message);
    return NextResponse.json({ error: 'Failed to delete supply request.' }, { status: 500 });
  }
}
