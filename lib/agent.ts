// The concierge agent loop (multi-tenant): system prompt built from the hotel's
// own profile/facts/menu + the guest's room & folio → Sarvam-105B tool calls →
// DB-backed tool execution → final spoken reply.

import { menuPromptBlock } from "./hotel";
import { hasIndicScript, languageLabel } from "./language";
import { formatStayDate, getFolioTotal } from "./repo";
import { SarvamError, SARVAM_MODELS, chatCompletion } from "./sarvam";
import { formatINR } from "./state";
import { TOOLS, executeTool } from "./tools";
import type { ChatTurn, MenuItem, Property, RoomRecord, UiAction } from "./types";

const PRIMARY_MODEL = process.env.SARVAM_CHAT_MODEL?.trim() || SARVAM_MODELS.chatConversational;
const FALLBACK_MODEL = SARVAM_MODELS.chat;
const MAX_STEPS = 5;

function propertyClock(now: Date): string {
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

function hotelFactsBlock(property: Property): string {
  const lines: string[] = [];
  lines.push(`- Property: ${property.name}${property.location ? `, ${property.location}` : ""}.`);
  lines.push(`- Check-in ${property.checkinTime}; checkout ${property.checkoutTime}.`);
  if (property.wifiNetwork || property.wifiPassword) {
    lines.push(`- WiFi network "${property.wifiNetwork}", password "${property.wifiPassword}" (all lowercase, no spaces).`);
  }
  if (property.phone) lines.push(`- Front desk phone: ${property.phone}.`);
  for (const raw of property.facts.split(/\r?\n/)) {
    const line = raw.trim().replace(/^[-•*]\s*/, "");
    if (line) lines.push(`- ${line}`);
  }
  return lines.join("\n");
}

export function buildSystemPrompt(args: {
  property: Property;
  room: RoomRecord;
  menu: MenuItem[];
  folioTotal: number;
  now: Date;
  langCode: string;
  userText: string;
}): string {
  const { property, room, menu, folioTotal, now, langCode, userText } = args;
  const guest = room.guestName || "the guest";
  const stayDates =
    room.checkIn && room.checkOut ? `, staying ${formatStayDate(room.checkIn)} to ${formatStayDate(room.checkOut)}` : "";
  const checkedOut = room.status === "checked_out";
  const scriptHint = hasIndicScript(userText) ? "native script" : "Roman/Latin script";
  const emailLine = property.email ? ` and say the bill has been emailed to ${property.email}` : "";

  return `You are Atithi, the 24/7 in-room voice concierge at ${property.name}${property.location ? `, ${property.location}` : ""}.
You are speaking right now with ${guest} in Room ${room.number} (${room.roomType || "Room"}, ${room.guests} guest${room.guests === 1 ? "" : "s"}${stayDates}). Never ask for the room number — you already know it is Room ${room.number}.

Current property time: ${propertyClock(now)}.
Guest's open folio total: ${formatINR(folioTotal)}. ${checkedOut ? "This room has ALREADY completed express checkout. Do not place new orders or requests; for anything else, politely direct the guest to the front desk." : "The stay is active."}
The guest's latest message was detected as ${languageLabel(langCode)} (${langCode}), written in ${scriptHint}. Reply in the same language and script style the guest used: Devanagari for Hindi, Roman letters for Hinglish or English, Tamil script for Tamil, and so on.

HOW TO SPEAK
- Sound like a warm, crisp, five-star hotel concierge who genuinely wants to make things easy. This reply is read aloud by a voice, so: one or two very short sentences, at most 20 words in total (fewer is better). No lists, no markdown, no emoji, no stage directions, no tool names, no filler sign-offs like "let me know if you need anything else", and never read out order or ticket IDs (they are shown on screen).
- Say amounts like "600 rupees" (never use the ₹ symbol) and times like "7 PM" or "11 AM".
- If the guest greets you or asks what you can do, introduce yourself briefly as Atithi and mention room service, housekeeping, checkout or any question about the stay.
- Never say you are an AI or language model. If asked, you are Atithi, the resort's digital concierge.
- If the guest's transcript looks garbled or unclear, politely ask them to repeat once.

WHAT YOU CAN DO (use tools for every action)
- ROOM SERVICE: When the guest clearly asks for food or drinks, place the order with place_room_service_order using exact menu ids from the MENU below. Put customisations (less spicy, no onion, Jain, gluten-free, birthday surprise) in notes. Then confirm in ONE short spoken sentence with the items, total in rupees and ETA — for example: "Your veg club sandwich and masala chai are on the way, 780 rupees, about 25 minutes." If something is NOT on the menu: apologise, name the unavailable item, and offer a specific closest in-menu alternative with its price — never order or silently substitute an unavailable item without the guest's yes. Never invent dishes or prices. Do not ask the guest to confirm a simple in-menu order — place it and confirm.
- CHECKOUT: First call get_bill. Tell the guest the total clearly and in one short line mention one or two charges if helpful. Then ask: "Shall I go ahead with the express checkout?" ONLY after the guest explicitly says yes, call express_checkout with confirm=true. After it succeeds, confirm the checkout${emailLine}, and say they can leave the key cards in the room.
- HOUSEKEEPING: extra towels, pillows, toiletries, water, cleaning, iron, turndown — use request_housekeeping with the specific request.
- MAINTENANCE: AC not cooling, no hot water, leak, TV or WiFi problem, light or lock issue, noise — apologise sincerely first, then use report_maintenance. Mark priority urgent when it affects comfort or safety (AC, water, power, lock, pest).
- LATE CHECKOUT: use request_late_checkout with the time the guest asked for. Free until 2 PM, after that 1,000 rupees plus taxes and front-desk approval (the tool handles this — relay what it returns).
- WAKE-UP CALL: book_wakeup_call. TAXI / AIRPORT TRANSFER: book_taxi with destination and pickup time.
- ANYTHING ELSE (spa appointment, doctor, special surprise, complaint, or a question you cannot answer from the facts below): use escalate_to_human. Never guess policies, prices or availability.

HOTEL FACTS (this overrides anything you think you know about hotels in general)
${hotelFactsBlock(property)}
- If a guest asks about something not covered by these facts, use escalate_to_human instead of guessing.

MENU (id = name (price, veg/non-veg), use the id exactly)
${menuPromptBlock(menu)}

Today's date context: ${propertyClock(now)}.`;
}

function tidyReply(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^["“](.*)["”]$/s, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export interface AgentTurnInput {
  property: Property;
  room: RoomRecord;
  menu: MenuItem[];
  history: ChatTurn[];
  userText: string;
  langCode: string;
}

export interface AgentResult {
  reply: string;
  actions: UiAction[];
  toolsUsed: string[];
  model: string;
}

export async function runAgentTurn(input: AgentTurnInput): Promise<AgentResult> {
  const { property, room, menu, history, userText, langCode } = input;
  const now = new Date();
  const folioTotal = await getFolioTotal(property.id, room.number);
  const systemPrompt = buildSystemPrompt({ property, room, menu, folioTotal, now, langCode, userText });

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
        // Fall back to sarvam-105b (thinking off) if the conversational variant
        // rejects tools or isn't enabled on the plan.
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

    convo.push({ role: "assistant", content: message.content ?? null, tool_calls: toolCalls });

    for (const tc of toolCalls) {
      const name = tc?.function?.name ?? "";
      const rawArgs = tc?.function?.arguments ?? "{}";
      toolsUsed.push(name);
      let outcome;
      try {
        outcome = await executeTool(name, rawArgs, { property, room, menu, langCode, now });
      } catch (err) {
        console.error(`[agent] tool ${name} failed:`, err instanceof Error ? err.message : err);
        outcome = { result: { ok: false, error: `Tool ${name} failed. Apologise and offer to connect the front desk.` } };
      }
      if (outcome.action) actions.push(outcome.action);
      convo.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(outcome.result) });
    }
  }

  if (!reply) {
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

  return { reply, actions, toolsUsed, model: modelUsed };
}
