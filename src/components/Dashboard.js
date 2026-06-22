"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import SnackList from "./SnackList";
import SupplyRequests from "./SupplyRequests";
import AddSnackForm from "./AddSnackForm";
import CommandBar from "./CommandBar";

export default function Dashboard() {
  const [snacks, setSnacks] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Per-snack coalescing sender for optimistic +/- updates:
  //   pendingDelta[id] = clicks not yet sent to the server
  //   sending[id]      = a request is currently in flight for this snack
  // Bursts of clicks collapse into a single PATCH, so the server never sees
  // concurrent read-modify-write for the same snack (no lost updates).
  const pendingDelta = useRef({});
  const sending = useRef({});
  // Per-request lock so a double-click can't fire two DELETEs.
  const dismissing = useRef({});
  // Per-snack lock for snack deletion.
  const deletingSnack = useRef({});

  const fetchSnacks = useCallback(async () => {
    const data = await fetch("/api/snacks").then((x) => x.json());
    setSnacks(data.snacks || []);
  }, []);

  const fetchRequests = useCallback(async () => {
    const data = await fetch("/api/supply-requests").then((x) => x.json());
    setRequests(data.requests || []);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      await Promise.all([fetchSnacks(), fetchRequests()]);
      setError(null);
    } catch {
      setError("Could not reach the server. Is the dev server running and .env.local filled in?");
    } finally {
      setLoading(false);
    }
  }, [fetchSnacks, fetchRequests]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Send the accumulated delta for one snack, then drain anything that piled up.
  function flush(id) {
    if (sending.current[id]) return; // already sending; finally{} will re-flush
    const delta = pendingDelta.current[id] || 0;
    if (delta === 0) return;
    pendingDelta.current[id] = 0;
    sending.current[id] = true;

    fetch(`/api/snacks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "adjust", delta }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("adjust failed");
        const data = await res.json();
        // Only adopt the server's authoritative quantity if the user hasn't
        // queued more clicks meanwhile (otherwise we'd stomp newer optimistic state).
        if ((pendingDelta.current[id] || 0) === 0 && data?.snack) {
          setSnacks((prev) => prev.map((s) => (s.id === id ? { ...s, ...data.snack } : s)));
        }
        setError(null);
      })
      .catch(async () => {
        // Roll back to the real persisted value and report briefly.
        pendingDelta.current[id] = 0;
        setError("Couldn't save that change — restored the saved value.");
        await fetchSnacks();
      })
      .finally(() => {
        sending.current[id] = false;
        if ((pendingDelta.current[id] || 0) !== 0) {
          flush(id);
        } else {
          // Burst settled: the server auto-synced the low-stock request, so
          // refresh that card to reflect the new stock.
          fetchRequests();
        }
      });
  }

  // Optimistic: update the displayed quantity immediately, sync in the background.
  function onAdjust(id, delta) {
    setSnacks((prev) =>
      prev.map((s) => (s.id === id ? { ...s, quantity: Math.max(0, s.quantity + delta) } : s))
    );
    pendingDelta.current[id] = (pendingDelta.current[id] || 0) + delta;
    flush(id);
  }

  // Optimistic threshold edit with single-snack reconcile (no full refetch,
  // so it can't clobber an in-flight quantity change).
  async function onSetThreshold(id, threshold) {
    setSnacks((prev) => prev.map((s) => (s.id === id ? { ...s, threshold } : s)));
    try {
      const res = await fetch(`/api/snacks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "set_threshold", threshold }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (data?.snack) setSnacks((prev) => prev.map((s) => (s.id === id ? { ...s, ...data.snack } : s)));
      setError(null);
      fetchRequests(); // threshold change may have re-synced the low-stock request
    } catch {
      setError("Couldn't save the threshold — restored the saved value.");
      await fetchSnacks();
    }
  }

  // Optimistic snack delete: remove the card immediately, DELETE in the
  // background, restore on failure. (Confirmation happens in SnackList.)
  async function onDeleteSnack(id) {
    if (deletingSnack.current[id]) return;
    deletingSnack.current[id] = true;
    setSnacks((prev) => prev.filter((s) => s.id !== id));
    try {
      const res = await fetch(`/api/snacks/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setError(null);
      fetchRequests(); // deleting a snack may have re-synced the low-stock request
    } catch {
      setError("Couldn't delete that snack — restored it.");
      await fetchSnacks(); // roll back to the real state
    } finally {
      deletingSnack.current[id] = false;
    }
  }

  // Optimistic dismiss: remove the card immediately, DELETE in the background,
  // restore on failure.
  async function onDismissRequest(id) {
    if (dismissing.current[id]) return;
    dismissing.current[id] = true;
    setRequests((prev) => prev.filter((r) => r.id !== id));
    try {
      const res = await fetch(`/api/supply-requests/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setError(null);
    } catch {
      setError("Couldn't dismiss that request — restored it.");
      await fetchRequests(); // roll back to the real state
    } finally {
      dismissing.current[id] = false;
    }
  }

  const lowCount = snacks.filter((s) => s.quantity <= s.threshold).length;

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-8">
        <div className="flex items-center gap-3">
          <span className="text-3xl">🍿</span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              SnackFlow
            </h1>
            <p className="text-sm text-slate-500">Office snack inventory</p>
          </div>
        </div>
        {!loading && (
          <p className="mt-3 text-sm text-slate-600">
            {snacks.length} snacks tracked ·{" "}
            {lowCount > 0 ? (
              <span className="font-semibold text-red-600">{lowCount} running low</span>
            ) : (
              <span className="font-semibold text-emerald-600">all stocked up</span>
            )}
          </p>
        )}
      </header>

      <div className="mb-6">
        <CommandBar onApplied={refreshAll} />
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-4">
          <AddSnackForm onAdded={refreshAll} />
          <SnackList
            snacks={snacks}
            loading={loading}
            onAdjust={onAdjust}
            onSetThreshold={onSetThreshold}
            onDelete={onDeleteSnack}
          />
        </div>
        <SupplyRequests
          requests={requests}
          loading={loading}
          onChange={fetchRequests}
          onDismiss={onDismissRequest}
        />
      </div>
    </main>
  );
}
