"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon, type IconName } from "./Icons";
import { formatINR } from "@/lib/state";
import { languageLabel } from "@/lib/language";
import {
  ORDER_STATUS_LABEL,
  TICKET_STATUS_LABEL,
  clockTime,
  greetingForNow,
  initials,
  shortModelName,
  timeAgo,
} from "@/lib/format";
import type { ActionKind, AppState, ChatMessage, GuestStay, Phase, TicketType } from "@/lib/types";

export interface GuestPrompt {
  icon: IconName;
  label: string;
  text: string;
}

interface GuestViewProps {
  state: AppState;
  stay: GuestStay;
  prompts: GuestPrompt[];
  messages: ChatMessage[];
  phase: Phase;
  level: number;
  error: string | null;
  onToggleMic: () => void;
  onSendText: (text: string) => void;
  onReplay: (msg: ChatMessage) => void;
  onClearChat: () => void;
  onDismissError: () => void;
  showOnboarding: boolean;
  onDismissOnboarding: () => void;
  /** Optional (demo only): open the front-desk tab. Real guests don't see a staff view. */
  onOpenStaff?: () => void;
  callActive: boolean;
  callSeconds: number;
  onEndCall: () => void;
}

function formatCallTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function actionIcon(kind: ActionKind): IconName {
  switch (kind) {
    case "order":
      return "utensils";
    case "bill":
      return "receipt";
    case "checkout":
      return "door";
    case "wakeup":
      return "sun";
    case "late_checkout":
      return "clock";
    case "escalation":
      return "phone";
    default:
      return "bell";
  }
}

function ticketIcon(type: TicketType): IconName {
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

export default function GuestView({
  state,
  stay,
  prompts,
  messages,
  phase,
  level,
  error,
  onToggleMic,
  onSendText,
  onReplay,
  onClearChat,
  onDismissError,
  showOnboarding,
  onDismissOnboarding,
  onOpenStaff,
  callActive,
  callSeconds,
  onEndCall,
}: GuestViewProps) {
  const [input, setInput] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, phase]);

  const busy = phase === "thinking";
  const checkedOut = state.checkedOut.includes(stay.roomNumber);
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const guestFirst = stay.guestName.trim().split(/\s+/)[0] || "there";

  const stageTitle =
    phase === "listening"
      ? "Listening…"
      : phase === "thinking"
        ? "Thinking…"
        : phase === "speaking"
          ? "Speaking…"
          : callActive
            ? "Still on the call"
            : "Start a call";

  const caption =
    phase === "listening"
      ? "Speak naturally — I'll stop when you pause, answer, then keep listening for your next request."
      : phase === "thinking"
        ? "One moment, I'm checking with the team…"
        : phase === "speaking"
          ? (lastAssistant?.text ?? "Tap the orb to interrupt and say something else, or end the call.")
          : callActive
            ? "Take your time — tap the mic when you're ready to say something, or end the call."
            : "Tap the mic to start a call. Room service, housekeeping, checkout or any question about your stay — in Hindi, English, Hinglish and more.";

  const orbLabel =
    phase === "listening"
      ? "Finish speaking"
      : phase === "thinking"
        ? "Atithi is thinking"
        : phase === "speaking"
          ? "Interrupt Atithi and speak"
          : callActive
            ? "Resume listening"
            : "Start a call with Atithi";

  const roomOrders = state.orders.filter((o) => o.room === stay.roomNumber);
  const roomTickets = state.tickets.filter((t) => t.room === stay.roomNumber);
  const activity = [
    ...roomOrders.map((o) => ({
      id: o.id,
      at: o.createdAt,
      icon: "utensils" as IconName,
      title: o.items.map((i) => `${i.name} ×${i.qty}`).join(", "),
      status: ORDER_STATUS_LABEL[o.status],
      done: o.status === "delivered",
      amount: o.total as number | undefined,
    })),
    ...roomTickets.map((t) => ({
      id: t.id,
      at: t.createdAt,
      icon: ticketIcon(t.type),
      title: t.title,
      status: TICKET_STATUS_LABEL[t.status],
      done: t.status === "resolved",
      amount: undefined as number | undefined,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 4);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    onSendText(text);
  }

  return (
    <div className="guest-view">
      <div className="guest-head">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Guest experience · Room {stay.roomNumber}
          </div>
          <h1 className="page-title">
            Your stay, <em>one voice away.</em>
          </h1>
          <p className="page-sub">
            Meet Atithi — the 24/7 voice concierge for {stay.propertyName}. Speak in your language and it gets done:
            food at your door, towels in minutes, bills settled before you reach the lobby.
          </p>
        </div>
        <div className="guest-head-note">
          <span className="note-chip">
            <Icon name="phone" size={13} /> Replaces the front-desk phone
          </span>
          <span className="note-chip">
            <Icon name="clock" size={13} /> Answers in ~3 seconds
          </span>
        </div>
      </div>

      {showOnboarding && (
        <section className="onboard-strip" aria-label="How to try Atithi">
          <div className="onboard-lead">
            <span className="onboard-badge">First time here?</span>
            <p>Try it in three small steps — no explanation needed.</p>
          </div>
          <ol className="onboard-steps">
            <li>
              <span>1</span>
              <p>
                Tap the <b>mic</b> to start a call and ask for something — or pick a <b>Try saying</b> line.
              </p>
            </li>
            <li>
              <span>2</span>
              <p>Atithi takes the action and replies out loud.</p>
            </li>
            <li>
              <span>3</span>
              <p>
                {onOpenStaff ? (
                  <>
                    <button type="button" className="onboard-link" onClick={onOpenStaff}>
                      Open the Front Desk
                    </button>{" "}
                    tab to watch it land live.
                  </>
                ) : (
                  <>Your request reaches the front desk instantly — no app to open.</>
                )}
              </p>
            </li>
          </ol>
          <button type="button" className="onboard-close" onClick={onDismissOnboarding} aria-label="Dismiss tips">
            ×
          </button>
        </section>
      )}

      <div className="guest-grid">
        <div className="guest-main">
          {/* ---------------------------------------------------------------- */}
          {/* Voice stage                                                      */}
          {/* ---------------------------------------------------------------- */}
          <section className={`stage phase-${phase}`} aria-label="Voice concierge">
            <div className="stage-top">
              <div className="stage-top-left">
                <span className="stage-pill">
                  <i aria-hidden="true" />
                  Room {stay.roomNumber} · {stay.guestName}
                </span>
                {callActive && (
                  <span className="call-pill" role="status" aria-live="polite">
                    <i aria-hidden="true" /> On call · {formatCallTime(callSeconds)}
                  </span>
                )}
              </div>
              <span className="stage-tag">
                <Icon name="globe" size={13} /> 11 Indian languages + English
              </span>
            </div>

            <div className="stage-center">
              <div className={`orb-wrap ${phase}`} style={{ "--level": level } as React.CSSProperties}>
                {phase === "listening" && (
                  <>
                    <span className="pulse-ring r1" aria-hidden="true" />
                    <span className="pulse-ring r2" aria-hidden="true" />
                    <span className="pulse-ring r3" aria-hidden="true" />
                  </>
                )}
                <button type="button" className={`orb ${phase}`} onClick={onToggleMic} aria-label={orbLabel}>
                  {phase === "speaking" ? (
                    <span className="orb-eq" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : phase === "thinking" ? (
                    <Icon name="sparkles" size={38} />
                  ) : (
                    <Icon name="mic" size={40} />
                  )}
                </button>
              </div>

              <h2 className="stage-title">{stageTitle}</h2>
              <p className={`stage-caption ${phase === "speaking" ? "is-reply" : ""}`}>{caption}</p>

              <div
                className={`wave-row ${phase === "listening" || phase === "speaking" ? "active" : ""} ${phase}`}
                aria-hidden="true"
              >
                {Array.from({ length: 32 }).map((_, i) => (
                  <span
                    key={i}
                    className="wave-bar"
                    style={{
                      animationDelay: `${(i % 8) * 0.085}s`,
                      height: `${8 + ((i * 7) % 15)}px`,
                    }}
                  />
                ))}
              </div>

              {callActive && (
                <button type="button" className="end-call-btn" onClick={onEndCall}>
                  <Icon name="phone-off" size={17} />
                  End call
                </button>
              )}
            </div>

            <div className="stage-foot">
              <span>
                <Icon name="mic" size={13} />
                {phase === "listening"
                  ? "Tap the orb when you're done speaking"
                  : phase === "thinking"
                    ? "Atithi is thinking…"
                    : phase === "speaking"
                      ? "Tap the orb to interrupt"
                      : callActive
                        ? "Tap the orb to continue, or end the call"
                        : "Tap the orb once to start a call"}
              </span>
              <span className="stage-stack">
                <b>Saaras v4</b> <i>→</i> <b>Sarvam-105B</b> <i>→</i> <b>Bulbul v4 Flash</b>
              </span>
            </div>
          </section>

          {error && (
            <div className="error-banner" role="alert">
              <Icon name="alert" size={16} />
              <span>{error}</span>
              <button type="button" onClick={onDismissError} aria-label="Dismiss message">
                ×
              </button>
            </div>
          )}

          {checkedOut && (
            <div className="checkout-banner" role="status">
              <span className="checkout-badge" aria-hidden="true">
                <Icon name="check" size={14} />
              </span>
              <div className="checkout-copy">
                <b>Room {stay.roomNumber} has completed express checkout.</b>
                <span>Your bill is settled and the front desk has been notified. You can leave the key cards in the room.</span>
              </div>
            </div>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* Conversation                                                     */}
          {/* ---------------------------------------------------------------- */}
          <section className="card convo-card" aria-label="Conversation">
            <div className="convo-head">
              <div>
                <div className="card-eyebrow">Conversation</div>
                <h2 className="card-title">What was said</h2>
              </div>
              {messages.length > 0 && (
                <button type="button" className="link-btn" onClick={onClearChat}>
                  Clear chat
                </button>
              )}
            </div>

            <div className="convo-list" ref={listRef}>
              {messages.length === 0 && (
                <div className="msg msg-assistant">
                  <div className="msg-avatar" aria-hidden="true">
                    अ
                  </div>
                  <div className="msg-body">
                    <div className="msg-meta">
                      <b>Atithi</b>
                      <span>Room {stay.roomNumber}</span>
                    </div>
                    <div className="msg-bubble" suppressHydrationWarning>
                      {greetingForNow()}, {guestFirst}. I&apos;m Atithi, your concierge at {stay.propertyName}. Tap the mic to
                      start a call and tell me what you need — room service, housekeeping, checkout, or anything about your stay.
                    </div>
                  </div>
                </div>
              )}

              {messages.map((m) =>
                m.role === "assistant" ? (
                  <AssistantMessage key={m.id} msg={m} onReplay={onReplay} />
                ) : (
                  <div className="msg msg-user" key={m.id}>
                    <div className="msg-body">
                      <div className="msg-meta">
                        <span>{clockTime(m.at)}</span>
                        <b>You</b>
                      </div>
                      <div className="msg-bubble">{m.text}</div>
                      {m.langCode && m.langCode !== "en-IN" && (
                        <div className="msg-lang">
                          <Icon name="globe" size={11} /> {languageLabel(m.langCode)} detected
                        </div>
                      )}
                    </div>
                  </div>
                ),
              )}

              {phase === "thinking" && (
                <div className="msg msg-assistant">
                  <div className="msg-avatar" aria-hidden="true">
                    अ
                  </div>
                  <div className="msg-body">
                    <div className="msg-meta">
                      <b>Atithi</b>
                      <span>thinking…</span>
                    </div>
                    <div className="msg-bubble typing" aria-label="Atithi is thinking">
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <form className="ask-bar" onSubmit={handleSubmit}>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  checkedOut
                    ? "You're all checked out — ask a question or leave anytime"
                    : "Or type your request — e.g. “Send a masala chai to my room”"
                }
                aria-label="Type a request"
                autoComplete="off"
                disabled={busy}
              />
              <button type="submit" className="send-btn" disabled={!input.trim() || busy} aria-label="Send request">
                <Icon name="send" size={17} />
              </button>
            </form>
          </section>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Side column                                                        */}
        {/* ------------------------------------------------------------------ */}
        <aside className="side-col">
          <section className="card stay-card">
            <div className="stay-hero">
              <svg className="stay-art" viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <linearGradient id="stay-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#124F40" />
                    <stop offset="1" stopColor="#072A23" />
                  </linearGradient>
                  <linearGradient id="stay-sea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#1F836B" />
                    <stop offset="1" stopColor="#0B3A30" />
                  </linearGradient>
                </defs>
                <rect width="400" height="170" fill="url(#stay-sky)" />
                <circle cx="316" cy="56" r="52" fill="#E7B75F" opacity="0.12" />
                <circle cx="316" cy="56" r="36" fill="#E7B75F" opacity="0.95" />
                <circle cx="316" cy="56" r="48" fill="none" stroke="#E7B75F" strokeOpacity="0.35" />
                <g stroke="#04201A" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.9" transform="translate(34 10)">
                  <path d="M44 132 C 46 112, 44 98, 40 84" />
                  <path d="M40 84 C 28 78, 20 82, 12 92" />
                  <path d="M40 84 C 34 72, 24 68, 14 70" />
                  <path d="M40 84 C 48 72, 58 70, 68 74" />
                  <path d="M40 84 C 52 80, 62 86, 70 96" />
                  <path d="M40 84 C 44 74, 44 68, 42 60" />
                </g>
                <path d="M0 112 C 60 100, 110 122, 170 110 S 270 100, 330 112 S 390 120, 400 112 V170 H0 Z" fill="url(#stay-sea)" opacity="0.95" />
                <path d="M0 132 C 70 122, 130 142, 200 130 S 320 120, 400 132 V170 H0 Z" fill="#0A3329" opacity="0.9" />
                <path d="M0 150 C 80 142, 150 158, 230 148 S 350 142, 400 150 V170 H0 Z" fill="#072A23" />
              </svg>
              <div className="stay-hero-content">
                <div className="stay-hero-top">
                  <span className="hero-tag">{stay.location || "Your stay"}</span>
                  <span className="hero-rating">24/7 · AI</span>
                </div>
                <div>
                  <div className="hero-name">{stay.propertyName}</div>
                  <div className="hero-sub">{stay.location ? `${stay.location} · AI voice concierge` : "AI voice concierge"}</div>
                </div>
              </div>
            </div>

            <div className="stay-body">
              <div className="guest-row">
                <div className="avatar" aria-hidden="true">
                  {initials(stay.guestName)}
                </div>
                <div className="guest-copy">
                  <div className="guest-name">{stay.guestName}</div>
                  <div className="guest-meta">
                    {stay.roomType} · Room {stay.roomNumber}
                  </div>
                </div>
                <span className="room-chip">Room {stay.roomNumber}</span>
              </div>

              <div className="stay-stats">
                <div>
                  <span>Check-in</span>
                  <b>{stay.checkIn}</b>
                </div>
                <div>
                  <span>Check-out</span>
                  <b>{stay.checkOut}</b>
                </div>
                <div>
                  <span>Guests</span>
                  <b>
                    {stay.guests} adult{stay.guests === 1 ? "" : "s"}
                  </b>
                </div>
              </div>

              <div className="stay-note">
                <Icon name="sparkles" size={14} />
                Checkout at {stay.checkoutTime}
                {stay.phone ? ` · Front desk ${stay.phone}` : ""}
              </div>
            </div>
          </section>

          <section className="card pad-card">
            <div className="card-eyebrow">Try saying</div>
            <h2 className="card-title">Tap a line or ask in your own words</h2>
            <div className="prompt-list">
              {prompts.map((p) => (
                <button
                  key={`${p.label}-${p.text}`}
                  type="button"
                  className="prompt-item"
                  onClick={() => onSendText(p.text)}
                  disabled={busy}
                >
                  <span className="prompt-ic">
                    <Icon name={p.icon} size={16} />
                  </span>
                  <span className="prompt-copy">
                    <b>{p.label}</b>
                    <span>{p.text}</span>
                  </span>
                  <Icon name="arrow-right" size={15} className="prompt-arrow" />
                </button>
              ))}
            </div>
          </section>

          <section className="card pad-card">
            <div className="card-head-row">
              <div>
                <div className="card-eyebrow">On this device</div>
                <h2 className="card-title">Your recent requests</h2>
              </div>
              <span className="sync-dot" title="Synced live with the front desk">
                <i aria-hidden="true" /> Synced
              </span>
            </div>
            {activity.length === 0 ? (
              <p className="empty-note">Nothing yet — orders and requests you make by voice will show up here.</p>
            ) : (
              <ul className="activity-list">
                {activity.map((a) => (
                  <li key={`${a.id}-${a.title}`} className="activity-row">
                    <span className={`activity-ic ${a.done ? "done" : "live"}`}>
                      <Icon name={a.icon} size={15} />
                    </span>
                    <span className="activity-copy">
                      <b>{a.title}</b>
                      <span suppressHydrationWarning>
                        {a.status} · {timeAgo(a.at)}
                      </span>
                    </span>
                    {typeof a.amount === "number" && <span className="activity-amount">{formatINR(a.amount)}</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function AssistantMessage({ msg, onReplay }: { msg: ChatMessage; onReplay: (m: ChatMessage) => void }) {
  const meta = msg.meta;
  const breakdown = meta
    ? [meta.sttMs ? `STT ${meta.sttMs}ms` : null, meta.llmMs ? `LLM ${meta.llmMs}ms` : null, meta.ttsMs ? `TTS ${meta.ttsMs}ms` : null]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div className="msg msg-assistant">
      <div className="msg-avatar" aria-hidden="true">
        अ
      </div>
      <div className="msg-body">
        <div className="msg-meta">
          <b>Atithi</b>
          <span>{clockTime(msg.at)}</span>
        </div>
        <div className="msg-bubble">{msg.text}</div>

        {msg.actions && msg.actions.length > 0 && (
          <div className="action-row">
            {msg.actions.map((action, index) => (
              <div key={`${action.kind}-${action.id ?? index}`} className={`action-chip kind-${action.kind}`}>
                <span className="action-ic">
                  <Icon name={actionIcon(action.kind)} size={16} />
                </span>
                <span className="action-copy">
                  <b>{action.label}</b>
                  {action.detail && <span>{action.detail}</span>}
                  {action.notes && (
                    <span className="action-note">
                      <Icon name="alert" size={12} /> Note for the kitchen: {action.notes}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}

        {(msg.audio || meta) && (
          <div className="msg-foot">
            {msg.audio ? (
              <button type="button" className="replay-btn" onClick={() => onReplay(msg)}>
                <Icon name="volume" size={13} /> Replay
              </button>
            ) : (
              <span />
            )}
            {meta && (
              <span
                className="msg-latency"
                title={`${breakdown || "latency"}${meta.model ? ` · model ${meta.model}` : ""}${
                  meta.tools && meta.tools.length > 0 ? ` · tools ${meta.tools.join(", ")}` : ""
                }`}
              >
                {meta.totalMs ? `${(meta.totalMs / 1000).toFixed(1)}s` : ""}{" "}
                {meta.model ? `· ${shortModelName(meta.model)}` : ""}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
