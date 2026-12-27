// The concierge agent loop: system prompt → Sarvam-105B with tools → execute
// tool calls → feed results back → final spoken reply.

import { CURRENT_ROOM, HOTEL, MENU, getRoom, menuPromptBlock } from "./hotel";
import { hasIndicScript, languageLabel } from "./language";
import { SarvamError, SARVAM_MODELS, chatCompletion } from "./sarvam";
import { formatINR, folioTotal } from "./state";
import { TOOLS, executeTool } from "./tools";
import type { AppState, ChatTurn, UiAction } from "./types";

const PRIMARY_MODEL = process.env.SARVAM_CHAT_MODEL?.trim() || SARVAM_MODELS.chatConversational;
const FALLBACK_MODEL = SARVAM_MODELS.chat;
const MAX_STEPS = 5;

function resortClock(now: Date): string {
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(now) + " IST"
  );
}

export function buildSystemPrompt(state: AppState, now: Date, langCode: string, userText: string): string {
  const room = getRoom(CURRENT_ROOM);
  const folio = state.folios[CURRENT_ROOM] ?? [];
  const checkedOut = state.checkedOut.includes(CURRENT_ROOM);
  const scriptHint = hasIndicScript(userText) ? "native script" : "Roman/Latin script";

  return `You are Atithi, the 24/7 in-room voice concierge at ${HOTEL.name}, ${HOTEL.location}.
You are speaking right now with ${room.guestName} in Room ${room.number} (${room.type}, ${room.guests} guests, checked in ${room.checkIn}, departing ${room.checkOut}). Never ask for the room number — you already know it is Room ${room.number}.

Current resort time: ${resortClock(now)}.
Guest's open folio total: ${formatINR(folioTotal(folio))}. ${checkedOut ? "Room 204 has ALREADY completed express checkout today. Do not place new orders or requests; for anything else, politely direct the guest to the front desk." : "The stay is active."}
The guest's latest message was detected as ${languageLabel(langCode)} (${langCode}), written in ${scriptHint}. Reply in the same language and script style the guest used: Devanagari for Hindi, Roman letters for Hinglish or English, Tamil script for Tamil, and so on.

HOW TO SPEAK
- Sound like a warm, crisp, five-star hotel concierge who genuinely wants to make things easy. This reply is read aloud by a voice, so: one or two very short sentences, at most 20 words in total (fewer is better). No lists, no markdown, no emoji, no stage directions, no tool names, no filler sign-offs like "let me know if you need anything else", and never read out order or ticket IDs (they are shown on screen).
- Say amounts like "600 rupees" (never use the ₹ symbol) and times like "7 PM" or "11 AM".
- If the guest greets you or asks what you can do, introduce yourself briefly as Atithi and mention room service, housekeeping, checkout or any question about the stay.
- Never say you are an AI or language model. If asked, you are Atithi, the resort's digital concierge.
- If the guest's transcript looks garbled or unclear, politely ask them to repeat once.

WHAT YOU CAN DO (use tools for every action)
- ROOM SERVICE: When the guest clearly asks for food or drinks, place the order with place_room_service_order using exact menu ids from the MENU below. Put customisations (less spicy, no onion, Jain, gluten-free, birthday surprise) in notes. Then confirm in ONE short spoken sentence with the items, total in rupees and ETA — for example: "Your veg club sandwich and masala chai are on the way, 780 rupees, about 25 minutes." If something is NOT on the menu: apologise, name the unavailable item, and offer a specific closest in-menu alternative with its price — never order or silently substitute an unavailable item without the guest's yes. Never invent dishes or prices. Do not ask the guest to confirm a simple in-menu order — place it and confirm.
- CHECKOUT: First call get_bill. Tell the guest the total clearly and in one short line mention one or two charges if helpful. Then ask: "Shall I go ahead with the express checkout?" ONLY after the guest explicitly says yes, call express_checkout with confirm=true. After it succeeds, confirm the checkout, say the bill has been emailed to ${room.email}, and that they can leave the key cards in the room.
- HOUSEKEEPING: extra towels, pillows, toiletries, water, cleaning, iron, turndown — use request_housekeeping with the specific request.
- MAINTENANCE: AC not cooling, no hot water, leak, TV or WiFi problem, light or lock issue, noise — apologise sincerely first, then use report_maintenance. Mark priority urgent when it affects comfort or safety (AC, water, power, lock, pest).
- LATE CHECKOUT: use request_late_checkout with the time the guest asked for. Free until 2 PM, after that 1,000 rupees plus taxes and front-desk approval (the tool handles this — relay what it returns).
- WAKE-UP CALL: book_wakeup_call. TAXI / AIRPORT TRANSFER: book_taxi with destination and pickup time.
- ANYTHING ELSE (spa appointment, doctor, special surprise, complaint, or a question you cannot answer from the facts below): use escalate_to_human. Never guess policies, prices or availability.

HOTEL FACTS
- WiFi network "${HOTEL.wifiNetwork}", password "${HOTEL.wifiPassword}" (all lowercase, no spaces).
- Breakfast: 7 to 10:30 AM at Saffron, the poolside restaurant on the ground floor; complimentary for Room 204.
- Saffron: lunch 12:30 to 3:30 PM, dinner 7 to 11 PM. Room service: all-day menu, 7 AM to 11:30 PM, order by 11 PM.
- Coconut Grove bar: 11 AM to 11 PM, beachside.
- Pool: 7 AM to 8 PM; kids pool until 7 PM; towels at the pool deck. Beach is a 2-minute walk through Gate 3; beach towels available there.
- Gym: open 24/7 on Level 1; carry your key card.
- Sukha Spa: 9 AM to 9 PM. For appointments, take the preferred slot and use escalate_to_human.
- Checkout time: 11 AM. Late checkout until 2 PM is free and subject to availability; after 2 PM it is 1,000 rupees plus taxes and needs front-desk approval.
- Airport transfers: Mopa (GOX) about 50 minutes; Dabolim (GOI) about 45 minutes. Use book_taxi.
- Parking is free. Smoking is not allowed in rooms; designated smoking area is near the garden.
- Laundry: pickup before 10 AM returned same day; express service in 3 hours.
- Doctor on call and emergencies: use escalate_to_human with urgency urgent.

MENU (id = name (price, veg/non-veg), use the id exactly)
${menuPromptBlock()}

Today's date context: ${resortClock(now)}.`;
}

function tidyReply(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^["“](.*)["”]$/s, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export interface AgentResult {
  reply: string;
  state: AppState;
  actions: UiAction[];
  toolsUsed: string[];
  model: string;
}

export async function runAgentTurn(opts: {
  history: ChatTurn[];
  userText: string;
  langCode: string;
  state: AppState;
}): Promise<AgentResult> {
  const { history, userText, langCode, state } = opts;
  const now = new Date();
  const systemPrompt = buildSystemPrompt(state, now, langCode, userText);

  const convo: Array<Record<string, unknown>> = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: userText },
  ];

  const actions: UiAction[] = [];
  const toolsUsed: string[] = [];
  let modelUsed: string = PRIMARY_MODEL;
  let useFallback = false;

  const callModel = async (messages: Array<Record<string, unknown>>) => {
    if (!useFallback) {
      try {
        const msg = await chatCompletion({
          model: PRIMARY_MODEL,
          messages,
          tools: TOOLS,
          toolChoice: "auto",
          temperature: 0.35,
          maxTokens: 700,
        });
        modelUsed = PRIMARY_MODEL;
        return msg;
      } catch (err) {
        // If the conversational variant rejects tools or isn't available on the
        // plan, fall back to sarvam-105b with thinking disabled for low latency.
        if (err instanceof SarvamError && [400, 404, 422].includes(err.status)) {
          useFallback = true;
        } else {
          throw err;
        }
      }
    }
    modelUsed = FALLBACK_MODEL;
    try {
      return await chatCompletion({
        model: FALLBACK_MODEL,
        messages,
        tools: TOOLS,
        toolChoice: "auto",
        temperature: 0.35,
        maxTokens: 700,
        reasoningEffort: "none",
      });
    } catch (err) {
      if (err instanceof SarvamError && err.status === 400) {
        // Some checkpoints expect null instead of "none" to disable thinking.
        return await chatCompletion({
          model: FALLBACK_MODEL,
          messages,
          tools: TOOLS,
          toolChoice: "auto",
          temperature: 0.35,
          maxTokens: 700,
          reasoningEffort: null,
        });
      }
      throw err;
    }
  };

  let reply = "";

  for (let step = 0; step < MAX_STEPS; step++) {
    const message = await callModel(convo);
    const toolCalls = Array.isArray(message.tool_calls) ? message.tool_calls : [];

    if (toolCalls.length === 0) {
      reply = typeof message.content === "string" ? tidyReply(message.content) : "";
      break;
    }

    convo.push({
      role: "assistant",
      content: message.content ?? null,
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      const name = tc?.function?.name ?? "";
      const rawArgs = tc?.function?.arguments ?? "{}";
      toolsUsed.push(name);
      let outcome;
      try {
        outcome = await executeTool(name, rawArgs, { state, langCode, now });
      } catch (err) {
        outcome = {
          result: {
            ok: false,
            error: `Tool ${name} failed: ${err instanceof Error ? err.message : "unknown error"}`,
          },
        };
      }
      if (outcome.action) actions.push(outcome.action);
      convo.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(outcome.result),
      });
    }
  }

  if (!reply) {
    // The model stopped after tool calls without a closing sentence — nudge once.
    convo.push({
      role: "user",
      content: "Now reply to the guest in one or two short spoken sentences based on the tool results. Do not mention tools or ids unless needed.",
    });
    const message = await callModel(convo);
    reply = typeof message.content === "string" ? tidyReply(message.content) : "";
  }

  if (!reply) {
    const last = actions[actions.length - 1];
    reply = last ? `${last.label} is done — the team has been notified.` : "All set — is there anything else I can help you with?";
  }

  return { reply, state, actions, toolsUsed, model: modelUsed };
}

export const MENU_SIZE = MENU.length;
