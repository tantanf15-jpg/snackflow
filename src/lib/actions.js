import { getSupabase } from './supabase';

// =====================================================================
// SnackFlow inventory actions — the SINGLE SOURCE OF TRUTH for every DB
// write. Both the manual UI (REST routes) and the AI command bar (Gemini
// function calling, Phase 2) call these exact functions. The six AI-callable
// actions are named to mirror the Gemini function declarations 1:1.
//
// Convention: EXPECTED problems (snack not found, bad amount) return
// { error: 'message' } instead of throwing, so the caller/model can report
// them gracefully. Only unexpected DB failures throw.
// =====================================================================

// ---- internal helpers -----------------------------------------------
async function findSnackByName(name) {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) return null;
  const supabase = getSupabase();
  // case-insensitive exact match (ilike with no % is an exact, case-insensitive compare)
  const { data, error } = await supabase
    .from('snacks')
    .select('*')
    .ilike('name', cleaned)
    .limit(1);
  if (error) throw error;
  return data && data.length ? data[0] : null;
}

function toPosInt(n) {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? v : null;
}

function toNonNegInt(n) {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 0 ? v : null;
}

const nowIso = () => new Date().toISOString();

// ---- reads (used by the dashboard) ----------------------------------
export async function getSnacks() {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('snacks').select('*').order('name');
  if (error) throw error;
  return data;
}

export async function getSupplyRequests() {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('supply_requests')
    .select('*, supply_request_items(*)')
    .eq('status', 'open')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Delete a supply request. The supply_request_items FK is ON DELETE CASCADE,
// so its item rows are removed automatically (no orphans).
export async function deleteSupplyRequest(id) {
  const supabase = getSupabase();
  const { error } = await supabase.from('supply_requests').delete().eq('id', id);
  if (error) throw error;
  return { ok: true };
}

// ---- id-based helpers (used by the manual +/- UI only) --------------
export async function adjustQuantityById(id, delta) {
  const d = Math.floor(Number(delta));
  if (!Number.isFinite(d)) return { error: 'Invalid amount.' };
  const supabase = getSupabase();
  const { data: snack, error: e1 } = await supabase
    .from('snacks').select('*').eq('id', id).single();
  if (e1 || !snack) return { error: 'Snack not found.' };
  const newQty = Math.max(0, snack.quantity + d);
  const { data, error } = await supabase
    .from('snacks')
    .update({ quantity: newQty, updated_at: nowIso() })
    .eq('id', id).select().single();
  if (error) throw error;
  await safeSync();
  return { ok: true, snack: data };
}

export async function setThresholdById(id, threshold) {
  const t = toNonNegInt(threshold);
  if (t === null) return { error: 'Threshold must be a non-negative whole number.' };
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('snacks')
    .update({ threshold: t, updated_at: nowIso() })
    .eq('id', id).select().single();
  if (error) return { error: 'Snack not found.' };
  await safeSync();
  return { ok: true, snack: data };
}

// Delete a snack. supply_request_items store the snack name as plain TEXT (no FK
// to snacks), so deleting a snack never errors on a foreign key and never touches
// existing supply requests — their item rows keep the name as a historical record.
export async function deleteSnackById(id) {
  const supabase = getSupabase();
  const { error } = await supabase.from('snacks').delete().eq('id', id);
  if (error) throw error;
  await safeSync();
  return { ok: true };
}

// =====================================================================
// The 6 AI-callable actions (mirror the Gemini function declarations)
// =====================================================================

export async function add_stock({ name, amount }) {
  const amt = toPosInt(amount);
  if (!amt) return { error: `Amount for "${name}" must be a positive whole number.` };
  const snack = await findSnackByName(name);
  if (!snack) return { error: `Snack "${name}" not found. Use add_snack to create it first.` };
  const supabase = getSupabase();
  const quantity = snack.quantity + amt;
  const { error } = await supabase
    .from('snacks').update({ quantity, updated_at: nowIso() }).eq('id', snack.id);
  if (error) throw error;
  await safeSync();
  return { ok: true, action: 'add_stock', name: snack.name, amount: amt, quantity };
}

export async function remove_stock({ name, amount }) {
  const amt = toPosInt(amount);
  if (!amt) return { error: `Amount for "${name}" must be a positive whole number.` };
  const snack = await findSnackByName(name);
  if (!snack) return { error: `Snack "${name}" not found.` };
  const supabase = getSupabase();
  const quantity = Math.max(0, snack.quantity - amt); // clamp at 0
  const { error } = await supabase
    .from('snacks').update({ quantity, updated_at: nowIso() }).eq('id', snack.id);
  if (error) throw error;
  await safeSync();
  return { ok: true, action: 'remove_stock', name: snack.name, amount: amt, quantity };
}

export async function set_threshold({ name, threshold }) {
  const t = toNonNegInt(threshold);
  if (t === null) return { error: `Threshold for "${name}" must be a non-negative whole number.` };
  const snack = await findSnackByName(name);
  if (!snack) return { error: `Snack "${name}" not found.` };
  const supabase = getSupabase();
  const { error } = await supabase
    .from('snacks').update({ threshold: t, updated_at: nowIso() }).eq('id', snack.id);
  if (error) throw error;
  await safeSync();
  return { ok: true, action: 'set_threshold', name: snack.name, threshold: t };
}

export async function add_snack({ name, quantity, threshold, emoji, unit }) {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) return { error: 'A snack name is required.' };
  const existing = await findSnackByName(cleaned);
  if (existing) return { error: `Snack "${existing.name}" already exists.` };
  const row = {
    name: cleaned,
    emoji: emoji ? String(emoji).trim() : '🍿',
    quantity: toNonNegInt(quantity) ?? 0,
    threshold: toNonNegInt(threshold) ?? 0,
    unit: unit ? String(unit).trim() : 'units',
  };
  const supabase = getSupabase();
  const { data, error } = await supabase.from('snacks').insert(row).select().single();
  if (error) throw error;
  await safeSync();
  return {
    ok: true, action: 'add_snack',
    name: data.name, quantity: data.quantity, threshold: data.threshold,
  };
}

export async function list_low_stock() {
  const snacks = await getSnacks();
  const low = snacks
    .filter((s) => s.quantity <= s.threshold)
    .map((s) => ({ name: s.name, quantity: s.quantity, threshold: s.threshold, unit: s.unit }));
  // NOTE: read-only. Does not count as a mutating action for the GA event.
  return { ok: true, action: 'list_low_stock', low_stock: low, count: low.length };
}

// =====================================================================
// Auto low-stock supply request — stays in sync with inventory.
// =====================================================================

// The single auto-managed request is identified by this exact note. Only
// syncLowStockRequest() ever creates/updates/deletes it; manual or AI requests
// (any other note) are never touched by the sync.
export const AUTO_LOW_STOCK_NOTE = 'Auto-generated from low stock';

// Recompute the auto low-stock request from current inventory. Idempotent:
//   - a low snack not yet listed   -> added (amount = current gap, >=1)
//   - a listed snack no longer low -> removed
//   - amount differs from the gap  -> updated (the "xN" tracks stock)
//   - nothing low                  -> the auto request is deleted (card gone)
export async function syncLowStockRequest() {
  const supabase = getSupabase();

  const snacks = await getSnacks();
  const low = snacks
    .filter((s) => s.quantity <= s.threshold)
    .map((s) => ({ name: s.name, amount: Math.max(1, s.threshold - s.quantity) }));

  // Find the auto request(s); consolidate to one if duplicates ever exist.
  const { data: autos, error: findErr } = await supabase
    .from('supply_requests')
    .select('id, supply_request_items(*)')
    .eq('status', 'open')
    .eq('note', AUTO_LOW_STOCK_NOTE)
    .order('created_at', { ascending: false });
  if (findErr) throw findErr;
  const auto = autos && autos.length ? autos[0] : null;
  if (autos && autos.length > 1) {
    await supabase.from('supply_requests').delete().in('id', autos.slice(1).map((r) => r.id));
  }

  // Nothing low -> remove the auto request entirely.
  if (low.length === 0) {
    if (auto) await supabase.from('supply_requests').delete().eq('id', auto.id);
    return { ok: true, action: 'sync_low_stock', request_id: null, count: 0 };
  }

  // Ensure an auto request exists.
  let requestId;
  let existingItems = [];
  if (auto) {
    requestId = auto.id;
    existingItems = auto.supply_request_items || [];
  } else {
    const { data: created, error } = await supabase
      .from('supply_requests')
      .insert({ status: 'open', note: AUTO_LOW_STOCK_NOTE })
      .select().single();
    if (error) throw error;
    requestId = created.id;
  }

  // Reconcile items to EXACTLY the current low set.
  const lowByName = new Map(low.map((it) => [it.name.toLowerCase(), it]));
  const existingByName = new Map(existingItems.map((it) => [it.name.toLowerCase(), it]));

  const toDelete = existingItems
    .filter((it) => !lowByName.has(it.name.toLowerCase()))
    .map((it) => it.id);
  if (toDelete.length) await supabase.from('supply_request_items').delete().in('id', toDelete);

  const toInsert = [];
  for (const it of low) {
    const match = existingByName.get(it.name.toLowerCase());
    if (match) {
      if (match.amount !== it.amount) {
        await supabase.from('supply_request_items').update({ amount: it.amount }).eq('id', match.id);
      }
    } else {
      toInsert.push({ request_id: requestId, name: it.name, amount: it.amount });
    }
  }
  if (toInsert.length) await supabase.from('supply_request_items').insert(toInsert);

  return { ok: true, action: 'sync_low_stock', request_id: requestId, count: low.length };
}

// Best-effort sync that never fails the primary mutation it follows.
async function safeSync() {
  try {
    await syncLowStockRequest();
  } catch (e) {
    console.error('[syncLowStockRequest]', e?.message);
  }
}

// AI/manual supply requests.
//  - only_low_stock (or no explicit items): low-stock is now automatic, so just
//    sync and return — this is what the "Restock low" button also triggers.
//  - explicit items: a SEPARATE manual/AI request (never the auto one), keeping
//    the merge-by-max dedup from Phase 1.
export async function create_supply_request({ only_low_stock, items, note } = {}) {
  const explicit = Array.isArray(items)
    ? items
        .map((it) => ({ name: String(it?.name ?? '').trim(), amount: toPosInt(it?.amount) ?? 1 }))
        .filter((it) => it.name)
    : [];

  if (only_low_stock || explicit.length === 0) {
    return await syncLowStockRequest();
  }

  const supabase = getSupabase();
  const safeNote = note && note.trim() !== AUTO_LOW_STOCK_NOTE ? String(note).trim() : null;

  const { data: openReqs, error: e1 } = await supabase
    .from('supply_requests')
    .select('id, note, supply_request_items(*)')
    .eq('status', 'open')
    .order('created_at', { ascending: false });
  if (e1) throw e1;
  const manual = (openReqs || []).find((r) => r.note !== AUTO_LOW_STOCK_NOTE);

  if (manual) {
    const byName = new Map((manual.supply_request_items || []).map((it) => [it.name.toLowerCase(), it]));
    const toInsert = [];
    for (const it of explicit) {
      const match = byName.get(it.name.toLowerCase());
      if (match) {
        const amount = Math.max(match.amount, it.amount);
        if (amount !== match.amount) {
          await supabase.from('supply_request_items').update({ amount }).eq('id', match.id);
        }
      } else {
        toInsert.push({ request_id: manual.id, name: it.name, amount: it.amount });
      }
    }
    if (toInsert.length) await supabase.from('supply_request_items').insert(toInsert);
    return { ok: true, action: 'create_supply_request', merged: true, request_id: manual.id, items: explicit, count: explicit.length };
  }

  const { data: request, error: e2 } = await supabase
    .from('supply_requests')
    .insert({ status: 'open', note: safeNote })
    .select().single();
  if (e2) throw e2;
  await supabase
    .from('supply_request_items')
    .insert(explicit.map((it) => ({ request_id: request.id, name: it.name, amount: it.amount })));
  return { ok: true, action: 'create_supply_request', merged: false, request_id: request.id, items: explicit, count: explicit.length };
}
