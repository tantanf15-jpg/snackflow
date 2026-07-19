"use client";

import { useEffect, useRef, useState } from "react";

const EXAMPLES = [
  "add 10 Bamba",
  "now remove 3",
  "what's running low?",
];

export default function CommandBar({ onApplied }) {
  const [messages, setMessages] = useState([]); // {id, role:'user'|'assistant', text, actions?, failed?}
  const [history, setHistory] = useState([]); // raw Gemini contents — session memory, replayed each call
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const idRef = useRef(0);
  const endRef = useRef(null);

  const nextId = () => ++idRef.current;

  // Auto-scroll to the newest message / thinking indicator.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function send(e) {
    e?.preventDefault();
    if (inFlight.current) return;
    const t = input.trim();
    if (!t) return;

    // GA4 custom event: the user TRIED a command. Fired here — after the
    // empty-text and in-flight guards, before the request goes out — so it
    // counts every genuine attempt regardless of what the AI does next.
    // This is the middle of the funnel: page_view -> command_submitted ->
    // ai_feature_used (which still fires only on a successful action).
    // Deliberately NO params: never the typed text, snack names, or any PII.
    if (typeof window !== "undefined" && typeof window.gtag === "function") {
      window.gtag("event", "command_submitted");
    }

    inFlight.current = true;
    setBusy(true);
    setMessages((m) => [...m, { id: nextId(), role: "user", text: t }]);
    setInput("");

    try {
      const res = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Replay the running conversation so Gemini (stateless) has memory.
        body: JSON.stringify({ text: t, history }),
      });
      const data = await res.json();

      if (!res.ok) {
        setMessages((m) => [
          ...m,
          { id: nextId(), role: "assistant", text: data.error || "Something went wrong.", failed: true },
        ]);
        return;
      }

      setMessages((m) => [
        ...m,
        { id: nextId(), role: "assistant", text: data.summary, actions: data.actions || [], failed: data.failed },
      ]);
      // Update session memory only when the server returned new history.
      if (Array.isArray(data.history)) setHistory(data.history);
      // Reflect any real inventory changes in the dashboard.
      if (data.actions?.length > 0) {
        // GA4 custom event: fire exactly once when the AI actually changed
        // inventory. NON-PERSONAL params only — a count and a boolean. Never
        // the typed text, snack names, or any PII.
        if (typeof window !== "undefined" && typeof window.gtag === "function") {
          window.gtag("event", "ai_feature_used", {
            actions_count: data.actions.length,
            success: true,
          });
        }
        await onApplied();
      }
    } catch {
      setMessages((m) => [
        ...m,
        { id: nextId(), role: "assistant", text: "Network error — please try again.", failed: true },
      ]);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function newChat() {
    setMessages([]);
    setHistory([]);
    setInput("");
  }

  return (
    <section className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* header */}
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-lg">✨</span>
          <h2 className="text-sm font-semibold text-slate-800">Assistant</h2>
          <span className="hidden text-xs text-slate-400 sm:inline">— ask in plain English</span>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={newChat}
            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
          >
            New chat
          </button>
        )}
      </div>

      {/* message list */}
      <div className="flex h-72 flex-col gap-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && !busy && (
          <div className="m-auto max-w-sm text-center">
            <p className="text-sm text-slate-500">
              Tell me what happened to the snacks — I&apos;ll update the inventory. I remember the
              conversation, so follow-ups work.
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setInput(ex)}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-indigo-600 px-3 py-2 text-sm text-white">
                {m.text}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex justify-start">
              <div
                className={`max-w-[85%] rounded-2xl rounded-bl-sm border px-3 py-2 text-sm ${
                  m.failed
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                {m.actions?.length > 0 && (
                  <ul className="mb-2 flex flex-wrap gap-1.5">
                    {m.actions.map((a, i) => (
                      <li
                        key={i}
                        className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800"
                      >
                        ✅ {a.label}
                      </li>
                    ))}
                  </ul>
                )}
                <p>{m.text}</p>
              </div>
            </div>
          )
        )}

        {busy && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-400">
              <span className="inline-flex gap-1">
                <span className="animate-bounce">•</span>
                <span className="animate-bounce [animation-delay:0.15s]">•</span>
                <span className="animate-bounce [animation-delay:0.3s]">•</span>
                <span className="ml-1">thinking</span>
              </span>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* input pinned at the bottom */}
      <form onSubmit={send} className="flex gap-2 border-t border-slate-100 p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message the assistant…"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
