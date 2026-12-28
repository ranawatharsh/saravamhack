"use client";

import { useCallback, useEffect, useState } from "react";
import StaffView from "./StaffView";
import { Icon } from "./Icons";
import type { DeskSnapshot, OrderStatus, TicketStatus } from "@/lib/types";

export default function DeskClient({ initial }: { initial: DeskSnapshot }) {
  const [snapshot, setSnapshot] = useState<DeskSnapshot>(initial);
  const [error, setError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/desk/state", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const json = (await res.json().catch(() => null)) as { ok?: boolean; snapshot?: DeskSnapshot } | null;
      if (res.ok && json?.ok && json.snapshot) {
        setSnapshot(json.snapshot);
        setLastSync(Date.now());
      }
    } catch {
      /* offline — try again on the next tick */
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 4000);
    const onWake = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [refresh]);

  async function updateOrder(id: string, status: OrderStatus) {
    setSnapshot((prev) => ({
      ...prev,
      state: { ...prev.state, orders: prev.state.orders.map((o) => (o.id === id ? { ...o, status } : o)) },
    }));
    try {
      const res = await fetch(`/api/desk/orders/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setError("Couldn't save that order update — refreshing the queue.");
        void refresh();
      }
    } catch {
      setError("Couldn't reach the server — check your connection.");
      void refresh();
    }
  }

  async function updateTicket(id: string, status: TicketStatus) {
    setSnapshot((prev) => ({
      ...prev,
      state: { ...prev.state, tickets: prev.state.tickets.map((t) => (t.id === id ? { ...t, status } : t)) },
    }));
    try {
      const res = await fetch(`/api/desk/tickets/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        setError("Couldn't save that request update — refreshing the queue.");
        void refresh();
      }
    } catch {
      setError("Couldn't reach the server — check your connection.");
      void refresh();
    }
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.href = "/";
  }

  // Computed only after mount so server HTML and first client render match.
  const syncLabel = lastSync
    ? new Date(lastSync).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })
    : null;

  return (
    <div className="app">
      <div className="bg-decor" aria-hidden="true" />
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              अ
            </span>
            <span className="brand-copy">
              <strong>Atithi</strong>
              <span>{snapshot.property.name} · Front desk</span>
            </span>
          </div>
          <div className="top-actions">
            <span className="live-pill" title={syncLabel ? `Last synced ${syncLabel}` : "Updates every 4 seconds"}>
              <i aria-hidden="true" /> Live{syncLabel ? ` · ${syncLabel}` : ""}
            </span>
            {snapshot.guestHref && (
              <a className="ghost-btn" href={snapshot.guestHref} target="_blank" rel="noreferrer">
                <Icon name="door" size={14} /> Guest view
              </a>
            )}
            {snapshot.user.role === "owner" && (
              <a className="ghost-btn" href="/admin">
                <Icon name="sparkles" size={14} /> Admin
              </a>
            )}
            <button type="button" className="ghost-btn" onClick={logout}>
              <Icon name="arrow-right" size={14} /> Log out
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        {error && (
          <div className="error-banner" role="alert" style={{ marginBottom: 16 }}>
            <Icon name="alert" size={16} />
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} aria-label="Dismiss message">
              ×
            </button>
          </div>
        )}
        <StaffView state={snapshot.state} rooms={snapshot.rooms} onOrderStatus={updateOrder} onTicketStatus={updateTicket} />
        <p className="desk-fineprint">
          Signed in as {snapshot.user.name} ({snapshot.user.email}) · The queue refreshes every 4 seconds ·{" "}
          <a href="/admin/integrations">Connect your PMS</a>
        </p>
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">
            <span className="footer-mark" aria-hidden="true">
              अ
            </span>
            Atithi · {snapshot.property.name}
          </span>
          <span className="footer-stack">
            Powered by Sarvam AI <i>·</i> Saaras v4 <i>→</i> Sarvam-105B <i>→</i> Bulbul v4 Flash <i>+</i> Mayura
          </span>
        </div>
      </footer>
    </div>
  );
}
