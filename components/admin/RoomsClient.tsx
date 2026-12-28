"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";
import { formatStayDate } from "@/lib/format";
import type { RoomRecord } from "@/lib/types";

interface RoomsClientProps {
  slug: string;
  origin: string;
  rooms: RoomRecord[];
}

const ROOM_TYPES = ["Deluxe Garden View", "Premium Pool View", "Standard Room", "Suite", "Villa"];
const STATUS_LABEL: Record<string, string> = { occupied: "Occupied", vacant: "Vacant", checked_out: "Checked out" };

export default function RoomsClient({ slug, origin, rooms }: RoomsClientProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ guestName: "", guests: 2, checkIn: "", checkOut: "", roomType: "" });

  // Add room form
  const [newRoom, setNewRoom] = useState({ number: "", roomType: "Deluxe Garden View", guestName: "", guests: 2 });
  // Bulk add
  const [bulk, setBulk] = useState({ numbers: "", roomType: "Deluxe Garden View" });

  function guestUrl(room: RoomRecord): string {
    return `${origin}/r/${slug}/${room.number}?k=${room.accessKey}`;
  }

  async function callApi(url: string, method: string, body?: unknown): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(url, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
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
    if (!newRoom.number.trim()) return;
    setBusy("add");
    const res = await callApi("/api/admin/rooms", "POST", newRoom);
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't add the room.");
      return;
    }
    setNotice(`Room ${newRoom.number.trim()} added.`);
    setNewRoom({ number: "", roomType: "Deluxe Garden View", guestName: "", guests: 2 });
    router.refresh();
  }

  async function addBulk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!bulk.numbers.trim()) return;
    setBusy("bulk");
    const res = await callApi("/api/admin/rooms/bulk", "POST", bulk);
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't add rooms.");
      return;
    }
    setNotice("Rooms added (duplicates are skipped).");
    setBulk({ numbers: "", roomType: "Deluxe Garden View" });
    router.refresh();
  }

  function startEdit(room: RoomRecord) {
    setEditingId(room.id);
    setEdit({
      guestName: room.guestName || "",
      guests: room.guests || 1,
      checkIn: room.checkIn || new Date().toISOString().slice(0, 10),
      checkOut: room.checkOut || "",
      roomType: room.roomType,
    });
  }

  async function saveGuest(event: FormEvent<HTMLFormElement>, room: RoomRecord) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (!edit.guestName.trim()) {
      setError("Enter the guest's name.");
      return;
    }
    setBusy(room.id);
    const res = await callApi(`/api/admin/rooms/${room.id}`, "PATCH", {
      action: "checkin",
      guestName: edit.guestName,
      guests: edit.guests,
      checkIn: edit.checkIn,
      checkOut: edit.checkOut,
      roomType: edit.roomType,
    });
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't check in the guest.");
      return;
    }
    setNotice(`Room ${room.number} is now checked in${edit.guestName.trim() ? ` for ${edit.guestName.trim()}` : ""}.`);
    setEditingId(null);
    router.refresh();
  }

  async function checkout(room: RoomRecord) {
    if (!window.confirm(`Check out Room ${room.number} (${room.guestName || "guest"})? This settles their open folio.`)) return;
    setError(null);
    setNotice(null);
    setBusy(room.id);
    const res = await callApi(`/api/admin/rooms/${room.id}`, "PATCH", { action: "checkout" });
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't check out the room.");
      return;
    }
    setNotice(`Room ${room.number} checked out.`);
    router.refresh();
  }

  async function rotateKey(room: RoomRecord) {
    if (!window.confirm(`Generate a new guest link for Room ${room.number}? The old QR code / link will stop working.`)) return;
    setError(null);
    setBusy(room.id);
    const res = await callApi(`/api/admin/rooms/${room.id}`, "PATCH", { action: "rotate_key" });
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't rotate the key.");
      return;
    }
    setNotice(`New guest link generated for Room ${room.number}. Print the new QR code.`);
    router.refresh();
  }

  async function removeRoom(room: RoomRecord) {
    if (!window.confirm(`Delete Room ${room.number}? Its guest link and QR code will stop working.`)) return;
    setError(null);
    setBusy(room.id);
    const res = await callApi(`/api/admin/rooms/${room.id}`, "DELETE");
    setBusy(null);
    if (!res.ok) {
      setError(res.error || "Couldn't delete the room.");
      return;
    }
    setNotice(`Room ${room.number} deleted.`);
    router.refresh();
  }

  async function copyLink(room: RoomRecord) {
    try {
      await navigator.clipboard.writeText(guestUrl(room));
      setCopiedId(room.id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setError("Couldn't copy automatically — long-press the link to copy it.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Rooms &amp; QR codes
          </div>
          <h1 className="page-title">
            Every room, <em>its own front door.</em>
          </h1>
          <p className="page-sub">
            Each room gets a private guest link and a printable QR code. Guests scan it to open Atithi for their room — no app, no login.
            Check guests in and out here, or let your PMS call the check-in API.
          </p>
        </div>
      </div>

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

      <div className="admin-grid-2">
        <section className="card pad-card">
          <div className="card-eyebrow">Add a room</div>
          <h2 className="card-title">New room</h2>
          <form className="admin-form" onSubmit={addRoom}>
            <div className="form-grid form-grid-2">
              <label className="field">
                <span>Room number</span>
                <input value={newRoom.number} onChange={(e) => setNewRoom({ ...newRoom, number: e.target.value })} placeholder="e.g. 204" required />
              </label>
              <label className="field">
                <span>Room type</span>
                <input list="room-types" value={newRoom.roomType} onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value })} />
                <datalist id="room-types">
                  {ROOM_TYPES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                <span>Guest name (optional)</span>
                <input value={newRoom.guestName} onChange={(e) => setNewRoom({ ...newRoom, guestName: e.target.value })} placeholder="Leave empty for vacant" />
              </label>
              <label className="field">
                <span>Guests</span>
                <input type="number" min={1} max={20} value={newRoom.guests} onChange={(e) => setNewRoom({ ...newRoom, guests: Number(e.target.value) || 1 })} />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={busy === "add"}>
                {busy === "add" ? "Adding…" : "Add room"}
              </button>
            </div>
          </form>
        </section>

        <section className="card pad-card">
          <div className="card-eyebrow">Bulk setup</div>
          <h2 className="card-title">Add several rooms at once</h2>
          <form className="admin-form" onSubmit={addBulk}>
            <label className="field">
              <span>Room numbers (separate with commas, spaces or new lines)</span>
              <textarea rows={3} value={bulk.numbers} onChange={(e) => setBulk({ ...bulk, numbers: e.target.value })} placeholder="101, 102, 103, 104" />
            </label>
            <label className="field">
              <span>Room type for all of them</span>
              <input value={bulk.roomType} onChange={(e) => setBulk({ ...bulk, roomType: e.target.value })} />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={busy === "bulk"}>
                {busy === "bulk" ? "Adding…" : "Add rooms"}
              </button>
            </div>
          </form>
        </section>
      </div>

      <div className="rooms-grid">
        {rooms.length === 0 && (
          <div className="card pad-card">
            <p className="empty-note" style={{ margin: 0 }}>
              No rooms yet. Add your first room above and its QR code will appear here instantly.
            </p>
          </div>
        )}
        {rooms.map((room) => {
          const url = guestUrl(room);
          const editing = editingId === room.id;
          const isBusy = busy === room.id;
          return (
            <article className="room-card card" key={room.id}>
              <div className="room-card-top">
                <div className="folio-room">{room.number}</div>
                <div className="room-info">
                  <b>
                    {room.roomType}
                    {room.guestName ? ` · ${room.guestName}` : ""}
                  </b>
                  <span>
                    {room.guestName ? `${room.guests} guest${room.guests === 1 ? "" : "s"}` : "No guest checked in"}
                    {(room.checkIn || room.checkOut) && ` · ${formatStayDate(room.checkIn)} → ${formatStayDate(room.checkOut)}`}
                  </span>
                </div>
                <span className={`status-pill ${room.status === "occupied" ? "folio-in" : room.status === "checked_out" ? "folio-out" : "ticket-open"}`}>
                  {STATUS_LABEL[room.status] ?? room.status}
                </span>
              </div>

              <div className="room-qr-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="room-qr" src={`/api/qr?text=${encodeURIComponent(url)}`} alt={`QR code for Room ${room.number}`} width={104} height={104} loading="lazy" />
                <div className="room-link-box">
                  <code className="room-url">{url.replace(/^https?:\/\//, "")}</code>
                  <div className="row-actions">
                    <button type="button" className="mini-btn" onClick={() => copyLink(room)}>
                      {copiedId === room.id ? "Copied ✓" : "Copy link"}
                    </button>
                    <a className="mini-btn" href={url} target="_blank" rel="noreferrer">
                      Open guest view
                    </a>
                    <button type="button" className="mini-btn" onClick={() => rotateKey(room)} disabled={isBusy}>
                      New key
                    </button>
                  </div>
                </div>
              </div>

              <div className="room-actions">
                {room.status === "occupied" ? (
                  <button type="button" className="mini-btn" onClick={() => startEdit(room)} disabled={isBusy}>
                    Edit guest
                  </button>
                ) : (
                  <button type="button" className="mini-btn primary" onClick={() => startEdit(room)} disabled={isBusy}>
                    Check in guest
                  </button>
                )}
                {room.status === "occupied" && (
                  <button type="button" className="mini-btn danger" onClick={() => checkout(room)} disabled={isBusy}>
                    Check out
                  </button>
                )}
                <button type="button" className="mini-btn danger" onClick={() => removeRoom(room)} disabled={isBusy}>
                  Delete
                </button>
              </div>

              {editing && (
                <form className="room-edit" onSubmit={(e) => saveGuest(e, room)}>
                  <div className="form-grid form-grid-2">
                    <label className="field">
                      <span>Guest name</span>
                      <input value={edit.guestName} onChange={(e) => setEdit({ ...edit, guestName: e.target.value })} placeholder="e.g. Priya Nair" autoFocus />
                    </label>
                    <label className="field">
                      <span>Guests</span>
                      <input type="number" min={1} max={20} value={edit.guests} onChange={(e) => setEdit({ ...edit, guests: Number(e.target.value) || 1 })} />
                    </label>
                    <label className="field">
                      <span>Check-in</span>
                      <input type="date" value={edit.checkIn} onChange={(e) => setEdit({ ...edit, checkIn: e.target.value })} />
                    </label>
                    <label className="field">
                      <span>Check-out</span>
                      <input type="date" value={edit.checkOut} onChange={(e) => setEdit({ ...edit, checkOut: e.target.value })} />
                    </label>
                  </div>
                  <p className="field-help">Checking in a guest starts a fresh folio for this stay. Existing history stays on the front-desk dashboard.</p>
                  <div className="form-actions">
                    <button type="submit" className="btn-primary btn-sm" disabled={isBusy}>
                      {isBusy ? "Saving…" : "Save check-in"}
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => setEditingId(null)}>
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
