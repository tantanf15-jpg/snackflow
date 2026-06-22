import { GoogleGenAI, Type } from '@google/genai';
import * as actions from './actions';

// =====================================================================
// SnackFlow's single AI capability: natural language -> inventory actions,
// via Gemini gemini-2.5-flash function calling.
//
// The function declarations below mirror the REAL functions in actions.js
// 1:1 (single source of truth — no business logic is duplicated here; this
// module only describes the functions to the model and dispatches to them).
// =====================================================================

export const MODEL = 'gemini-2.5-flash';

// ---- System prompt (documented for the Phase 5 memo) ----------------
// Technique(s): role prompting + explicit constraints + light interpretation
// guidance. Kept deterministic with a low temperature.
export const SYSTEM_PROMPT = `You are SnackFlow's inventory operations assistant. Translate the user's message into calls to the provided inventory functions. Only act on snacks that exist; to introduce a new snack use add_snack.

Constraints:
- Only call the provided functions. Do nothing outside snack inventory operations.
- Never invent quantities. Amounts and thresholds are positive integers.
- If the user is ambiguous, or names a snack that does not exist (and is not clearly introducing a new one), ask ONE brief clarifying question instead of guessing — and do not call any function in that case.

Use the conversation so far (memory):
- Resolve follow-up references from earlier turns. If the user gives an action or amount WITHOUT naming a snack (e.g. "now remove 3", "add 2 more", "set its threshold to 5", "double it"), apply it to the snack most recently discussed in this conversation. Only ask which snack if there is genuinely no snack in the prior context.

Interpretation guidance:
- "someone took/grabbed/ate N X" -> remove_stock(X, N).
- "we ran out of X" / "X is empty" -> remove all of X using its current quantity from the inventory snapshot below.
- "add N X" / "create X" / "stock N X": if X is already in the inventory, add_stock(X, N) to increase it; if X is NOT in the inventory, introduce it with add_snack(name=X, quantity=N). Only ask for clarification if X looks like a typo of an existing snack.
- "got/bought/delivered N X" of an existing snack -> add_stock(X, N).
- "order/restock more X" or "we need more X" -> create_supply_request with that item.
- "restock everything that's low" -> create_supply_request with only_low_stock: true.

After acting, reply with one short, friendly sentence summarizing exactly what changed.`;

// ---- Function declarations (mirror actions.js) ----------------------
const functionDeclarations = [
  {
    name: 'add_stock',
    description: 'Increase the quantity of an existing snack by a positive amount.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Existing snack name.' },
        amount: { type: Type.INTEGER, description: 'Positive whole number to add.' },
      },
      required: ['name', 'amount'],
    },
  },
  {
    name: 'remove_stock',
    description: 'Decrease the quantity of an existing snack by a positive amount (clamped at 0).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Existing snack name.' },
        amount: { type: Type.INTEGER, description: 'Positive whole number to remove.' },
      },
      required: ['name', 'amount'],
    },
  },
  {
    name: 'set_threshold',
    description: "Set an existing snack's low-stock threshold.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        threshold: { type: Type.INTEGER, description: 'Non-negative whole number.' },
      },
      required: ['name', 'threshold'],
    },
  },
  {
    name: 'add_snack',
    description: 'Introduce a brand-new snack to the inventory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        quantity: { type: Type.INTEGER, description: 'Starting quantity (default 0).' },
        threshold: { type: Type.INTEGER, description: 'Low-stock threshold (default 0).' },
        emoji: { type: Type.STRING },
        unit: { type: Type.STRING, description: "e.g. 'bags', 'cartons'." },
      },
      required: ['name'],
    },
  },
  {
    name: 'list_low_stock',
    description: 'List all snacks at or below their threshold. Read-only.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'create_supply_request',
    description:
      'Create/merge an open supply (restock) request. If only_low_stock is true, auto-fill from snacks at/below threshold; otherwise use the provided items.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        only_low_stock: { type: Type.BOOLEAN },
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              amount: { type: Type.INTEGER },
            },
            required: ['name', 'amount'],
          },
        },
        note: { type: Type.STRING },
      },
    },
  },
];

// ---- name -> real function dispatch table ---------------------------
const FUNCTIONS = {
  add_stock: actions.add_stock,
  remove_stock: actions.remove_stock,
  set_threshold: actions.set_threshold,
  add_snack: actions.add_snack,
  list_low_stock: actions.list_low_stock,
  create_supply_request: actions.create_supply_request,
};

// Friendly label for an action the UI can show as a "✅ ..." chip.
function labelFor(name, r) {
  switch (name) {
    case 'add_stock': return `Added ${r.amount} ${r.name} (now ${r.quantity})`;
    case 'remove_stock': return `Removed ${r.amount} ${r.name} (now ${r.quantity})`;
    case 'set_threshold': return `Set ${r.name} threshold to ${r.threshold}`;
    case 'add_snack': return `Added new snack ${r.name}`;
    case 'create_supply_request':
      return `${r.merged ? 'Updated' : 'Created'} supply request (${r.count} item${r.count === 1 ? '' : 's'})`;
    default: return name;
  }
}

// Call Gemini with a short retry on transient errors (503 high-demand / 429
// rate-limit). Anything that still fails after retries is thrown and handled
// by the caller's fallback. Bounded so the request never hangs.
async function generate(ai, params, tries = 3) {
  let lastErr;
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message || e);
      const transient = /(\b429\b|\b503\b|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|high demand)/i.test(msg);
      if (!transient || attempt === tries - 1) throw e;
      const m = msg.match(/retry\w*["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
      const waitMs = Math.min(m ? Math.ceil(parseFloat(m[1]) * 1000) : 1200 * (attempt + 1), 5000);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

// Cap conversation history sent to the model. We keep the last `maxUserTurns`
// real user messages and everything after the earliest kept one, so the slice
// always starts on a clean user turn and never splits a functionCall from its
// functionResponse (which would be an invalid sequence for Gemini).
function capHistory(contents, maxUserTurns = 15) {
  const userTextTurns = [];
  contents.forEach((c, i) => {
    if (c.role === 'user' && (c.parts || []).some((p) => typeof p.text === 'string')) {
      userTextTurns.push(i);
    }
  });
  if (userTextTurns.length <= maxUserTurns) return contents;
  return contents.slice(userTextTurns[userTextTurns.length - maxUserTurns]);
}

// ---- the controlled function-calling loop ---------------------------
// `history` is the prior Gemini `contents` array (user + model turns, including
// function calls and their results), replayed so the model has session memory.
export async function runCommand(history, userText) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  // Ground the model in the CURRENT real inventory (regenerated every turn) so
  // it never invents snacks/quantities even as the conversation grows.
  const snacks = await actions.getSnacks();
  const snapshot = snacks.length
    ? snacks.map((s) => `- ${s.name}: ${s.quantity} ${s.unit || 'units'} (low at <=${s.threshold})`).join('\n')
    : '(inventory is empty)';
  const systemInstruction = `${SYSTEM_PROMPT}\n\nCurrent inventory snapshot:\n${snapshot}`;

  const prior = Array.isArray(history) ? history : [];
  const contents = capHistory([...prior, { role: 'user', parts: [{ text: userText }] }]);
  const performed = [];
  let finalText = '';
  let aiInterrupted = false;

  for (let i = 0; i < 5; i++) {
    let response;
    try {
      response = await generate(ai, {
        model: MODEL,
        contents,
        config: {
          systemInstruction,
          temperature: 0.1,
          tools: [{ functionDeclarations }],
        },
      });
    } catch (e) {
      // Gemini failed this turn (rate limit / high demand / network).
      // If we already changed the DB, keep those results; otherwise let the
      // route show the friendly "AI is busy" message.
      if (performed.length) {
        aiInterrupted = true;
        break;
      }
      throw e;
    }

    const calls = response.functionCalls || [];
    if (calls.length === 0) {
      finalText = response.text || '';
      break;
    }

    // Record the model's function-call turn.
    const modelParts = response.candidates?.[0]?.content?.parts || calls.map((c) => ({ functionCall: c }));
    contents.push({ role: 'model', parts: modelParts });

    // Execute each call against the real functions and feed results back.
    const responseParts = [];
    for (const call of calls) {
      const fn = FUNCTIONS[call.name];
      const result = fn ? await fn(call.args || {}) : { error: `Unknown function: ${call.name}` };
      if (result?.ok && call.name !== 'list_low_stock') {
        performed.push({ name: call.name, label: labelFor(call.name, result), result });
      }
      responseParts.push({ functionResponse: { name: call.name, response: result } });
    }
    contents.push({ role: 'user', parts: responseParts });
  }

  if (!finalText) {
    if (performed.length) {
      // Synthesize a summary from what actually happened (used when the loop
      // hits its cap, or the AI was interrupted after changes were applied).
      const list = performed.map((p) => p.label).join(' · ');
      finalText = aiInterrupted
        ? `Applied: ${list}. (The AI was busy writing its summary, but your changes are saved.)`
        : `Applied: ${list}.`;
    } else {
      finalText = "I couldn't quite parse that. Try naming a snack and an amount, e.g. \"add 5 chips\".";
    }
  }

  // Always end history on a model turn so the next user message appends cleanly.
  contents.push({ role: 'model', parts: [{ text: finalText }] });

  return { summary: finalText, actions: performed, history: contents };
}
