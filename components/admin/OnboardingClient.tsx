"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";
import HotelProfileForm from "./HotelProfileForm";
import type { Property, RoomRecord, StaffMember } from "@/lib/types";

interface Props {
  property: Property;
  rooms: RoomRecord[];
  staff: StaffMember[];
  menuCount: number;
  origin: string;
  currentUserId: string;
}

export default function OnboardingClient({ property, rooms, staff, menuCount, origin, currentUserId }: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [room, setRoom] = useState({ number: "", roomType: "Deluxe Garden View", guestName: "" });
  const [member, setMember] = useState({ name: "", email: "", password: "" });

  const firstRoom = rooms[0];
  const guestHref = firstRoom ? `${origin}/r/${property.slug}/${firstRoom.number}?k=${firstRoom.accessKey}` : null;
  const staffCount = staff.filter((s) => s.role === "staff").length;

  async function post(url: string, method: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      return { ok: res.ok && Boolean(json.ok), error: json.error };
    } catch {
      return { ok: false, error: "Couldn't reach the server. Check your connection." };
    }
  }

  async function addRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!room.number.trim()) return;
    setBusy("room");
    const res = await post("/api/admin/rooms", "POST", room);
    setBusy(null);
    if (!res.ok) return setError(res.error || "Couldn't add the room.");
    setNotice(`Room ${room.number.trim()} is ready${room.guestName.trim() ? ` for ${room.guestName.trim()}` : ""}.`);
    setRoom({ number: "", roomType: "Deluxe Garden View", guestName: "" });
    router.refresh();
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy("staff");
    const res = await post("/api/admin/staff", "POST", member);
    setBusy(null);
    if (!res.ok) return setError(res.error || "Couldn't add the staff account.");
    setNotice(`${member.name.trim()} can now sign in at /login.`);
    setMember({ name: "", email: "", password: "" });
    router.refresh();
  }

  async function finish() {
    setError(null);
    setBusy("finish");
    const res = await post("/api/admin/property", "PATCH", { onboarded: true });
    if (!res.ok) {
      setBusy(null);
      return setError(res.error || "Couldn't finish setup.");
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Setup · {property.name}
          </div>
          <h1 className="page-title">
            Let&apos;s get your hotel <em>live.</em>
          </h1>
          <p className="page-sub">
            Four quick checks — profile &amp; facts, rooms, menu and your team. A starter menu and policy template are already loaded, so you
            can edit instead of starting from zero.
          </p>
        </div>
      </div>

      <ol className="setup-steps">
        <li className="done">
          <span>1</span> Account created
        </li>
        <li className={property.name && property.checkoutTime ? "done" : ""}>
          <span>2</span> Hotel profile &amp; facts
        </li>
        <li className={rooms.length > 0 ? "done" : ""}>
          <span>3</span> Rooms ({rooms.length})
        </li>
        <li className={menuCount > 0 ? "done" : ""}>
          <span>4</span> Menu ({menuCount} items)
        </li>
        <li className={staffCount > 0 ? "done" : ""}>
          <span>5</span> Staff {staffCount > 0 ? `(${staffCount})` : "(optional)"}
        </li>
      </ol>

      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: 16 }}>
          <Icon name="alert" size={16} />
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="form-msg ok" role="status" style={{ marginBottom: 16 }}>
          <Icon name="check" size={15} /> {notice}
        </div>
      )}

      <div className="onboard-grid">
        <section className="card pad-card">
          <div className="card-eyebrow">Step 2 · Hotel profile &amp; facts</div>
          <h2 className="card-title">What guests can ask Atithi about</h2>
          <HotelProfileForm property={property} onSaved={() => router.refresh()} submitLabel="Save hotel profile" />
        </section>

        <div className="onboard-side">
          <section className="card pad-card">
            <div className="card-eyebrow">Step 3 · Rooms</div>
            <h2 className="card-title">Add your first room</h2>
            <form className="admin-form" onSubmit={addRoom}>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span>Room number</span>
                  <input value={room.number} onChange={(e) => setRoom({ ...room, number: e.target.value })} placeholder="e.g. 101" required />
                </label>
                <label className="field">
                  <span>Room type</span>
                  <input value={room.roomType} onChange={(e) => setRoom({ ...room, roomType: e.target.value })} />
                </label>
              </div>
              <label className="field">
                <span>Guest name (optional — leave empty for a vacant room)</span>
                <input value={room.guestName} onChange={(e) => setRoom({ ...room, guestName: e.target.value })} placeholder="e.g. Priya Nair" />
              </label>
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={busy === "room"}>
                  {busy === "room" ? "Adding…" : "Add room"}
                </button>
                {rooms.length > 0 && (
                  <Link href="/admin/rooms" className="btn-ghost btn-sm">
                    Manage rooms &amp; QR codes →
                  </Link>
                )}
              </div>
            </form>
            {rooms.length > 0 && (
              <div className="onboard-room-list">
                {rooms.slice(0, 6).map((r) => (
                  <span key={r.id} className="type-tag">
                    {r.number} · {r.guestName || "Vacant"}
                  </span>
                ))}
                {rooms.length > 6 && <span className="type-tag">+{rooms.length - 6} more</span>}
              </div>
            )}
            {guestHref && (
              <p className="field-help">
                Preview the guest concierge:{" "}
                <a href={guestHref} target="_blank" rel="noreferrer">
                  open Room {firstRoom?.number} →
                </a>
              </p>
            )}
          </section>

          <section className="card pad-card">
            <div className="card-eyebrow">Step 4 · Menu</div>
            <div className="card-head-row">
              <div>
                <h2 className="card-title" style={{ marginBottom: 4 }}>
                  {menuCount} dishes loaded
                </h2>
                <p className="field-help" style={{ margin: 0 }}>
                  A starter menu is ready. Change names, prices, prep times or availability — or add your signature dishes.
                </p>
              </div>
            </div>
            <Link href="/admin/menu" className="btn-ghost btn-sm">
              Open menu editor →
            </Link>
          </section>

          <section className="card pad-card">
            <div className="card-eyebrow">Step 5 · Team (optional)</div>
            <h2 className="card-title">Add a front-desk login</h2>
            <form className="admin-form" onSubmit={addMember}>
              <div className="form-grid">
                <label className="field">
                  <span>Name</span>
                  <input value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} placeholder="e.g. Riya (Front desk)" required />
                </label>
                <label className="field">
                  <span>Work email</span>
                  <input type="email" value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} placeholder="riya@yourhotel.com" required />
                </label>
              </div>
              <label className="field field-full">
                <span>Password (8+ characters)</span>
                <input type="password" minLength={8} value={member.password} onChange={(e) => setMember({ ...member, password: e.target.value })} required />
              </label>
              <div className="form-actions">
                <button type="submit" className="btn-primary btn-sm" disabled={busy === "staff"}>
                  {busy === "staff" ? "Adding…" : "Add staff login"}
                </button>
              </div>
            </form>
            {staff.length > 0 && (
              <div className="onboard-room-list">
                {staff.map((s) => (
                  <span key={s.id} className="type-tag">
                    {s.name} · {s.role}
                    {s.id === currentUserId ? " (you)" : ""}
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="card pad-card onboard-finish">
            <div className="card-eyebrow">Step 6 · Go live</div>
            <h2 className="card-title">Open your dashboard</h2>
            <p className="field-help" style={{ marginTop: 0 }}>
              You can change anything later. Print each room&apos;s QR code from Rooms &amp; QR (you can also rotate a room&apos;s link any time).
            </p>
            <div className="form-actions">
              <button type="button" className="btn-primary" onClick={finish} disabled={busy === "finish"}>
                {busy === "finish" ? "Finishing…" : "Finish setup & open dashboard"}
              </button>
              {guestHref && (
                <a className="btn-ghost btn-sm" href={guestHref} target="_blank" rel="noreferrer">
                  Preview guest concierge
                </a>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
