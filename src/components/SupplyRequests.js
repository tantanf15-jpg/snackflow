"use client";

import { useRef, useState } from "react";
import { buildSupplierMailto } from "@/lib/constants";

export default function SupplyRequests({ requests, loading, onChange, onDismiss }) {
  const [busy, setBusy] = useState(false);
  // Synchronous lock: blocks a second click that lands before React re-renders
  // the disabled button (state updates are async, refs are immediate).
  const inFlight = useRef(false);

  // Convenience button: create/merge a supply request auto-filled from low stock.
  async function requestLowStock() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await fetch("/api/supply-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ only_low_stock: true, note: "Auto-generated from low stock" }),
      });
      await onChange();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="requests-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="requests-heading" className="text-sm font-semibold uppercase tracking-wide text-slate-500">
          Open supply requests
        </h2>
        <button
          type="button"
          onClick={requestLowStock}
          disabled={busy || loading}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
        >
          {busy ? "…" : "Restock low"}
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : requests.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white/50 p-4 text-sm text-slate-400">
          No open requests.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {requests.map((req) => (
            <div key={req.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-700">
                  {req.status}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">
                    {new Date(req.created_at).toLocaleDateString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDismiss(req.id)}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Dismiss request"
                    title="Dismiss request"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {req.note && <p className="mb-2 text-sm text-slate-600">{req.note}</p>}
              <ul className="space-y-1 text-sm text-slate-700">
                {(req.supply_request_items || []).map((it) => (
                  <li key={it.id} className="flex justify-between">
                    <span>{it.name}</span>
                    <span className="font-medium tabular-nums">×{it.amount}</span>
                  </li>
                ))}
              </ul>
              <a
                href={buildSupplierMailto(req)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                ✉️ Email supplier
              </a>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
