// Client-safe formatting helpers and labels.

import type { OrderStatus, TicketStatus, TicketType } from "./types";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: "Placed",
  preparing: "Preparing",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

export const ORDER_SHORT_LABEL: Record<OrderStatus, string> = {
  placed: "Placed",
  preparing: "Preparing",
  out_for_delivery: "On the way",
  delivered: "Delivered",
};

export const ORDER_FLOW: OrderStatus[] = ["placed", "preparing", "out_for_delivery", "delivered"];

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
};

export const TICKET_STATUS_FLOW: TicketStatus[] = ["open", "in_progress", "resolved"];

export const TICKET_TYPE_LABEL: Record<TicketType, string> = {
  housekeeping: "Housekeeping",
  maintenance: "Maintenance",
  concierge: "Concierge",
  late_checkout: "Late checkout",
  escalation: "Front desk",
  wakeup: "Wake-up call",
  checkout: "Checkout",
};

export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "";
  const diff = Math.max(0, now - t);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? "s" : ""} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days > 1 ? "s" : ""} ago`;
}

export function clockTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(ts));
  } catch {
    return "";
  }
}

export function formatStayDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

export function greetingForNow(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function initials(name: string): string {
  return name
    .replace(/&/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function shortModelName(model?: string): string {
  if (!model) return "Sarvam AI";
  if (model.includes("105b")) return "Sarvam-105B";
  return model;
}
