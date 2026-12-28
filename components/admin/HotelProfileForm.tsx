"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "../Icons";
import type { Property } from "@/lib/types";

type ProfileFields = Pick<
  Property,
  "name" | "location" | "phone" | "email" | "wifiNetwork" | "wifiPassword" | "checkinTime" | "checkoutTime" | "facts"
>;

interface Props {
  property: ProfileFields;
  onSaved?: (property: Property) => void;
  submitLabel?: string;
}

/** Shared editor for a hotel's profile + facts. Used in onboarding and /admin/info. */
export default function HotelProfileForm({ property, onSaved, submitLabel = "Save hotel info" }: Props) {
  const [form, setForm] = useState<ProfileFields>({ ...property });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  function set<K extends keyof ProfileFields>(key: K, value: ProfileFields[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/property", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; property?: Property };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't save. Please try again.");
      setMsg({ kind: "ok", text: "Saved — Atithi will use this from the very next request." });
      if (json.property && onSaved) onSaved(json.property);
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "Couldn't save. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="admin-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span>Hotel name</span>
          <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Aranya Beach Resort" required />
        </label>
        <label className="field">
          <span>Location</span>
          <input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="City / area (e.g. Candolim, Goa)" />
        </label>
        <label className="field">
          <span>Front desk phone</span>
          <input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91 ..." />
        </label>
        <label className="field">
          <span>Contact email (bills & receipts)</span>
          <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="stay@yourhotel.com" />
        </label>
        <label className="field">
          <span>WiFi network name</span>
          <input value={form.wifiNetwork} onChange={(e) => set("wifiNetwork", e.target.value)} placeholder="Hotel_Guest" />
        </label>
        <label className="field">
          <span>WiFi password</span>
          <input value={form.wifiPassword} onChange={(e) => set("wifiPassword", e.target.value)} placeholder="lowercase, no spaces" />
        </label>
        <label className="field">
          <span>Check-in time</span>
          <input value={form.checkinTime} onChange={(e) => set("checkinTime", e.target.value)} placeholder="2:00 PM" />
        </label>
        <label className="field">
          <span>Checkout time</span>
          <input value={form.checkoutTime} onChange={(e) => set("checkoutTime", e.target.value)} placeholder="11:00 AM" />
        </label>
      </div>

      <label className="field field-full">
        <span>Hotel facts — Atithi answers guests only from what you write here</span>
        <textarea
          rows={12}
          value={form.facts}
          onChange={(e) => set("facts", e.target.value)}
          placeholder={"Breakfast: 7–10:30 AM at the poolside restaurant, complimentary.\nPool: 7 AM to 8 PM.\nLate checkout until 2 PM is free, subject to availability."}
        />
        <small>
          One fact per line. WiFi, check-in, checkout and the front-desk phone above are added automatically. If a guest asks something that
          isn&apos;t covered here, Atithi escalates to your team instead of guessing.
        </small>
      </label>

      {msg && (
        <div className={msg.kind === "ok" ? "form-msg ok" : "form-msg err"} role={msg.kind === "err" ? "alert" : "status"}>
          <Icon name={msg.kind === "ok" ? "check" : "alert"} size={15} /> {msg.text}
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
