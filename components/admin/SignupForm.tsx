"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";

export default function SignupForm() {
  const router = useRouter();
  const [form, setForm] = useState({ hotelName: "", location: "", ownerName: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't create your account.");
      router.push(json.redirect || "/onboarding");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create your account.");
      setBusy(false);
    }
  }

  return (
    <div className="auth-card card">
      <div className="card-eyebrow">Start your free pilot</div>
      <h1 className="auth-title">Put Atithi to work</h1>
      <p className="auth-sub">Create your hotel account. A sample menu and policy template are pre-loaded so you can go live in minutes.</p>

      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={submit}>
        <label className="field">
          <span>Hotel name</span>
          <input value={form.hotelName} onChange={(e) => set("hotelName", e.target.value)} placeholder="e.g. Sea Breeze Resort" required />
        </label>
        <label className="field">
          <span>City / location</span>
          <input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="e.g. Candolim, Goa" />
        </label>
        <label className="field">
          <span>Your name</span>
          <input value={form.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Owner or manager" autoComplete="name" required />
        </label>
        <label className="field">
          <span>Work email</span>
          <input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="you@yourhotel.com" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password (8+ characters)</span>
          <input
            type="password"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
            placeholder="Choose a password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
        <button type="submit" className="btn-primary btn-block" disabled={busy}>
          {busy ? "Creating your hotel…" : "Create hotel account"}
        </button>
      </form>

      <p className="auth-hint">14-day free pilot · No card required · Your menu, facts and rooms stay yours.</p>
      <div className="auth-links">
        <Link href="/login">Already have an account? Log in</Link>
      </div>
    </div>
  );
}
