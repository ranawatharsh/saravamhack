"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "../Icons";

export default function LoginForm({ demoGuestHref }: { demoGuestHref: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "login" | "demo">(null);
  const [error, setError] = useState<string | null>(null);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("login");
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Login failed.");
      router.push(json.redirect || "/desk");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
      setBusy(null);
    }
  }

  async function demo() {
    setBusy("demo");
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST" });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; redirect?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Demo is unavailable right now.");
      router.push(json.redirect || "/desk");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo is unavailable right now.");
      setBusy(null);
    }
  }

  return (
    <div className="auth-card card">
      <div className="card-eyebrow">Hotel team login</div>
      <h1 className="auth-title">Welcome back</h1>
      <p className="auth-sub">Sign in to your front desk, rooms, menu and integrations.</p>

      {error && (
        <div className="error-banner" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert" size={16} />
          <span>{error}</span>
        </div>
      )}

      <form className="auth-form" onSubmit={login}>
        <label className="field">
          <span>Work email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@yourhotel.com"
            autoComplete="email"
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </label>
        <button type="submit" className="btn-primary btn-block" disabled={busy !== null}>
          {busy === "login" ? "Signing in…" : "Log in"}
        </button>
      </form>

      <div className="auth-or">
        <span>or explore the demo hotel</span>
      </div>

      <button type="button" className="btn-dark btn-block" onClick={demo} disabled={busy !== null}>
        <Icon name="play" size={14} /> {busy === "demo" ? "Opening demo front desk…" : "Enter the demo front desk"}
      </button>

      <p className="auth-hint">
        Demo logins — owner: <b>owner@aranya.demo</b> / <b>atithi-demo</b> · staff: <b>desk@aranya.demo</b> / <b>atithi-desk</b>
      </p>

      <div className="auth-links">
        <Link href={demoGuestHref}>Try the guest demo instead →</Link>
        <Link href="/signup">New hotel? Create an account</Link>
      </div>
    </div>
  );
}
