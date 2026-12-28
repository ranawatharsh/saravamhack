"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Icon } from "../Icons";

interface Props {
  apiKey: string;
  webhookUrl: string;
  origin: string;
  slug: string;
}

export default function IntegrationsClient({ apiKey: initialKey, webhookUrl: initialWebhook, origin, slug }: Props) {
  const [apiKey, setApiKey] = useState(initialKey);
  const [webhook, setWebhook] = useState(initialWebhook);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      window.setTimeout(() => setCopied((c) => (c === label ? null : c)), 1600);
    } catch {
      setMsg({ kind: "err", text: "Couldn't copy automatically — select the text and copy it." });
    }
  }

  async function rotateKey() {
    if (!window.confirm("Rotate the API key? Any PMS or script still using the old key will stop working immediately.")) return;
    setBusy("rotate");
    setMsg(null);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "rotate_key" }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; apiKey?: string };
      if (!res.ok || !json.ok || !json.apiKey) throw new Error(json.error || "Couldn't rotate the key.");
      setApiKey(json.apiKey);
      setMsg({ kind: "ok", text: "New API key generated. Update your PMS configuration with it." });
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "Couldn't rotate the key." });
    } finally {
      setBusy(null);
    }
  }

  async function saveWebhook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("webhook");
    setMsg(null);
    try {
      const res = await fetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_webhook", webhookUrl: webhook }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error || "Couldn't save the webhook.");
      setMsg({ kind: "ok", text: webhook.trim() ? "Webhook saved. New orders, requests and checkouts will be POSTed there." : "Webhook removed." });
    } catch (err) {
      setMsg({ kind: "err", text: err instanceof Error ? err.message : "Couldn't save the webhook." });
    } finally {
      setBusy(null);
    }
  }

  const curlRooms = `curl ${origin}/api/v1/rooms \\\n  -H "x-api-key: ${apiKey}"`;
  const curlCheckin = `curl -X POST ${origin}/api/v1/rooms/checkin \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${apiKey}" \\\n  -d '{"room":"204","guestName":"Aarav Sharma","guests":2,"roomType":"Deluxe Garden View"}'`;
  const curlCheckout = `curl -X POST ${origin}/api/v1/rooms/checkout \\\n  -H "Content-Type: application/json" \\\n  -H "x-api-key: ${apiKey}" \\\n  -d '{"room":"204"}'`;
  const curlState = `curl ${origin}/api/v1/state \\\n  -H "x-api-key: ${apiKey}"`;
  const webhookSample = `POST ${webhook || "https://your-pms.example/webhooks/atithi"}
Content-Type: application/json

{
  "event": "order.created",
  "property": { "slug": "${slug}", "name": "Your hotel" },
  "data": { "order": { "id": "ORD-4821", "room": "204", "total": 780, "status": "placed", "items": [ ... ] } },
  "at": "2026-12-28T08:15:00.000Z"
}`;

  return (
    <div className="admin-page">
      <div className="admin-page-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            PMS &amp; developer integrations
          </div>
          <h1 className="page-title">
            Plug Atithi into <em>your stack.</em>
          </h1>
          <p className="page-sub">
            Your PMS or booking system can check guests in and out with one API call — the room link and folio appear instantly. And Atithi
            can POST every new order, request and checkout to your webhook so it lands in your existing tools.
          </p>
        </div>
      </div>

      {msg && (
        <div className={msg.kind === "ok" ? "form-msg ok" : "form-msg err"} role={msg.kind === "err" ? "alert" : "status"} style={{ marginBottom: 16 }}>
          <Icon name={msg.kind === "ok" ? "check" : "alert"} size={15} /> {msg.text}
        </div>
      )}

      <div className="admin-grid-2" style={{ marginBottom: 18 }}>
        <section className="card pad-card">
          <div className="card-eyebrow">Authentication</div>
          <h2 className="card-title">API key</h2>
          <p className="field-help" style={{ marginTop: 0 }}>
            Send this key in the <code>x-api-key</code> header on every call to <code>{origin}/api/v1/*</code>. Keep it server-side — never
            put it in a guest-facing page.
          </p>
          <div className="api-key-row">
            <code className="api-key">{apiKey}</code>
            <button type="button" className="mini-btn" onClick={() => copy("key", apiKey)}>
              {copied === "key" ? "Copied ✓" : "Copy"}
            </button>
            <button type="button" className="mini-btn danger" onClick={rotateKey} disabled={busy === "rotate"}>
              {busy === "rotate" ? "Rotating…" : "Rotate key"}
            </button>
          </div>
          <p className="field-help">
            Base URL: <code>{origin}</code>
          </p>
        </section>

        <section className="card pad-card">
          <div className="card-eyebrow">Outbound webhooks</div>
          <h2 className="card-title">Send events to your system</h2>
          <form className="admin-form" onSubmit={saveWebhook}>
            <label className="field field-full">
              <span>Webhook URL (HTTPS)</span>
              <input
                value={webhook}
                onChange={(e) => setWebhook(e.target.value)}
                placeholder="https://your-pms.example/webhooks/atithi"
                type="url"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn-primary" disabled={busy === "webhook"}>
                {busy === "webhook" ? "Saving…" : "Save webhook"}
              </button>
            </div>
          </form>
          <p className="field-help">
            Events: <code>order.created</code> · <code>ticket.created</code> · <code>checkout.completed</code> · <code>room.checked_in</code> ·{" "}
            <code>room.checked_out</code>. Delivery is a JSON POST with a 4-second timeout.
          </p>
        </section>
      </div>

      <section className="card pad-card" style={{ marginBottom: 18 }}>
        <div className="card-eyebrow">Inbound REST API · v1</div>
        <h2 className="card-title">Check-in, checkout and live state</h2>
        <div className="endpoint-grid">
          <div className="endpoint-card">
            <div className="endpoint-head">
              <span className="http-method get">GET</span>
              <code>/api/v1/rooms</code>
              <button type="button" className="mini-btn" onClick={() => copy("rooms", curlRooms)}>
                {copied === "rooms" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="field-help">Every room with its status, guest, stay dates, folio total and the guest link / QR target.</p>
            <pre className="code-block">
              <code>{curlRooms}</code>
            </pre>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-head">
              <span className="http-method post">POST</span>
              <code>/api/v1/rooms/checkin</code>
              <button type="button" className="mini-btn" onClick={() => copy("checkin", curlCheckin)}>
                {copied === "checkin" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="field-help">
              Call this from your PMS when a guest checks in. Creates the room if it&apos;s new, starts a fresh folio, and returns the room&apos;s
              guest link.
            </p>
            <pre className="code-block">
              <code>{curlCheckin}</code>
            </pre>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-head">
              <span className="http-method post">POST</span>
              <code>/api/v1/rooms/checkout</code>
              <button type="button" className="mini-btn" onClick={() => copy("checkout", curlCheckout)}>
                {copied === "checkout" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="field-help">Marks the room checked out, records the settled folio total and stops new orders for that room.</p>
            <pre className="code-block">
              <code>{curlCheckout}</code>
            </pre>
          </div>

          <div className="endpoint-card">
            <div className="endpoint-head">
              <span className="http-method get">GET</span>
              <code>/api/v1/state</code>
              <button type="button" className="mini-btn" onClick={() => copy("state", curlState)}>
                {copied === "state" ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="field-help">Full snapshot: rooms, folios, orders, requests/tickets, wake-ups and checkouts for your property.</p>
            <pre className="code-block">
              <code>{curlState}</code>
            </pre>
          </div>
        </div>
      </section>

      <section className="card pad-card">
        <div className="card-eyebrow">Webhook payload</div>
        <h2 className="card-title">What your endpoint receives</h2>
        <pre className="code-block">
          <code>{webhookSample}</code>
        </pre>
        <p className="field-help" style={{ marginBottom: 0 }}>
          Each room also has a printable QR code that opens the guest concierge — manage and print them from{" "}
          <Link href="/admin/rooms">Rooms &amp; QR</Link>.
        </p>
      </section>
    </div>
  );
}
