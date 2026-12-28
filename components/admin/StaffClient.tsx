"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";
import type { StaffMember } from "@/lib/types";

export default function StaffClient({ users, currentUserId }: { users: StaffMember[]; currentUserId: string }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function addStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; user?: StaffMember };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't add the staff account.");
      setNotice(`${json.user?.name} can now sign in at /login and open the front desk.`);
      setForm({ name: "", email: "", password: "" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add the staff account.");
    } finally {
      setBusy(false);
    }
  }

  async function removeStaff(user: StaffMember) {
    if (!window.confirm(`Remove ${user.name}'s access? They won't be able to sign in to the front desk anymore.`)) return;
    setError(null);
    setNotice(null);
    setRemoving(user.id);
    try {
      const res = await fetch(`/api/admin/staff/${user.id}`, { method: "DELETE" });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't remove that account.");
      setNotice(`${user.name} was removed.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove that account.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Team access
          </div>
          <h1 className="page-title">
            Who can see <em>the front desk.</em>
          </h1>
          <p className="page-sub">
            Owners manage rooms, menu, facts, staff and integrations. Staff members sign in with their own email and password and land
            straight on the front-desk dashboard — they can&apos;t change hotel settings.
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
          <div className="card-eyebrow">Add a team member</div>
          <h2 className="card-title">New staff login</h2>
          <form className="admin-form" onSubmit={addStaff}>
            <div className="form-grid">
              <label className="field">
                <span>Name</span>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Riya (Front desk)" required />
              </label>
              <label className="field">
                <span>Work email</span>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="riya@yourhotel.com" required />
              </label>
            </div>
            <label className="field field-full">
              <span>Temporary password (8+ characters)</span>
              <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} required />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={busy}>
                {busy ? "Adding…" : "Add staff account"}
              </button>
            </div>
          </form>
        </section>

        <section className="card pad-card">
          <div className="card-eyebrow">Team</div>
          <h2 className="card-title">
            {users.length} account{users.length === 1 ? "" : "s"}
          </h2>
          <ul className="staff-list">
            {users.map((u) => (
              <li key={u.id} className="staff-row">
                <span className="avatar" aria-hidden="true">
                  {u.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase() ?? "")
                    .join("")}
                </span>
                <span className="staff-copy">
                  <b>
                    {u.name}
                    {u.id === currentUserId ? " (you)" : ""}
                  </b>
                  <span>{u.email}</span>
                </span>
                <span className={`status-pill ${u.role === "owner" ? "folio-in" : "ticket-in_progress"}`}>{u.role === "owner" ? "Owner" : "Staff"}</span>
                {u.role !== "owner" && (
                  <button type="button" className="mini-btn danger" onClick={() => removeStaff(u)} disabled={removing === u.id}>
                    {removing === u.id ? "Removing…" : "Remove"}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="field-help" style={{ marginTop: 12 }}>
            Everyone signs in at <code>/login</code>. Staff land on <code>/desk</code>; owners land on <code>/admin</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
