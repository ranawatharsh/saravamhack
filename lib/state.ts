// Operational state for the demo (folios, orders, tickets, checkouts).
// The state lives in the browser's localStorage and is passed to the stateless
// API on every turn, so the app works on serverless hosting with no database.

import { CURRENT_ROOM, getRoom, ROOMS } from "./hotel";
import type {
  AppState,
  CheckoutRecord,
  FolioEntry,
  Order,
  OrderStatus,
  Ticket,
  TicketPriority,
  TicketStatus,
  TicketType,
  Wakeup,
} from "./types";

export const STATE_VERSION = 1;

export function formatINR(amount: number): string {
  return "₹" + Math.round(amount).toLocaleString("en-IN");
}

export function folioTotal(entries: FolioEntry[]): number {
  return entries.reduce((sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0), 0);
}

function isoAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** Fresh seed data for the demo property. Timestamps are relative to "now". */
export function createInitialState(): AppState {
  const folios: Record<string, FolioEntry[]> = {
    "204": [
      { id: "F-204-1", label: "Room tariff — Deluxe Garden View (2 nights)", amount: 16000, category: "room", at: isoAgo(52 * 60) },
      { id: "F-204-2", label: "Sukha Spa — Aroma massage (60 min)", amount: 2400, category: "spa", at: isoAgo(28 * 60) },
      { id: "F-204-3", label: "Laundry — express service", amount: 650, category: "other", at: isoAgo(22 * 60) },
      { id: "F-204-4", label: "Mini bar — snacks & beverages", amount: 480, category: "fnb", at: isoAgo(5 * 60) },
    ],
    "112": [
      { id: "F-112-1", label: "Room tariff — Premium Pool View (3 nights)", amount: 28500, category: "room", at: isoAgo(50 * 60) },
      { id: "F-112-2", label: "Coconut Grove — dinner", amount: 1850, category: "fnb", at: isoAgo(20 * 60) },
    ],
    "210": [
      { id: "F-210-1", label: "Room tariff — Deluxe Garden View (3 nights)", amount: 24000, category: "room", at: isoAgo(70 * 60) },
    ],
  };

  const orders: Order[] = [
    {
      id: "ORD-4802",
      room: "112",
      guestName: "Meera Iyer",
      items: [
        { id: "filter-coffee", name: "Filter Coffee", qty: 1, price: 160 },
        { id: "veg-club-sandwich", name: "Veg Club Sandwich", qty: 1, price: 420 },
      ],
      total: 580,
      status: "delivered",
      createdAt: isoAgo(55),
      etaMins: 25,
    },
  ];

  const tickets: Ticket[] = [
    {
      id: "REQ-7301",
      type: "housekeeping",
      room: "112",
      guestName: "Meera Iyer",
      title: "Extra bath towels",
      details: "Two extra bath towels and one shower cap.",
      status: "in_progress",
      priority: "normal",
      createdAt: isoAgo(18),
    },
    {
      id: "REQ-7294",
      type: "maintenance",
      room: "210",
      guestName: "Rohan & Kavya Mehta",
      title: "AC filter cleaning",
      details: "Airflow felt weak. Filter cleaned and unit tested; cooling is normal now.",
      status: "resolved",
      priority: "normal",
      createdAt: isoAgo(135),
    },
    {
      id: "REQ-7288",
      type: "housekeeping",
      room: "204",
      guestName: "Aarav Sharma",
      title: "Extra pillows",
      details: "Two extra pillows delivered.",
      status: "resolved",
      priority: "normal",
      createdAt: isoAgo(170),
    },
  ];

  return {
    version: STATE_VERSION,
    folios,
    checkedOut: [],
    orders,
    tickets,
    wakeups: [],
    checkouts: [],
  };
}

// ---------------------------------------------------------------------------
// Validation — the client sends state back on every turn, so treat it as
// untrusted input and coerce it into a safe shape.
// ---------------------------------------------------------------------------

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

const ORDER_STATUSES: OrderStatus[] = ["placed", "preparing", "out_for_delivery", "delivered"];
const TICKET_STATUSES: TicketStatus[] = ["open", "in_progress", "resolved"];
const TICKET_TYPES: TicketType[] = [
  "housekeeping",
  "maintenance",
  "concierge",
  "late_checkout",
  "escalation",
  "wakeup",
  "checkout",
];
const PRIORITIES: TicketPriority[] = ["low", "normal", "high", "urgent"];

function coerceFolio(raw: unknown): FolioEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: FolioEntry[] = [];
  for (const e of raw.slice(0, 60)) {
    if (!isObj(e)) continue;
    out.push({
      id: str(e.id, `F-${out.length + 1}`),
      label: str(e.label, "Charge").slice(0, 160),
      amount: num(e.amount),
      category: (["room", "fnb", "spa", "other"] as const).includes(e.category as never)
        ? (e.category as FolioEntry["category"])
        : "other",
      at: str(e.at, new Date().toISOString()),
    });
  }
  return out;
}

function coerceOrder(raw: unknown): Order | null {
  if (!isObj(raw) || !str(raw.id) || !str(raw.room)) return null;
  const items = Array.isArray(raw.items)
    ? raw.items.slice(0, 30).filter(isObj).map((i) => ({
        id: str(i.id),
        name: str(i.name, "Item").slice(0, 80),
        qty: Math.max(1, Math.min(50, Math.round(num(i.qty, 1)))),
        price: num(i.price),
      }))
    : [];
  return {
    id: str(raw.id),
    room: str(raw.room),
    guestName: str(raw.guestName, getRoom(str(raw.room)).guestName),
    items,
    total: num(raw.total),
    notes: typeof raw.notes === "string" ? raw.notes.slice(0, 400) : undefined,
    staffNote: typeof raw.staffNote === "string" ? raw.staffNote.slice(0, 400) : undefined,
    status: ORDER_STATUSES.includes(raw.status as OrderStatus) ? (raw.status as OrderStatus) : "placed",
    createdAt: str(raw.createdAt, new Date().toISOString()),
    etaMins: Math.max(0, Math.min(180, Math.round(num(raw.etaMins, 25)))),
    languageCode: typeof raw.languageCode === "string" ? raw.languageCode : undefined,
  };
}

function coerceTicket(raw: unknown): Ticket | null {
  if (!isObj(raw) || !str(raw.id) || !str(raw.room)) return null;
  return {
    id: str(raw.id),
    type: TICKET_TYPES.includes(raw.type as TicketType) ? (raw.type as TicketType) : "concierge",
    room: str(raw.room),
    guestName: str(raw.guestName, getRoom(str(raw.room)).guestName),
    title: str(raw.title, "Request").slice(0, 140),
    details: str(raw.details, "").slice(0, 600),
    staffNote: typeof raw.staffNote === "string" ? raw.staffNote.slice(0, 600) : undefined,
    status: TICKET_STATUSES.includes(raw.status as TicketStatus) ? (raw.status as TicketStatus) : "open",
    priority: PRIORITIES.includes(raw.priority as TicketPriority) ? (raw.priority as TicketPriority) : "normal",
    createdAt: str(raw.createdAt, new Date().toISOString()),
    languageCode: typeof raw.languageCode === "string" ? raw.languageCode : undefined,
  };
}

export function normalizeState(raw: unknown): AppState {
  if (!isObj(raw)) return createInitialState();

  const fallback = createInitialState();

  const folios: Record<string, FolioEntry[]> = {};
  if (isObj(raw.folios)) {
    for (const [room, entries] of Object.entries(raw.folios)) {
      if (!ROOMS.some((r) => r.number === room)) continue;
      folios[room] = coerceFolio(entries);
    }
  } else {
    Object.assign(folios, fallback.folios);
  }

  const checkedOut = Array.isArray(raw.checkedOut)
    ? raw.checkedOut.filter((r): r is string => typeof r === "string" && ROOMS.some((x) => x.number === r)).slice(0, 50)
    : [];

  const orders = Array.isArray(raw.orders)
    ? raw.orders.slice(0, 80).map(coerceOrder).filter((o): o is Order => o !== null)
    : fallback.orders;

  const tickets = Array.isArray(raw.tickets)
    ? raw.tickets.slice(0, 150).map(coerceTicket).filter((t): t is Ticket => t !== null)
    : fallback.tickets;

  const wakeups: Wakeup[] = Array.isArray(raw.wakeups)
    ? raw.wakeups
        .slice(0, 40)
        .filter(isObj)
        .map((w) => ({
          id: str(w.id, "WK-1"),
          room: str(w.room, CURRENT_ROOM),
          time: str(w.time, "").slice(0, 80),
          createdAt: str(w.createdAt, new Date().toISOString()),
        }))
    : [];

  const checkouts: CheckoutRecord[] = Array.isArray(raw.checkouts)
    ? raw.checkouts
        .slice(0, 30)
        .filter(isObj)
        .map((c) => ({
          room: str(c.room, ""),
          guestName: str(c.guestName, ""),
          at: str(c.at, new Date().toISOString()),
          total: num(c.total),
        }))
    : [];

  return { version: STATE_VERSION, folios, checkedOut, orders, tickets, wakeups, checkouts };
}
