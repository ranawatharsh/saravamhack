import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Icon, type IconName } from "@/components/Icons";
import { getAuth } from "@/lib/auth";
import { buildDeskSnapshot, listMenu } from "@/lib/repo";
import { formatINR } from "@/lib/state";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hotel admin — Atithi" };

const LINKS: Array<{ href: string; title: string; body: string; icon: IconName }> = [
  { href: "/admin/rooms", title: "Rooms & QR codes", body: "Add rooms, check guests in/out and print each room's QR code.", icon: "bed" },
  { href: "/admin/menu", title: "Menu", body: "Prices, prep times and availability for room-service ordering.", icon: "utensils" },
  { href: "/admin/info", title: "Hotel info & facts", body: "WiFi, breakfast, pool timings and the policies Atithi answers from.", icon: "wifi" },
  { href: "/admin/staff", title: "Staff accounts", body: "Give your team their own front-desk logins.", icon: "users" },
  { href: "/admin/integrations", title: "Integrations", body: "PMS check-in API, webhooks and your API key.", icon: "globe" },
];

export default async function AdminOverviewPage() {
  const auth = await getAuth();
  if (!auth || auth.user.role !== "owner") redirect("/login");

  const snapshot = await buildDeskSnapshot(auth);
  const menu = await listMenu(auth.user.propertyId);
  const state = snapshot.state;

  const totalRooms = snapshot.rooms.length;
  const occupied = snapshot.rooms.filter((r) => r.status === "occupied").length;
  const openRequests = state.tickets.filter((t) => t.status !== "resolved").length;
  const activeOrders = state.orders.filter((o) => o.status !== "delivered").length;
  const revenue = state.orders.reduce((sum, o) => sum + o.total, 0);

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Overview · {auth.property.name}
          </div>
          <h1 className="page-title">
            Good day, <em>{auth.user.name.split(" ")[0]}.</em>
          </h1>
          <p className="page-sub">
            This is your hotel&apos;s control room: rooms, menu, facts, team and integrations. Guests only ever see Atithi — your front desk
            sees every request here and on the live queue.
          </p>
        </div>
        <div className="guest-head-note" style={{ paddingBottom: 0 }}>
          {snapshot.guestHref && (
            <a className="btn-primary btn-sm" href={snapshot.guestHref} target="_blank" rel="noreferrer">
              <Icon name="door" size={14} /> Open guest view
            </a>
          )}
          <Link href="/desk" className="btn-ghost btn-sm">
            <Icon name="bell" size={14} /> Front desk
          </Link>
        </div>
      </div>

      {!auth.property.onboarded && (
        <div className="checkout-banner" style={{ marginBottom: 18 }}>
          <span className="checkout-badge" aria-hidden="true">
            <Icon name="sparkles" size={14} />
          </span>
          <div className="checkout-copy">
            <b>Finish your setup to go live.</b>
            <span>Rooms, menu and hotel facts take a couple of minutes — your starter menu is already loaded.</span>
          </div>
          <Link href="/onboarding" className="checkout-reset" style={{ textDecoration: "none" }}>
            Continue setup <Icon name="arrow-right" size={14} />
          </Link>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-ic tile blue">
            <Icon name="bed" size={18} />
          </span>
          <div>
            <span className="kpi-label">Rooms occupied</span>
            <b className="kpi-value">
              {occupied}
              <span style={{ fontSize: 16, color: "var(--muted)", fontWeight: 500 }}> / {totalRooms}</span>
            </b>
            <span className="kpi-sub">{totalRooms - occupied} room{totalRooms - occupied === 1 ? "" : "s"} not occupied</span>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-ic tile mint">
            <Icon name="bell" size={18} />
          </span>
          <div>
            <span className="kpi-label">Open requests</span>
            <b className="kpi-value">{openRequests}</b>
            <span className="kpi-sub">Live from the front desk queue</span>
          </div>
        </div>
        <div className="kpi-card">
          <span className="kpi-ic tile gold">
            <Icon name="utensils" size={18} />
          </span>
          <div>
            <span className="kpi-label">Kitchen orders</span>
            <b className="kpi-value">{activeOrders}</b>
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
              {state.orders.length} order{state.orders.length === 1 ? "" : "s"} · {menu.filter((m) => m.available).length} menu items live
            </span>
          </div>
        </div>
      </div>

      <div className="admin-quick-grid">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="admin-quick card">
            <span className="feature-ic">
              <Icon name={l.icon} size={18} />
            </span>
            <b>{l.title}</b>
            <p>{l.body}</p>
            <span className="admin-quick-go">
              Open <Icon name="arrow-right" size={14} />
            </span>
          </Link>
        ))}
      </div>

      <section className="card pad-card" style={{ marginTop: 18 }}>
        <div className="card-head-row">
          <div>
            <div className="card-eyebrow">Your guest link</div>
            <h2 className="card-title" style={{ marginBottom: 4 }}>
              Share one room in seconds
            </h2>
            <p className="field-help" style={{ margin: 0 }}>
              Every room has its own private link and printable QR code — open the guest view on your own phone to hear Atithi in action.
            </p>
          </div>
          {snapshot.guestHref && (
            <a className="btn-primary btn-sm" href={snapshot.guestHref} target="_blank" rel="noreferrer">
              <Icon name="door" size={14} /> Preview as guest
            </a>
          )}
        </div>
        {snapshot.guestHref ? (
          <code className="api-key" style={{ marginTop: 6 }}>
            {snapshot.guestHref}
          </code>
        ) : (
          <p className="empty-note" style={{ marginTop: 6 }}>
            No guest is checked in yet. <Link href="/admin/rooms">Check in a guest</Link> or use the PMS check-in API to generate a live guest
            link.
          </p>
        )}
      </section>
    </div>
  );
}
