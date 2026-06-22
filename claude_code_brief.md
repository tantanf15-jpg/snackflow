# Claude Code Master Brief — SnackFlow AI MVP (Reichman CT&P, Assignment 3)

> Paste this whole brief into Claude Code at the start of a new project. Work through it **phase by phase** — after each phase, stop and let me (the human) verify before continuing. Do not skip the human checkpoints marked 🧍.

---

## PHASE 0 — CONTEXT, GOAL, AND HARD RULES

I'm building a graded university MVP (25% of the course). You will build a small but real full-stack web app **and** generate every deliverable the assignment allows you to generate. The assignment is the source of truth; everything you build must map to its grading rubric.

**The product:** "SnackFlow" — an office snack-inventory tracker. A team can see what snacks are in stock, update quantities, see what's running low, and create restock (supply) requests.

**The ONE AI capability (the graded core):** a **natural-language command bar**. The user types a free-form sentence like *"we ran out of milk, someone grabbed 3 cokes, and order more coffee"* and a real AI model parses it into structured inventory **actions that actually execute** against the database (decrement coke by 3, set milk handling, create a supply request for coffee), then the UI confirms exactly what changed and the data persists.

This is implemented with **Gemini function calling**: the model is given a set of function declarations (the allowed actions), it decides which to call with what arguments, and the server executes the matching real function. This is ONE capability (NL → inventory actions), not a multi-agent system.

**Non-negotiable rules (from the assignment):**
1. **$0 / free tiers only.** No paid plans, no credit card.
2. **The API key is a secret.** It must live in a server-side env var and NEVER appear in client/browser code (graders check view-source). All AI calls and all DB writes happen in server-side API routes.
3. **Public live link, no login.** A grader on a fresh device / incognito must open it cold and use it without any account.
4. **State persists.** Inventory changes survive a page refresh and a server restart (real database, not in-memory).
5. **One core flow, one AI capability.** Don't over-scope. No fine-tuning, no agent swarm.
6. The AI output must be **used in the product** (it changes inventory + creates requests) — not a decorative chatbox in the corner.

**Tech stack (use this unless you hit a hard blocker — if you must substitute, keep all 6 rules intact and tell me what you changed and why):**
- **Framework:** Next.js (App Router) — frontend + server API routes in one deployable project.
- **AI:** Google Gemini, model `gemini-2.5-flash`, via the **`@google/genai`** npm package (the current unified SDK). Do NOT use the deprecated `@google/generative-ai` package. Key in env var `GEMINI_API_KEY`, used only inside server API routes.
- **Database:** Supabase (free Postgres). All access via server-side API routes using the Supabase **service** key (server only). Never expose service key to the client.
- **Analytics:** Google Analytics 4 (GA4) via `gtag`, Measurement ID in env var `NEXT_PUBLIC_GA_ID`.
- **Hosting:** Vercel (free).

🧍 **Checkpoint 0:** Before writing code, restate back to me: the core flow, the one AI capability, and how you'll keep the key server-side. Wait for my "go."

---

## PHASE 1 — SCAFFOLD THE APP + THE CORE FLOW (no AI yet)

1. Initialize a Next.js (App Router, JavaScript or TypeScript — your call, keep it simple) project.
2. Define the **data model** in Supabase. Create these tables (this exact shape — the data-model diagram in Phase 5 must match it):
   - `snacks` — `id` (uuid, pk), `name` (text, unique), `emoji` (text), `quantity` (int), `threshold` (int), `unit` (text), `updated_at` (timestamptz).
   - `supply_requests` — `id` (uuid, pk), `created_at` (timestamptz), `status` (text: 'open' | 'fulfilled'), `note` (text).
   - `supply_request_items` — `id` (uuid, pk), `request_id` (uuid, fk → supply_requests.id), `name` (text), `amount` (int). (one supply_request has many items)
3. Seed ~5 snacks (e.g., Bamba, Coffee, Bisli, Milk, Chocolate) with sensible quantities and thresholds, at least one already below threshold.
4. Build the UI for the core flow (clean, modern, mobile-friendly — this is a real deliverable, not a wireframe):
   - A dashboard listing every snack: emoji, name, quantity, unit, threshold, and a clear **"LOW" badge** when `quantity <= threshold`.
   - Inline controls to manually +/- a snack's quantity and edit its threshold (so the flow works even without AI).
   - A panel listing open supply requests and their items.
5. All reads/writes go through **server API routes** (e.g., `/api/snacks`, `/api/supply-requests`) that talk to Supabase with the service key. The browser never holds a DB secret.
6. Provide a `.env.example` listing every env var (no real values) and a `.env.local` for me to fill in. Never hardcode secrets.

🧍 **Checkpoint 1:** Run it locally. I will manually add/remove stock and confirm the data persists after a refresh. Wait for my "go."

---

## PHASE 2 — THE AI CAPABILITY (the natural-language command bar)

1. Add a command bar to the dashboard: a text input + "Run" button, and a results area that shows what the AI did.
2. Create a server API route `/api/command` that:
   - Accepts the user's free-form text.
   - Calls Gemini `gemini-2.5-flash` via `@google/genai` with **function declarations** for these actions (mirror the real functions exactly):
     - `add_stock(name, amount)`
     - `remove_stock(name, amount)`
     - `set_threshold(name, threshold)`
     - `add_snack(name, quantity?, threshold?, emoji?, unit?)`
     - `list_low_stock()`
     - `create_supply_request(only_low_stock?, items?, note?)` — if `only_low_stock` is true, auto-fill from all snacks at/below threshold.
   - Runs a controlled loop: read the model's function call(s) → execute the matching real function against Supabase → feed the function result back to the model → repeat until the model returns a final natural-language summary (cap at ~5 iterations to avoid loops).
   - Returns to the client: the final summary text **and** a structured list of the actions actually performed, so the UI can show "✅ Removed 3 Coffee, ✅ Created supply request (2 items)".
3. **Prompt engineering (document what you use — Phase 5 memo needs it):**
   - **Role** system instruction: e.g. "You are SnackFlow's inventory operations assistant. Translate the user's message into calls to the provided inventory functions. Only act on snacks that exist; to introduce a new snack use add_snack."
   - **Constraints:** only call the provided functions; never invent quantities; if the user is ambiguous or names a snack that doesn't exist, ask a brief clarifying question instead of guessing; amounts are positive integers.
   - Optionally **one few-shot example** mapping a sample sentence to the right function calls.
   - Keep `temperature` low (≈0.1) for reliable structured behavior.
4. **Failure modes + fallbacks (build them; the memo must describe them honestly):**
   - Model returns no function call → show its clarifying text, change nothing.
   - Named snack not found → the function returns an error; the model should report it and ask, not crash.
   - Gemini API error / rate limit (free tier) → catch it, show a friendly "AI is busy, try again" message, change nothing.
   - Always wrap the whole route in try/catch; never leak stack traces or the key.

🧍 **Checkpoint 2:** I'll type my own messages (not your examples) and confirm the inventory actually changes and persists. Wait for my "go."

---

## PHASE 3 — OBSERVABILITY (Part 2 of the assignment, 10 pts)

1. Install **GA4** with `gtag`, Measurement ID from env var `NEXT_PUBLIC_GA_ID`. Confirm pageview/load tracking fires on every page.
2. Fire exactly one **custom event named `ai_feature_used`** on the server-confirmed success of an AI command (i.e., when `/api/command` returns having performed at least one action). 
   - Event params must be **non-personal** only — e.g., `actions_count` (number) and `success` (boolean). **Never** put snack names typed by users, emails, or any PII in event params.
3. Add a tiny dev note in the README on how to verify the event firing in GA4 Realtime / DebugView, so I can capture the required screenshot after deploy.

🧍 **Checkpoint 3:** Tell me exactly where `ai_feature_used` fires in the code and how to see it in GA4. (I'll capture the screenshot myself after deployment.)

---

## PHASE 4 — DEPLOYMENT (so the link works cold, key hidden, data persists)

1. Prepare the project for **Vercel** deployment. Produce `/docs/DEPLOY.md` — a numbered, beginner-friendly guide covering, with no assumed prior knowledge:
   - Creating the Supabase project, running the table SQL, and where to copy the project URL + service key.
   - Getting a free Gemini API key from Google AI Studio.
   - Creating the GA4 property and copying the Measurement ID.
   - Pushing to GitHub and importing to Vercel.
   - Setting **all env vars in Vercel** (`GEMINI_API_KEY`, Supabase URL + service key, `NEXT_PUBLIC_GA_ID`) — and a one-line reminder that only `NEXT_PUBLIC_*` vars reach the browser, so the Gemini and service keys must NOT have that prefix.
   - How to verify after deploy: open the live URL in incognito, run a command, refresh, confirm persistence, and check GA4 Realtime for `ai_feature_used`.
2. Make sure cold loads are fast (no login wall, no server sleep). Flag anything that could make the grader's first open fail.

🧍 **Checkpoint 4:** I'll deploy following DEPLOY.md and paste you the live URL. Confirm the checklist of "what must work on a fresh device" against my URL.

---

## PHASE 5 — THE SUBMISSION DELIVERABLES (Parts 3, 4, and Loom prep)

Generate these as files in `/docs`. They must match the app you actually built (graders compare diagrams and memo to the live link).

**A. `/docs/MEMO.md` — the ~1-page memo (Part 3), in English.** Use the assignment's structure exactly:
   1. **The AI job — one sentence.** What the AI does for the user.
   2. **Model pick — defensible.** Why `gemini-2.5-flash`: tie model properties (free tier / low latency / strong at structured function-calling output / the job is parsing-into-actions, not long-form generation) to the job. Reference cost, latency, quality, output format explicitly.
   3. **The prompt — paste the real system prompt** you implemented, and **name the technique(s)** used (role prompting, constraints, few-shot) with one sentence why.
   4. **Failure modes + fallback — specific**, matching what you built in Phase 2.4.
   5. **Cost at scale — napkin math, 100 vs 100,000 users.** Look up current Gemini 2.5 Flash pricing (input/output token price), estimate tokens per command × commands per user, show the arithmetic, and the monthly $ at both scales. Note where the free tier ends. Mark any number I should re-verify with `[VERIFY]`.
   - Also include a short **"How we used AI to build it"** paragraph (honest, not exhaustive).
   - Include placeholders: `[INSERT GA4 SCREENSHOT]`, and the **metric call**: one real metric (e.g., activation = % of visitors who successfully run an AI command) + one vanity metric to ignore (e.g., raw total pageviews) — one line each.
   - Leave a slot at the very top for `[LOOM LINK]` and both teammates' names.

**B. `/docs/diagrams/flow.mmd` — Mermaid flowchart (Part 4.1).** Trace the real core flow start→finish: user types command → client → `/api/command` → (mark where the GA4 `ai_feature_used` event fires) → Gemini call with function declarations → **success branch** (execute actions, write Supabase, return summary, UI updates, event fires) vs **failure/empty branch** (no function call or API error → fallback message, no DB change, no event). It must match the built flow.

**C. `/docs/diagrams/data-model.mmd` — Mermaid erDiagram (Part 4.2).** The three tables, their key fields, and the one-to-many relationship (`supply_requests` → `supply_request_items`). Must match the real Supabase schema. Add a one-line note on how to export both diagrams to PNG (e.g., mermaid.live).

**D. `/docs/LOOM_SCRIPT.md` — a 4–6 minute Loom scaffold for TWO speakers.** Timed sections following the assignment: problem (~20s) → AI capability, naming the model + one prompt technique (~1min) → live demo on the link (~1.5min) → show the prompt/wiring + one analytics event firing (~1min) → one genuine surprise (~20s) → division of labor, both names on specific pieces (~30s). 
   - **Important:** write it as bullet prompts for what each speaker should explain *in their own words*, NOT a word-for-word script to read aloud. The grade depends on us demonstrating real understanding, so each bullet should be something we can speak to. Assign sections to "Speaker A" / "Speaker B" placeholders.

**E. `/docs/RUBRIC_CHECKLIST.md` — the full assignment final checklist** as checkboxes, each line mapped to its points and to where in the build it's satisfied, plus the "only the human can do this" items (create keys, deploy, screenshot, record Loom, export diagrams, submit).

**F. `/README.md`** — what the app is, how to run locally, env vars, and a link map to all `/docs`.

🧍 **Checkpoint 5:** Walk me through MEMO.md and the two diagrams and confirm each matches the live build.

---

## PHASE 6 — FINAL SELF-AUDIT

Re-read the assignment's grading tables and final checklist. For every sub-criterion, state in one line whether the build satisfies it and where, or flag it as a human-only task. List anything still open. Do not claim a human-only task (screenshot, Loom, deploy, key creation) is "done."

---

### THINGS ONLY THE HUMAN DOES (you cannot do these — surface them clearly, don't fake them):
- Create the Gemini API key (Google AI Studio), Supabase project + keys, GA4 property, Vercel + GitHub accounts.
- Run the deployment and provide the live URL.
- Capture the GA4 screenshot showing pageviews + `ai_feature_used` firing.
- Export the two Mermaid diagrams to PNG.
- Record the 4–6 min Loom (both teammates speaking).
- Final submission via the course form by **7 July 2026, 23:59**, both names on the memo, Loom link at the top.
