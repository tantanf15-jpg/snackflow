"use client";

import { useRef, useState } from "react";

const EMPTY = { name: "", emoji: "", quantity: "", threshold: "", unit: "" };

export default function AddSnackForm({ onAdded }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // blocks a double-submit before re-render

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function close() {
    setForm(EMPTY);
    setError(null);
    setOpen(false);
  }

  async function submit(e) {
    e.preventDefault();
    if (inFlight.current) return;

    const name = form.name.trim();
    if (!name) {
      setError("Please enter a snack name.");
      return;
    }

    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/snacks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          emoji: form.emoji.trim() || undefined,
          quantity: form.quantity === "" ? undefined : Number(form.quantity),
          threshold: form.threshold === "" ? undefined : Number(form.threshold),
          unit: form.unit.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        // e.g. 'Snack "Coffee" already exists.' — shown inline, no crash.
        setError(data.error || "Couldn't add that snack.");
        return;
      }
      await onAdded(); // refetch so the new snack shows immediately
      close();
    } catch {
      setError("Network error — please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
      >
        + Add snack
      </button>
    );
  }

  const field = "rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";

  return (
    <form
      onSubmit={submit}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
          <span className="text-xs font-medium text-slate-500">Name *</span>
          <input
            autoFocus
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="Pretzels"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">Emoji</span>
          <input
            value={form.emoji}
            onChange={(e) => update("emoji", e.target.value)}
            placeholder="🥨"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">Unit</span>
          <input
            value={form.unit}
            onChange={(e) => update("unit", e.target.value)}
            placeholder="bags"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">Quantity</span>
          <input
            type="number"
            min={0}
            value={form.quantity}
            onChange={(e) => update("quantity", e.target.value)}
            placeholder="0"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-slate-500">Low at ≤</span>
          <input
            type="number"
            min={0}
            value={form.threshold}
            onChange={(e) => update("threshold", e.target.value)}
            placeholder="0"
            className={field}
          />
        </label>
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
        >
          {busy ? "Adding…" : "Add snack"}
        </button>
        <button
          type="button"
          onClick={close}
          disabled={busy}
          className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
