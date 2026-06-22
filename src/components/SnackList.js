"use client";

import { useEffect, useState } from "react";

function SnackCard({ snack, onAdjust, onSetThreshold, onDelete }) {
  const [threshold, setThreshold] = useState(String(snack.threshold));
  const isLow = snack.quantity <= snack.threshold;

  // Keep the input in sync if the threshold changes from elsewhere (reconcile).
  useEffect(() => {
    setThreshold(String(snack.threshold));
  }, [snack.threshold]);

  function saveThreshold() {
    const t = parseInt(threshold, 10);
    if (Number.isFinite(t) && t >= 0 && t !== snack.threshold) {
      onSetThreshold(snack.id, t);
    } else {
      setThreshold(String(snack.threshold)); // reset invalid / unchanged input
    }
  }

  return (
    <div
      className={`flex items-center gap-4 rounded-xl border bg-white p-4 shadow-sm transition ${
        isLow ? "border-red-200 ring-1 ring-red-100" : "border-slate-200"
      }`}
    >
      <span className="text-3xl" aria-hidden>
        {snack.emoji || "🍿"}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate font-semibold text-slate-900">{snack.name}</h3>
          {isLow && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-red-700">
              Low
            </span>
          )}
        </div>
        <p className="text-sm text-slate-500">
          <span className="font-medium text-slate-700">
            {snack.quantity} {snack.unit || "units"}
          </span>{" "}
          · alerts at{" "}
          <label className="inline-flex items-center gap-1">
            ≤
            <input
              type="number"
              min={0}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              onBlur={saveThreshold}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="w-14 rounded border border-slate-300 px-1 py-0.5 text-center text-slate-700 focus:border-slate-500 focus:outline-none"
              aria-label={`${snack.name} low-stock threshold`}
            />
          </label>
        </p>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onAdjust(snack.id, -1)}
          disabled={snack.quantity === 0}
          className="h-8 w-8 rounded-lg border border-slate-300 text-lg font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
          aria-label={`Remove one ${snack.name}`}
        >
          −
        </button>
        <span className="w-8 text-center font-semibold tabular-nums text-slate-900">
          {snack.quantity}
        </span>
        <button
          type="button"
          onClick={() => onAdjust(snack.id, 1)}
          className="h-8 w-8 rounded-lg border border-slate-300 text-lg font-bold text-slate-600 hover:bg-slate-100"
          aria-label={`Add one ${snack.name}`}
        >
          +
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          if (window.confirm(`Delete ${snack.name}?`)) onDelete(snack.id);
        }}
        className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
        aria-label={`Delete ${snack.name}`}
        title={`Delete ${snack.name}`}
      >
        🗑
      </button>
    </div>
  );
}

export default function SnackList({ snacks, loading, onAdjust, onSetThreshold, onDelete }) {
  return (
    <section aria-labelledby="snacks-heading">
      <h2 id="snacks-heading" className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">
        Inventory
      </h2>
      {loading ? (
        <p className="text-sm text-slate-400">Loading…</p>
      ) : snacks.length === 0 ? (
        <p className="text-sm text-slate-400">
          No snacks yet. Did you run the seed SQL in Supabase?
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {snacks.map((s) => (
            <SnackCard
              key={s.id}
              snack={s}
              onAdjust={onAdjust}
              onSetThreshold={onSetThreshold}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </section>
  );
}
