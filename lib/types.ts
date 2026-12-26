// Shared domain types for Atithi — the AI voice concierge.

/** Voice pipeline phase shown in the UI. */
export type Phase = "idle" | "listening" | "thinking" | "speaking";

export type LanguageCode =
  | "en-IN"
  | "hi-IN"
  | "bn-IN"
  | "gu-IN"
  | "kn-IN"
  | "ml-IN"
  | "mr-IN"
  | "od-IN"
  | "pa-IN"
  | "ta-IN"
  | "te-IN";

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: "beverages" | "snacks" | "mains" | "desserts";
  veg: boolean;
  prepMins: number;
}

export interface RoomInfo {
  number: string;
  type: string;
  guestName: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  email: string;
  breakfastIncluded: boolean;
}

export type FolioCategory = "room" | "fnb" | "spa" | "other";

export interface FolioEntry {
  id: string;
  label: string;
  amount: number;
  category: FolioCategory;
  at: string;
}

export interface OrderItem {
  id: string;
  name: string;
  qty: number;
  price: number;
}

export type OrderStatus = "placed" | "preparing" | "out_for_delivery" | "delivered";

export interface Order {
  id: string;
  room: string;
  guestName: string;
  items: OrderItem[];
  total: number;
  notes?: string;
  /** English translation of guest notes, for kitchen staff who may not read the source language. */
  staffNote?: string;
  status: OrderStatus;
  createdAt: string;
  etaMins: number;
  languageCode?: string;
}

export type TicketType =
  | "housekeeping"
  | "maintenance"
  | "concierge"
  | "late_checkout"
  | "escalation"
  | "wakeup"
  | "checkout";

export type TicketStatus = "open" | "in_progress" | "resolved";

export type TicketPriority = "low" | "normal" | "high" | "urgent";

export interface Ticket {
  id: string;
  type: TicketType;
  room: string;
  guestName: string;
  title: string;
  details: string;
  /** English translation of title + details when the guest did not speak English. */
  staffNote?: string;
  status: TicketStatus;
  priority: TicketPriority;
  createdAt: string;
  languageCode?: string;
}

export interface Wakeup {
  id: string;
  room: string;
  time: string;
  createdAt: string;
}

export interface CheckoutRecord {
  room: string;
  guestName: string;
  at: string;
  total: number;
}

export interface AppState {
  version: number;
  folios: Record<string, FolioEntry[]>;
  checkedOut: string[];
  orders: Order[];
  tickets: Ticket[];
  wakeups: Wakeup[];
  checkouts: CheckoutRecord[];
}

export type ActionKind =
  | "order"
  | "bill"
  | "checkout"
  | "ticket"
  | "wakeup"
  | "late_checkout"
  | "escalation";

export interface UiAction {
  kind: ActionKind;
  label: string;
  detail?: string;
  id?: string;
  amount?: number;
  status?: string;
}

export interface TurnMeta {
  sttMs?: number;
  llmMs?: number;
  ttsMs?: number;
  totalMs?: number;
  tools?: string[];
  model?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
  langCode?: string;
  /** Data URL of the spoken reply. Not persisted to localStorage. */
  audio?: string;
  actions?: UiAction[];
  meta?: TurnMeta;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface TurnResponse {
  ok: boolean;
  transcript: string;
  languageCode: string;
  reply: string;
  audio: string | null;
  ttsError?: string;
  state: AppState;
  actions: UiAction[];
  meta: TurnMeta;
  error?: string;
  stage?: string;
}
