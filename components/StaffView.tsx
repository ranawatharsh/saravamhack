"use client";

import { useEffect, useState } from "react";
import { Icon, type IconName } from "./Icons";
import { formatINR, folioTotal } from "@/lib/state";
import {
  ORDER_FLOW,
  ORDER_SHORT_LABEL,
  ORDER_STATUS_LABEL,
  TICKET_STATUS_FLOW,
  TICKET_STATUS_LABEL,
  TICKET_TYPE_LABEL,
  timeAgo,
} from "@/lib/format";
import type { AppState, DeskRoom, Order, OrderStatus, Ticket, TicketStatus, TicketType } from "@/lib/types";

interface StaffViewProps {
  state: AppState;
  rooms: DeskRoom[];
  onOrderStatus: (id: string, status: OrderStatus) => void;
  onTicketStatus: (id: string, status: TicketStatus) => void;
}

type Filter = "all" | "orders" | "requests";

type QueueEntry =
  | { kind: "order"; id: string; at: string; order: Order }
  | { kind: "ticket"; id: string; at: string; ticket: Ticket };

function typeIcon(type: TicketType): IconName {
  switch (type) {
    case "housekeeping":
      return "sparkles";
    case "maintenance":
      return "wrench";
    case "concierge":
      return "car";
    case "late_checkout":
      return "clock";
    case "escalation":
      return "phone";
    case "wakeup":
      return "sun";
    case "checkout":
      return "door";
    default:
      return "bell";
  }
}

function typeTone(type: TicketType): string {
  switch (type) {
    case "housekeeping":
      return "mint";
    case "maintenance":
      return "terra";
    case "concierge":
      return "blue";
    case "late_checkout":
    case "wakeup":
      return "amber";
    case "escalation":
      return "terra";
    case "checkout":
      return "mint";
    default:
      return "amber";
  }
}

export default function StaffView({ state, rooms, onOrderStatus, onTicketStatus }: StaffViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [, setTick] = useState(0);

  // Refresh "x min ago" labels while the dashboard stays open.
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 20_000);
    return () => window.clearInterval(id);
  }, []);

  const now = Date.now();
  const activeOrders = state.orders.filter((o) => o.status !== "delivered");
  const openTickets = state.tickets.filter((t) => t.status !== "resolved");
  const openCount = activeOrders.length + openTickets.length;
  const revenue = state.orders.reduce((sum, o) => sum + o.total, 0);
  const checkedOutCount = state.checkouts.length;
  const inHouseCount = rooms.filter((r) => r.status === "occupied").length;

  const queue: QueueEntry[] = [
    ...state.orders.map((o) => ({ kind: "order" as const, id: o.id, at: o.createdAt, order: o })),
    ...state.tickets.map((t) => ({ kind: "ticket" as const, id: t.id, at: t.createdAt, ticket: t })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const visible = queue.filter((q) => (filter === "all" ? true : filter === "orders" ? q.kind === "order" : q.kind === "ticket"));

  return (
    <div className="staff-view">
      <div className="staff-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Operations · Front desk
          </div>
          <h1 className="page-title">
            Every request, <em>routed in real time.</em>
          </h1>
          <p className="page-sub">
            When a guest speaks, Atithi transcribes it, takes the action, translates it for your team and files the ticket
            here. Update a status as the team works — it reflects instantly on the guest&apos;s tablet.
          </p>
        </div>
        <div className="guest-head-note">
          <span className="note-chip">
            <Icon name="check" size={13} /> Saaras v4 transcripts
          </span>
          <span className="note-chip">
            <Icon name="globe" size={13} /> Mayura translations
          </span>
          <span className="note-chip">
            <Icon name="sparkles" size={13} /> Sarvam-105B actions
          </span>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-ic tile mint">
            <Icon name="bell" size={18} />
          </span>
          <div>
            <span className="kpi-label">Open requests</span>
            <b className="kpi-value">{openCount}</b>
            <span className="kpi-sub">Live · all rooms</span>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-ic tile gold">
            <Icon name="utensils" size={18} />
          </span>
          <div>
            <span className="kpi-label">In the kitchen</span>
            <b className="kpi-value">{activeOrders.length}</b>
            <span className="kpi-sub">Placed, preparing or on the way</span>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-ic tile amber">
            <Icon name="rupee" size={18} />
          </span>
          <div>
            <span className="kpi-label">Room service orders</span>
            <b className="kpi-value">{formatINR(revenue)}</b>
            <span className="kpi-sub">
              {state.orders.length} order{state.orders.length === 1 ? "" : "s"} today
            </span>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-ic tile blue">
            <Icon name="door" size={18} />
          </span>
          <div>
            <span className="kpi-label">Express checkouts</span>
            <b className="kpi-value">{checkedOutCount}</b>
            <span className="kpi-sub">
              {inHouseCount} room{inHouseCount === 1 ? "" : "s"} still in-house
            </span>
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <section className="card pad-card queue-panel" aria-label="Live queue">
          <div className="queue-head">
            <div>
              <div className="card-eyebrow">Live queue</div>
              <h2 className="card-title">Requests &amp; orders</h2>
            </div>
            <div className="filter-seg" role="group" aria-label="Filter queue">
              {(
                [
                  ["all", `All (${queue.length})`],
                  ["orders", `Orders (${state.orders.length})`],
                  ["requests", `Requests (${state.tickets.length})`],
                ] as Array<[Filter, string]>
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={filter === value ? "on" : ""}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="empty-note">Nothing here yet. New requests will appear the moment a guest speaks.</p>
          ) : (
            <div className="queue-list">
              {visible.map((entry) =>
                entry.kind === "order" ? (
                  <OrderCard key={entry.id} order={entry.order} now={now} onStatus={(s) => onOrderStatus(entry.order.id, s)} />
                ) : (
                  <TicketCard
                    key={entry.id}
                    ticket={entry.ticket}
                    now={now}
                    onStatus={(s) => onTicketStatus(entry.ticket.id, s)}
                  />
                ),
              )}
            </div>
          )}
        </section>

        <aside className="dash-side">
          <section className="card pad-card" aria-label="Guest folios">
            <div className="card-head-row">
              <div>
                <div className="card-eyebrow">Guests &amp; folios</div>
                <h2 className="card-title">Bills, settled live</h2>
              </div>
              <span className="sync-dot" title="Folios update as orders are placed and checkouts complete">
                <i aria-hidden="true" /> Live
              </span>
            </div>
            <div className="folio-stack">
              {rooms.length === 0 && <p className="empty-note">No rooms yet — add rooms from the admin panel to start taking requests.</p>}
              {rooms.map((room) => (
                <FolioCard key={room.number} state={state} room={room} now={now} />
              ))}
            </div>
          </section>

          {state.wakeups.length > 0 && (
            <section className="card pad-card" aria-label="Wake-up calls">
              <div className="card-eyebrow">Wake-up calls</div>
              <h2 className="card-title">Scheduled with the team</h2>
              <ul className="wake-list">
                {state.wakeups.map((w) => (
                  <li key={w.id}>
                    <span className="activity-ic live">
                      <Icon name="sun" size={15} />
                    </span>
                    <span className="activity-copy">
                      <b>
                        Room {w.room} · {w.time}
                      </b>
                      <span>Booked {timeAgo(w.createdAt, now)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function OrderCard({ order, now, onStatus }: { order: Order; now: number; onStatus: (status: OrderStatus) => void }) {
  return (
    <article className={`queue-item ${order.status === "delivered" ? "is-done" : ""}`}>
      <div className="queue-ic tile gold">
        <Icon name="utensils" size={18} />
      </div>
      <div className="queue-body">
        <div className="queue-top">
          <div className="queue-title-row">
            <h3>
              Room service <span className="queue-id">{order.id}</span>
            </h3>
            <span className="queue-total">{formatINR(order.total)}</span>
          </div>
          <span className={`status-pill order-${order.status}`}>{ORDER_STATUS_LABEL[order.status]}</span>
        </div>

        <p className="queue-desc">
          {order.items.map((i) => `${i.name} × ${i.qty}`).join("  ·  ")}
        </p>

        {order.notes && (
          <p className="queue-note">
            <Icon name="alert" size={13} />
            <span>
              <b>Kitchen note:</b> “{order.notes}”
            </span>
          </p>
        )}

        {order.staffNote && (
          <div className="staff-note">
            <span className="staff-note-label">
              <Icon name="globe" size={12} /> Translated by Mayura
            </span>
            <p>{order.staffNote}</p>
          </div>
        )}

        <div className="queue-foot">
          <div className="queue-guest">
            <span>
              <b>Room {order.room}</b> · {order.guestName}
            </span>
            <span>
              {timeAgo(order.createdAt, now)} · ETA {order.etaMins} min
            </span>
          </div>
          <div className="status-seg" role="group" aria-label="Update order status">
            {ORDER_FLOW.map((s) => (
              <button
                key={s}
                type="button"
                className={order.status === s ? "on" : ""}
                aria-pressed={order.status === s}
                onClick={() => onStatus(s)}
              >
                {ORDER_SHORT_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

function TicketCard({ ticket, now, onStatus }: { ticket: Ticket; now: number; onStatus: (status: TicketStatus) => void }) {
  const hot = ticket.priority === "urgent" || ticket.priority === "high";
  return (
    <article className={`queue-item ${ticket.status === "resolved" ? "is-done" : ""}`}>
      <div className={`queue-ic tile ${typeTone(ticket.type)}`}>
        <Icon name={typeIcon(ticket.type)} size={18} />
      </div>
      <div className="queue-body">
        <div className="queue-top">
          <div className="queue-title-row">
            <h3>{ticket.title}</h3>
            <span className="queue-id">{ticket.id}</span>
          </div>
          <div className="pill-row">
            {hot && (
              <span className={`prio-pill prio-${ticket.priority}`}>
                {ticket.priority === "urgent" ? "Urgent" : "High priority"}
              </span>
            )}
            <span className={`status-pill ticket-${ticket.status}`}>{TICKET_STATUS_LABEL[ticket.status]}</span>
          </div>
        </div>

        <div className="queue-tags">
          <span className="type-tag">{TICKET_TYPE_LABEL[ticket.type]}</span>
          <span className="type-tag">Room {ticket.room}</span>
          <span className="type-tag">{ticket.guestName}</span>
        </div>

        <p className="queue-desc">{ticket.details}</p>

        {ticket.staffNote && (
          <div className="staff-note">
            <span className="staff-note-label">
              <Icon name="globe" size={12} /> Translated by Mayura
            </span>
            <p>{ticket.staffNote}</p>
          </div>
        )}

        <div className="queue-foot">
          <div className="queue-guest">
            <span>
              <b>Room {ticket.room}</b> · {ticket.guestName}
            </span>
            <span>{timeAgo(ticket.createdAt, now)}</span>
          </div>
          <div className="status-seg" role="group" aria-label="Update request status">
            {TICKET_STATUS_FLOW.map((s) => (
              <button
                key={s}
                type="button"
                className={ticket.status === s ? "on" : ""}
                aria-pressed={ticket.status === s}
                onClick={() => onStatus(s)}
              >
                {TICKET_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

function FolioCard({ state, room, now }: { state: AppState; room: DeskRoom; now: number }) {
  const roomNumber = room.number;
  const entries = state.folios[roomNumber] ?? [];
  const total = folioTotal(entries);
  const checkedOut = state.checkedOut.includes(roomNumber);
  const checkout = state.checkouts.find((c) => c.room === roomNumber);

  return (
    <article className={`folio-card ${checkedOut ? "is-out" : ""}`}>
      <div className="folio-head">
        <div className="folio-room">{roomNumber}</div>
        <div className="folio-guest">
          <b>{room.guestName}</b>
          <span>
            {room.type} · {room.checkIn} → {room.checkOut}
          </span>
        </div>
        <span className={`status-pill ${checkedOut ? "folio-out" : "folio-in"}`}>
          {checkedOut ? "Checked out" : room.status === "vacant" ? "Vacant" : "In-house"}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="empty-note">No charges on this folio yet.</p>
      ) : (
        <ul className="folio-list">
          {entries.map((e) => (
            <li key={e.id}>
              <span>{e.label}</span>
              <b>{formatINR(e.amount)}</b>
            </li>
          ))}
        </ul>
      )}

      <div className="folio-total">
        <span>Total · taxes included</span>
        <b>{formatINR(total)}</b>
      </div>

      {checkedOut && checkout && (
        <div className="folio-settled">
          <Icon name="check" size={13} /> Settled by express checkout {timeAgo(checkout.at, now)} · bill emailed
        </div>
      )}
    </article>
  );
}
