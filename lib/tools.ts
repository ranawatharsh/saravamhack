// Tool (function-calling) definitions + DB-backed executors.
// Every write is scoped to the authenticated property and the guest's room.

import { formatINR } from "./state";
import { hasIndicScript } from "./language";
import { translateToEnglish } from "./sarvam";
import { addFolioEntry, completeCheckout, createOrder, createTicket, createWakeup, getFolioTotal, listFolio } from "./repo";
import { fireWebhook } from "./webhook";
import type { MenuItem, OrderItem, Property, RoomRecord, TicketPriority, TicketType, UiAction } from "./types";

export interface ToolContext {
  property: Property;
  room: RoomRecord;
  /** Available menu items for this property (already filtered by available = true). */
  menu: MenuItem[];
  langCode: string;
  now: Date;
}

export interface ToolOutcome {
  result: Record<string, unknown>;
  action?: UiAction;
}

export const TOOLS: Array<Record<string, unknown>> = [
  {
    type: "function",
    function: {
      name: "place_room_service_order",
      description:
        "Place a room service order for the guest's room. Charges the order to that room's folio and sends it to the kitchen. Use exact menu ids from the MENU in the system prompt (e.g. 'veg-club-sandwich'), or the item name.",
      parameters: {
        type: "object",
        properties: {
          items: {
            type: "array",
            description: "Items to order",
            items: {
              type: "object",
              properties: {
                id: { type: "string", description: "Menu item id or name, e.g. 'veg-club-sandwich'" },
                quantity: { type: "integer", minimum: 1, maximum: 10, description: "How many of this item" },
              },
              required: ["id", "quantity"],
              additionalProperties: false,
            },
          },
          notes: {
            type: "string",
            description: "Special instructions from the guest, e.g. 'less spicy', 'no onion', 'Jain', 'gluten-free'",
          },
        },
        required: ["items"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_bill",
      description: "Fetch the guest's current folio for their room: every charge, the total in rupees, and whether the room has already been checked out.",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "express_checkout",
      description:
        "Complete express checkout for the guest's room and settle the bill. Only call with confirm=true AFTER you have told the guest the total from get_bill and the guest explicitly confirmed they want to check out.",
      parameters: {
        type: "object",
        properties: {
          confirm: { type: "boolean", description: "True only when the guest has explicitly confirmed checkout" },
        },
        required: ["confirm"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "request_housekeeping",
      description: "Send the housekeeping team to the guest's room for things like extra towels, pillows, toiletries, cleaning, or turndown service.",
      parameters: {
        type: "object",
        properties: {
          request: { type: "string", description: "What the guest needs, e.g. 'two extra bath towels'" },
          priority: { type: "string", enum: ["normal", "urgent"], description: "Use urgent only if the guest is waiting or insists" },
        },
        required: ["request"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "report_maintenance",
      description: "Report a maintenance problem in the guest's room (AC, water, electricity, WiFi, plumbing, lights, lock, TV, pests, noise) to the engineering team.",
      parameters: {
        type: "object",
        properties: {
          issue: { type: "string", description: "The problem in the guest's own words (plus your summary)" },
          priority: { type: "string", enum: ["normal", "urgent"], description: "Urgent for safety, water, power, AC failure or guest distress" },
        },
        required: ["issue"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "request_late_checkout",
      description:
        "Request a late checkout for the guest's room. Free until 2 PM (auto-approved); after 2 PM it needs front-desk approval and costs 1,000 rupees plus taxes.",
      parameters: {
        type: "object",
        properties: {
          until: { type: "string", description: "Requested checkout time as the guest said it, e.g. '2 PM', '1:30 PM', '16:00'" },
        },
        required: ["until"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "book_wakeup_call",
      description: "Schedule a wake-up call for the guest's room.",
      parameters: {
        type: "object",
        properties: {
          time: { type: "string", description: "Time for the wake-up call, e.g. '7:00 AM tomorrow'" },
        },
        required: ["time"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "book_taxi",
      description: "Book a taxi or airport transfer for the guest from the property.",
      parameters: {
        type: "object",
        properties: {
          destination: { type: "string", description: "Where to, e.g. 'Mopa Airport (GOX)', 'Dabolim Airport (GOI)', 'Panjim market'" },
          pickup_time: { type: "string", description: "Pickup time as the guest said it, e.g. '7:30 AM tomorrow'" },
          guests: { type: "integer", minimum: 1, maximum: 6, description: "Number of passengers" },
        },
        required: ["destination", "pickup_time"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "escalate_to_human",
      description:
        "Notify the front desk team to call or visit the guest. Use for anything you cannot solve, spa bookings, special requests, complaints, medical help or emergencies.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "What the guest needs and what the team should do" },
          urgency: { type: "string", enum: ["normal", "urgent"], description: "Urgent for medical, safety or distressed guests" },
        },
        required: ["reason"],
        additionalProperties: false,
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1).trimEnd() + "…";
}

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[₹$]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Tolerant menu matcher: exact id, id with underscores/spaces, or name similarity. */
export function resolveMenuItem(menu: MenuItem[], raw: string): MenuItem | undefined {
  if (!raw) return undefined;
  const direct = menu.find((m) => m.id === raw);
  if (direct) return direct;

  const dashed = raw.trim().toLowerCase().replace(/[\s_]+/g, "-").replace(/[^a-z0-9-]/g, "");
  const byId = menu.find((m) => m.id === dashed);
  if (byId) return byId;

  const q = normalizeKey(raw);
  if (!q) return undefined;
  const named = (m: MenuItem) => normalizeKey(m.name);
  const exact = menu.find((m) => named(m) === q);
  if (exact) return exact;
  const contains = menu.find((m) => named(m).includes(q) || q.includes(named(m)));
  if (contains) return contains;

  const qTokens = q.split(" ").filter((t) => t.length > 2);
  let best: { item: MenuItem; score: number } | null = null;
  for (const m of menu) {
    const tokens = named(m).split(" ");
    const hits = qTokens.filter((t) => tokens.some((w) => w === t || (t.length > 3 && (w.startsWith(t) || t.startsWith(w))))).length;
    if (hits > 0 && (!best || hits > best.score)) best = { item: m, score: hits };
  }
  return best?.item;
}

async function staffTranslation(text: string | undefined, langCode: string): Promise<string | undefined> {
  if (!text || !hasIndicScript(text)) return undefined;
  return (await translateToEnglish(text, langCode)) ?? undefined;
}

function parseArgs(rawArgs: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(rawArgs || "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function formatResortTime(now: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true }).format(now);
}

/** Parse "2 PM", "1:30 pm", "14:00", "noon" into {hour, minute}; defaults to 2:00 PM. */
function parseTime(raw: string): { hour: number; minute: number } {
  const clean = raw.trim().toLowerCase();
  if (!clean) return { hour: 14, minute: 0 };
  if (clean.includes("noon")) return { hour: 12, minute: 0 };
  const m = clean.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/);
  if (!m) return { hour: 14, minute: 0 };
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const meridiem = m[3];
  if (meridiem === "pm" && hour < 12) hour += 12;
  if (meridiem === "am" && hour === 12) hour = 0;
  if (!meridiem && hour >= 1 && hour <= 7) hour += 12;
  return { hour: Math.min(23, Math.max(0, hour)), minute: Math.min(59, Math.max(0, minute)) };
}

function formatClock(hour24: number, minute: number): string {
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const h12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return minute === 0 ? `${h12} ${suffix}` : `${h12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

// ---------------------------------------------------------------------------
// Tool implementations
// ---------------------------------------------------------------------------

export async function executeTool(name: string, rawArgs: string, ctx: ToolContext): Promise<ToolOutcome> {
  const args = parseArgs(rawArgs);
  const { property, room, menu, langCode, now } = ctx;
  const roomNumber = room.number;
  const guestName = room.guestName || "Guest";
  const nowIso = now.toISOString();

  const isCheckedOut = () => room.status === "checked_out";
  const checkedOutResult = (): ToolOutcome => ({
    result: {
      ok: false,
      error: `Room ${roomNumber} has already completed express checkout. New orders and requests cannot be placed. For anything else, ask the guest to contact the front desk.`,
    },
  });

  switch (name) {
    case "place_room_service_order": {
      if (isCheckedOut()) return checkedOutResult();
      const rawItems = Array.isArray(args.items) ? args.items : [];
      if (rawItems.length === 0) {
        return { result: { ok: false, error: "No items provided. Ask the guest what they would like from the menu." } };
      }

      const merged = new Map<string, OrderItem>();
      const unknown: string[] = [];
      for (const rawItem of rawItems.slice(0, 15)) {
        if (typeof rawItem !== "object" || rawItem === null) continue;
        const itemObj = rawItem as Record<string, unknown>;
        const rawId = asString(itemObj.id) || asString(itemObj.name);
        const qtyRaw = Number(itemObj.quantity ?? itemObj.qty ?? 1);
        const qty = Math.max(1, Math.min(10, Number.isFinite(qtyRaw) ? Math.round(qtyRaw) : 1));
        const menuItem = resolveMenuItem(menu, rawId);
        if (!menuItem) {
          if (rawId) unknown.push(rawId);
          continue;
        }
        const existing = merged.get(menuItem.id);
        if (existing) existing.qty = Math.min(10, existing.qty + qty);
        else merged.set(menuItem.id, { id: menuItem.id, name: menuItem.name, qty, price: menuItem.price });
      }

      if (merged.size === 0) {
        return {
          result: {
            ok: false,
            error: `None of these are on the menu: ${unknown.join(", ") || "unknown items"}. Apologise, name the unavailable item(s), and offer a specific closest in-menu alternative with its price.`,
            hint: "Use exact menu ids such as 'veg-club-sandwich'.",
          },
        };
      }

      const items = Array.from(merged.values());
      const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
      const maxPrep = Math.max(...items.map((i) => menu.find((m) => m.id === i.id)?.prepMins ?? 15));
      const etaMins = Math.ceil((maxPrep + 7) / 5) * 5;
      const notes = asString(args.notes) || undefined;
      const staffNote = await staffTranslation(notes, langCode);

      const order = await createOrder(property.id, {
        room: roomNumber,
        guestName,
        items,
        total,
        notes,
        staffNote,
        etaMins,
        languageCode: langCode,
      });

      const summary = items.map((i) => `${i.name} ×${i.qty}`).join(", ");
      await addFolioEntry(property.id, roomNumber, { label: `Room service — ${summary}`, amount: total, category: "fnb" });
      fireWebhook(property, "order.created", { order });

      const ignored = unknown.length > 0 ? ` I could not find: ${unknown.join(", ")}.` : "";
      return {
        result: {
          ok: true,
          orderId: order.id,
          items: items.map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
          total,
          etaMins,
          notes: notes ?? null,
          message: `Order ${order.id} sent to the kitchen.${ignored} It will be charged to Room ${roomNumber}'s folio and should arrive in about ${etaMins} minutes.`,
        },
        action: {
          kind: "order",
          id: order.id,
          label: `Order ${order.id}`,
          detail: `${summary} · ${formatINR(total)} · ETA ${etaMins} min`,
          ...(notes ? { notes } : {}),
          amount: total,
          status: "placed",
        },
      };
    }

    case "get_bill": {
      const entries = await listFolio(property.id, roomNumber);
      const total = entries.reduce((sum, e) => sum + e.amount, 0);
      const checkedOut = isCheckedOut();
      return {
        result: {
          ok: true,
          room: roomNumber,
          guestName,
          entries: entries.map((e) => ({ label: e.label, amount: e.amount })),
          total,
          currency: "INR",
          taxesNote: "All charges include applicable taxes.",
          checkedOut,
          note: checkedOut
            ? "This room has already checked out and the bill is settled."
            : "The bill is open. Read the total clearly and ask the guest to confirm before calling express_checkout.",
        },
        action: {
          kind: "bill",
          label: `Bill reviewed · ${formatINR(total)}`,
          detail: `${entries.length} charges · taxes included`,
          amount: total,
        },
      };
    }

    case "express_checkout": {
      if (isCheckedOut()) {
        return {
          result: {
            ok: false,
            alreadyCheckedOut: true,
            error: `Room ${roomNumber} has already checked out. The bill was settled earlier; no action needed.`,
          },
        };
      }
      if (args.confirm !== true) {
        return {
          result: {
            ok: false,
            needsConfirmation: true,
            error:
              "Checkout NOT completed: explicit guest confirmation is required. Tell the guest the total and ask if they want to proceed, then call express_checkout again with confirm=true.",
          },
        };
      }

      const done = await completeCheckout(property.id, roomNumber);
      if (!done) return { result: { ok: false, error: "Room not found." } };
      room.status = "checked_out"; // keep the in-memory copy consistent for later tool calls in this turn
      const total = done.total;
      const email = property.email || "the email on file";
      const ticket = await createTicket(property.id, {
        type: "checkout",
        room: roomNumber,
        guestName,
        title: "Express checkout completed",
        details: `Bill of ${formatINR(total)} settled by express checkout. Digital folio emailed to ${email}.`,
        status: "resolved",
        priority: "normal",
        languageCode: langCode,
      });
      fireWebhook(property, "checkout.completed", { room: roomNumber, guestName, total, ticket });

      const checkoutTime = formatResortTime(now);
      return {
        result: {
          ok: true,
          room: roomNumber,
          guestName,
          total,
          currency: "INR",
          email: property.email || null,
          checkoutTime,
          ticketId: ticket.id,
          message: `Express checkout complete at ${checkoutTime}. ${formatINR(total)} settled. Digital bill emailed to ${email}.`,
        },
        action: {
          kind: "checkout",
          id: ticket.id,
          label: "Express checkout complete",
          detail: `${formatINR(total)} settled · bill emailed to ${email}`,
          amount: total,
        },
      };
    }

    case "request_housekeeping": {
      if (isCheckedOut()) return checkedOutResult();
      const request = asString(args.request);
      if (!request) return { result: { ok: false, error: "Describe what the guest needs from housekeeping." } };
      const priority: TicketPriority = args.priority === "urgent" ? "urgent" : "normal";
      const etaMins = priority === "urgent" ? 5 : 15;
      const staffNote = await staffTranslation(request, langCode);
      const ticket = await createTicket(property.id, {
        type: "housekeeping",
        room: roomNumber,
        guestName,
        title: truncate(request, 60),
        details: request,
        staffNote,
        status: "open",
        priority,
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket });

      return {
        result: {
          ok: true,
          ticketId: ticket.id,
          priority,
          etaMins,
          message: `Housekeeping has been notified (${ticket.id}). They should reach Room ${roomNumber} in about ${etaMins} minutes.`,
        },
        action: { kind: "ticket", id: ticket.id, label: `Housekeeping ${ticket.id}`, detail: `${truncate(request, 64)} · ETA ${etaMins} min`, status: priority },
      };
    }

    case "report_maintenance": {
      if (isCheckedOut()) return checkedOutResult();
      const issue = asString(args.issue);
      if (!issue) return { result: { ok: false, error: "Describe the maintenance issue the guest reported." } };
      const priority: TicketPriority = args.priority === "urgent" ? "urgent" : "normal";
      const etaMins = priority === "urgent" ? 10 : 30;
      const staffNote = await staffTranslation(issue, langCode);
      const ticket = await createTicket(property.id, {
        type: "maintenance",
        room: roomNumber,
        guestName,
        title: truncate(issue, 60),
        details: issue,
        staffNote,
        status: "open",
        priority,
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket });

      return {
        result: {
          ok: true,
          ticketId: ticket.id,
          priority,
          etaMins,
          message: `Engineering has been dispatched (${ticket.id}). They should reach Room ${roomNumber} within ${etaMins} minutes.`,
        },
        action: { kind: "ticket", id: ticket.id, label: `Maintenance ${ticket.id}`, detail: `${truncate(issue, 64)} · ETA ${etaMins} min`, status: priority },
      };
    }

    case "request_late_checkout": {
      if (isCheckedOut()) return checkedOutResult();
      const untilRaw = asString(args.until);
      const { hour, minute } = parseTime(untilRaw);
      const label = formatClock(hour, minute);
      const approved = hour < 14 || (hour === 14 && minute === 0);
      const ticket = await createTicket(property.id, {
        type: "late_checkout",
        room: roomNumber,
        guestName,
        title: approved ? `Late checkout approved — until ${label}` : `Late checkout request — until ${label} (needs approval)`,
        details: approved
          ? "Auto-approved by Atithi: within the free 2 PM window. Housekeeping notified."
          : `Requested beyond 2 PM. Front desk to confirm availability and collect ${formatINR(1000)} plus taxes.`,
        status: approved ? "resolved" : "open",
        priority: approved ? "normal" : "high",
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket });

      return {
        result: {
          ok: true,
          approved,
          requestedTime: label,
          feeRupees: approved ? 0 : 1000,
          ticketId: ticket.id,
          message: approved
            ? `Late checkout until ${label} is approved at no charge. Ask the guest to relax and mention the team will note it for housekeeping.`
            : `Late checkout until ${label} is beyond the free 2 PM window. It costs 1,000 rupees plus taxes and needs front desk approval, which has been requested (${ticket.id}). Tell the guest the front desk will confirm shortly.`,
        },
        action: {
          kind: "late_checkout",
          id: ticket.id,
          label: approved ? `Late checkout approved · ${label}` : `Late checkout requested · ${label}`,
          detail: approved ? "Free until 2 PM · housekeeping notified" : `${formatINR(1000)} + taxes · awaiting front desk`,
          status: approved ? "approved" : "pending",
        },
      };
    }

    case "book_wakeup_call": {
      if (isCheckedOut()) return checkedOutResult();
      const time = asString(args.time);
      if (!time) return { result: { ok: false, error: "Ask the guest what time they want the wake-up call." } };
      const wake = await createWakeup(property.id, roomNumber, time);
      const ticket = await createTicket(property.id, {
        type: "wakeup",
        room: roomNumber,
        guestName,
        title: `Wake-up call — ${time}`,
        details: `Automated wake-up call scheduled for ${time}.`,
        status: "open",
        priority: "normal",
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket, wakeup: wake });

      return {
        result: { ok: true, wakeupId: wake.id, ticketId: ticket.id, time, message: `Wake-up call scheduled for ${time}. It is all set.` },
        action: { kind: "wakeup", id: ticket.id, label: `Wake-up call · ${time}`, detail: "Scheduled", status: "scheduled" },
      };
    }

    case "book_taxi": {
      if (isCheckedOut()) return checkedOutResult();
      const destination = asString(args.destination);
      const pickupTime = asString(args.pickup_time);
      if (!destination || !pickupTime) return { result: { ok: false, error: "Ask the guest for the destination and pickup time." } };
      const guestsRaw = Number(args.guests ?? 1);
      const guests = Math.max(1, Math.min(6, Number.isFinite(guestsRaw) ? Math.round(guestsRaw) : 1));
      const lower = destination.toLowerCase();
      let fare = 500;
      let travelMins = 20;
      if (lower.includes("mopa") || lower.includes("gox")) {
        fare = 1800;
        travelMins = 50;
      } else if (lower.includes("dabolim") || lower.includes("goi")) {
        fare = 1500;
        travelMins = 45;
      }
      const ticket = await createTicket(property.id, {
        type: "concierge",
        room: roomNumber,
        guestName,
        title: `Taxi — ${pickupTime} to ${truncate(destination, 40)}`,
        details: `${guests} guest(s). Pickup from ${property.name} at ${pickupTime}. Estimated fare ${formatINR(fare)}, travel time about ${travelMins} minutes.`,
        status: "open",
        priority: "normal",
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket });

      return {
        result: {
          ok: true,
          ticketId: ticket.id,
          destination,
          pickupTime,
          guests,
          estimatedFare: fare,
          travelMins,
          message: `Taxi requested (${ticket.id}) for ${pickupTime} to ${destination}. Estimated fare ${fare} rupees, about ${travelMins} minutes. Driver and vehicle details will be shared 30 minutes before pickup.`,
        },
        action: { kind: "ticket", id: ticket.id, label: `Taxi · ${pickupTime}`, detail: `${truncate(destination, 40)} · est. ${formatINR(fare)}`, status: "requested" },
      };
    }

    case "escalate_to_human": {
      const reason = asString(args.reason);
      if (!reason) return { result: { ok: false, error: "Describe why the front desk needs to get involved." } };
      const urgency = args.urgency === "urgent" ? "urgent" : "normal";
      const etaMins = urgency === "urgent" ? 2 : 5;
      const staffNote = await staffTranslation(reason, langCode);
      const ticket = await createTicket(property.id, {
        type: "escalation",
        room: roomNumber,
        guestName,
        title: truncate(reason, 64),
        details: reason,
        staffNote,
        status: "open",
        priority: urgency === "urgent" ? "urgent" : "high",
        languageCode: langCode,
      });
      fireWebhook(property, "ticket.created", { ticket });

      return {
        result: {
          ok: true,
          ticketId: ticket.id,
          urgency,
          etaMins,
          message: `The front desk team has been alerted (${ticket.id}) and will call or visit Room ${roomNumber} within about ${etaMins} minutes.`,
        },
        action: {
          kind: "escalation",
          id: ticket.id,
          label: `Front desk alerted ${ticket.id}`,
          detail: `${truncate(reason, 64)} · ${urgency === "urgent" ? "urgent" : "priority"}`,
          status: urgency,
        },
      };
    }

    default:
      return { result: { ok: false, error: `Unknown tool: ${name}` } };
  }
}
