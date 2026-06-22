// App-wide constants & small pure helpers (safe for client or server use).

// 🔧 Swap this for your real supplier address later — it's the only place to change.
export const SUPPLIER_EMAIL = "orders@snacksupplier.example.com";

// Build a pre-filled `mailto:` link for one supply request. Pure JS: it only
// composes a draft (To / Subject / Body) and URL-encodes it so line breaks and
// spaces survive — the user reviews and sends from their own mail client.
export function buildSupplierMailto(req, today = new Date()) {
  const items = req?.supply_request_items || req?.items || [];
  const lines = items.map((it) => `- ${it.name} x${it.amount}`).join("\n");
  const subject = `SnackFlow restock request — ${today.toLocaleDateString()}`;
  const body = `Hi,\nPlease supply the following for our office:\n${lines}\nThanks.`;
  return `mailto:${SUPPLIER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
