import { NextResponse } from 'next/server';
import { adjustQuantityById, setThresholdById, deleteSnackById } from '@/lib/actions';

// PATCH /api/snacks/:id
//   body { op: 'adjust', delta: number }          -> +/- quantity (clamped at 0)
//   body { op: 'set_threshold', threshold: number }
export async function PATCH(req, { params }) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    let result;
    if (body.op === 'adjust') {
      result = await adjustQuantityById(id, body.delta);
    } else if (body.op === 'set_threshold') {
      result = await setThresholdById(id, body.threshold);
    } else {
      return NextResponse.json({ error: 'Unknown op.' }, { status: 400 });
    }

    if (result.error) return NextResponse.json(result, { status: 400 });
    return NextResponse.json(result);
  } catch (e) {
    console.error('[api/snacks PATCH]', e.message);
    return NextResponse.json({ error: 'Update failed.' }, { status: 500 });
  }
}

// DELETE /api/snacks/:id — remove a snack. Safe for supply requests (item names
// are stored as text, not a foreign key).
export async function DELETE(req, { params }) {
  try {
    const { id } = await params;
    const result = await deleteSnackById(id);
    return NextResponse.json(result);
  } catch (e) {
    console.error('[api/snacks DELETE]', e.message);
    return NextResponse.json({ error: 'Failed to delete snack.' }, { status: 500 });
  }
}
