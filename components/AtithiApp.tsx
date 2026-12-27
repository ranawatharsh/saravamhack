"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GuestView from "./GuestView";
import StaffView from "./StaffView";
import { Icon } from "./Icons";
import { createInitialState, normalizeState } from "@/lib/state";
import type { AppState, ChatMessage, OrderStatus, Phase, TicketStatus, TurnResponse } from "@/lib/types";

const STATE_KEY = "atithi.state.v2";
const MESSAGES_KEY = "atithi.messages.v2";
const ONBOARD_KEY = "atithi.onboarded.v1";

type View = "guest" | "staff";

interface RecHandle {
  recorder: MediaRecorder;
  stream: MediaStream;
  chunks: Blob[];
  mime: string;
  startedAt: number;
  audioCtx: AudioContext | null;
  raf: number;
  finished: boolean;
  cancel: boolean;
  /** True once the level analyser heard something above the noise floor. */
  speechDetected: boolean;
  /** False when Web Audio wasn't available, so we can't know if anything was said. */
  hasAnalyser: boolean;
}

function uid(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function audioExtension(mime: string): string {
  const type = mime.toLowerCase();
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("wav")) return "wav";
  return "webm";
}

export default function AtithiApp() {
  const [view, setView] = useState<View>("guest");
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<AppState>(() => createInitialState());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Call mode: one tap starts a call that keeps listening after every reply
  // until the guest taps "End call".
  const [callActive, setCallActive] = useState(false);
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const stateRef = useRef(state);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const phaseRef = useRef<Phase>("idle");
  const busyRef = useRef(false);
  const epochRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<RecHandle | null>(null);
  const callActiveRef = useRef(false);
  const autoListenRef = useRef<number | null>(null);
  const viewRef = useRef<View>(view);

  const commitState = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const commitMessages = useCallback((next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const setPhaseSafe = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // First visit: show the 3-step "how to try it" strip until the guest does
  // something (voice, text, chip or opens the front desk).
  const markOnboarded = useCallback(() => {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARD_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  // -------------------------------------------------------------------------
  // Persistence (localStorage) + cross-tab sync
  // -------------------------------------------------------------------------

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  // Call duration timer shown in the voice stage while a call is active.
  useEffect(() => {
    if (!callActive || callStartedAt === null) return;
    const tick = () => setCallSeconds(Math.floor((Date.now() - callStartedAt) / 1000));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [callActive, callStartedAt]);

  useEffect(() => {
    let nextState: AppState | null = null;
    let nextMessages: ChatMessage[] = [];
    try {
      const rawState = window.localStorage.getItem(STATE_KEY);
      if (rawState) nextState = normalizeState(JSON.parse(rawState));
    } catch {
      /* corrupted storage — fall back to seed */
    }
    try {
      const rawMessages = window.localStorage.getItem(MESSAGES_KEY);
      if (rawMessages) {
        const parsed: unknown = JSON.parse(rawMessages);
        if (Array.isArray(parsed)) {
          nextMessages = parsed
            .filter((m): m is ChatMessage => {
              if (typeof m !== "object" || m === null) return false;
              const c = m as Record<string, unknown>;
              return (c.role === "user" || c.role === "assistant") && typeof c.text === "string" && typeof c.at === "number";
            })
            .slice(-40);
        }
      }
    } catch {
      /* ignore */
    }
    let onboarded = true;
    try {
      onboarded = window.localStorage.getItem(ONBOARD_KEY) === "1";
    } catch {
      onboarded = true;
    }
    commitState(nextState ?? createInitialState());
    commitMessages(nextMessages);
    setShowOnboarding(!onboarded && nextMessages.length === 0);
    setHydrated(true);
  }, [commitState, commitMessages]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const slim = messages.map((m) => ({ ...m, audio: undefined }));
      window.localStorage.setItem(MESSAGES_KEY, JSON.stringify(slim.slice(-40)));
    } catch {
      /* ignore */
    }
  }, [messages, hydrated]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STATE_KEY && event.newValue) {
        try {
          commitState(normalizeState(JSON.parse(event.newValue)));
        } catch {
          /* ignore */
        }
      } else if (event.key === MESSAGES_KEY && event.newValue) {
        try {
          const parsed: unknown = JSON.parse(event.newValue);
          if (Array.isArray(parsed)) commitMessages(parsed as ChatMessage[]);
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [commitState, commitMessages]);

  // Release the mic / audio when the app unmounts.
  useEffect(() => {
    return () => {
      clearAutoListen();
      const h = recRef.current;
      if (h) {
        h.cancel = true;
        h.finished = true;
        cancelAnimationFrame(h.raf);
        try {
          if (h.recorder.state !== "inactive") h.recorder.stop();
        } catch {
          /* ignore */
        }
        h.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            /* ignore */
          }
        });
      }
      const a = audioRef.current;
      if (a) {
        audioRef.current = null;
        a.onended = null;
        a.onerror = null;
        try {
          a.pause();
        } catch {
          /* ignore */
        }
      }
    };
  }, []);

  // -------------------------------------------------------------------------
  // Call mode — tap once to start; the call keeps listening after each reply
  // until the guest taps "End call".
  // -------------------------------------------------------------------------

  function clearAutoListen() {
    if (autoListenRef.current !== null) {
      window.clearTimeout(autoListenRef.current);
      autoListenRef.current = null;
    }
  }

  /** Drop the call UI flags without touching mic/audio (used when the mic can't start). */
  function dropCallState() {
    clearAutoListen();
    callActiveRef.current = false;
    setCallActive(false);
    setCallStartedAt(null);
    setCallSeconds(0);
  }

  /** After Atithi finishes speaking, reopen the mic automatically if we're still on the call. */
  function scheduleAutoListen(delay = 420) {
    clearAutoListen();
    autoListenRef.current = window.setTimeout(() => {
      autoListenRef.current = null;
      if (!callActiveRef.current) return;
      if (viewRef.current !== "guest") {
        // The guest switched to the Front Desk tab — keep the call open but quiet.
        setPhaseSafe("idle");
        return;
      }
      if (!busyRef.current && phaseRef.current !== "thinking" && phaseRef.current !== "listening") {
        void startListening();
      }
    }, delay);
  }

  function endCall() {
    epochRef.current += 1; // discard any in-flight turn from this call
    dropCallState();
    if (recRef.current) stopListening(true);
    stopPlayback();
    busyRef.current = false;
    setError(null);
    setLevel(0);
    setPhaseSafe("idle");
  }

  function startCall() {
    if (callActiveRef.current) return;
    clearAutoListen();
    callActiveRef.current = true;
    setCallActive(true);
    setCallStartedAt(Date.now());
    setCallSeconds(0);
    setError(null);
    void startListening();
  }

  // -------------------------------------------------------------------------
  // Playback
  // -------------------------------------------------------------------------

  function stopPlayback() {
    const a = audioRef.current;
    if (!a) return;
    audioRef.current = null;
    a.onended = null;
    a.onerror = null;
    try {
      a.pause();
    } catch {
      /* ignore */
    }
  }

  function playReply(dataUrl: string) {
    stopPlayback();
    try {
      const audio = new Audio(dataUrl);
      audioRef.current = audio;
      setPhaseSafe("speaking");
      const finish = () => {
        if (audioRef.current === audio) {
          audioRef.current = null;
          if (callActiveRef.current && viewRef.current === "guest") {
            // Still on the call: reopen the mic as soon as the reply finishes.
            scheduleAutoListen(420);
          } else {
            setPhaseSafe("idle");
          }
        }
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(() => {
        finish();
        setError("Autoplay was blocked — tap Replay on Atithi's message to hear the reply.");
      });
    } catch {
      if (callActiveRef.current && viewRef.current === "guest") scheduleAutoListen(320);
      else setPhaseSafe("idle");
    }
  }

  // -------------------------------------------------------------------------
  // Recording (mic capture + simple silence detection)
  // -------------------------------------------------------------------------

  function cleanupRec(h: RecHandle) {
    cancelAnimationFrame(h.raf);
    try {
      h.audioCtx?.close();
    } catch {
      /* ignore */
    }
    h.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        /* ignore */
      }
    });
    if (recRef.current === h) recRef.current = null;
  }

  function stopListening(cancel = false) {
    const h = recRef.current;
    if (!h) return;
    if (cancel) h.cancel = true;
    h.finished = true;
    cancelAnimationFrame(h.raf);
    setLevel(0);
    try {
      if (h.recorder.state !== "inactive") {
        h.recorder.stop();
      } else {
        cleanupRec(h);
        if (!cancel) setPhaseSafe("idle");
      }
    } catch {
      cleanupRec(h);
      if (!cancel) setPhaseSafe("idle");
    }
  }

  async function startListening() {
    if (phaseRef.current === "thinking" || busyRef.current) return;
    stopPlayback(); // barge-in: tapping the mic while Atithi talks interrupts the reply
    setError(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      if (callActiveRef.current) dropCallState();
      setError("Voice recording isn't available in this browser. Open the link in Chrome or Safari, or type your request below.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (callActiveRef.current) dropCallState(); // a call can't continue without a microphone
      if (name === "NotAllowedError" || name === "SecurityError") {
        setError(
          "Microphone access is blocked. If you opened this link inside WhatsApp or Instagram, tap ⋯ and choose “Open in browser”, then allow the mic — or simply type your request below.",
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError("No microphone was found on this device. Type your request below instead.");
      } else {
        setError("Couldn't start the microphone. Please try again or type your request below.");
      }
      return;
    }

    const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    let mime = "";
    try {
      mime = preferred.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    } catch {
      mime = "";
    }

    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        stream.getTracks().forEach((t) => t.stop());
        if (callActiveRef.current) dropCallState();
        setError("Couldn't start recording on this browser. Please type your request below.");
        return;
      }
    }

    const h: RecHandle = {
      recorder,
      stream,
      chunks: [],
      mime: recorder.mimeType || mime || "audio/webm",
      startedAt: performance.now(),
      audioCtx: null,
      raf: 0,
      finished: false,
      cancel: false,
      speechDetected: false,
      hasAnalyser: false,
    };
    recRef.current = h;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) h.chunks.push(event.data);
    };

    recorder.onerror = () => {
      cleanupRec(h);
      setLevel(0);
      setPhaseSafe("idle");
      setError("Recording failed. Please try again or type your request below.");
    };

    recorder.onstop = () => {
      const duration = performance.now() - h.startedAt;
      const cancelled = h.cancel;
      cleanupRec(h);
      setLevel(0);
      if (cancelled) return;

      // Nothing was said (the guest paused, or tapped twice quickly): keep the
      // call open and quiet instead of sending an empty clip to the API.
      if (h.hasAnalyser && !h.speechDetected) {
        setPhaseSafe("idle");
        return;
      }
      if (h.chunks.length === 0 || duration < 500) {
        setPhaseSafe("idle");
        if (!callActiveRef.current) setError("That was very quick — tap the mic and speak your request.");
        return;
      }
      const type = (h.mime.split(";")[0] || "audio/webm").trim();
      const blob = new Blob(h.chunks, { type });
      void sendTurn({ audio: blob, filename: `clip.${audioExtension(type)}` });
    };

    setPhaseSafe("listening");
    recorder.start(150);

    // Optional level meter + silence detection via Web Audio.
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const audioCtx = new AudioCtor();
        h.audioCtx = audioCtx;
        // iOS Safari may start the context suspended after an async getUserMedia.
        if (audioCtx.state === "suspended") {
          void audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 1024;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        h.hasAnalyser = true;
        const buf = new Uint8Array(analyser.fftSize);

        let calibrated = 0;
        let calibSum = 0;
        let noiseFloor = 0.012;
        let speechStarted = false;
        let lastVoiceAt = h.startedAt;
        let lastLevelPush = 0;

        const tick = () => {
          if (recRef.current !== h || h.finished) return;
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / buf.length);
          const now = performance.now();

          if (calibrated < 4) {
            calibSum += rms;
            calibrated++;
            noiseFloor = Math.max(0.008, calibSum / calibrated);
          }
          const threshold = Math.max(0.024, noiseFloor * 2.5);
          if (rms > threshold) {
            speechStarted = true;
            h.speechDetected = true;
            lastVoiceAt = now;
          }
          if (now - lastLevelPush > 70) {
            lastLevelPush = now;
            setLevel(Math.min(1, Math.max(0, (rms - noiseFloor) * 11)));
          }

          const elapsed = now - h.startedAt;
          if (elapsed > 12_000) {
            stopListening();
            return;
          }
          // Real guests pause mid-sentence to think, so wait ~1.3s of silence
          // before ending the turn (and 7s total if they never start speaking).
          if (speechStarted && now - lastVoiceAt > 1300) {
            stopListening();
            return;
          }
          if (!speechStarted && elapsed > 7000) {
            stopListening();
            return;
          }
          h.raf = requestAnimationFrame(tick);
        };
        h.raf = requestAnimationFrame(tick);
      }
    } catch {
      // Level meter is a nice-to-have; recording still works without it.
    }
  }

  function toggleMic() {
    if (phaseRef.current === "listening") {
      // Finish this turn now (send what was said so far).
      stopListening(false);
      return;
    }
    if (phaseRef.current === "thinking" || busyRef.current) return;
    if (!callActiveRef.current) {
      // First tap starts a call.
      startCall();
      return;
    }
    // On a call: tapping while Atithi speaks (or while paused) interrupts and listens again.
    clearAutoListen();
    stopPlayback();
    void startListening();
  }

  // -------------------------------------------------------------------------
  // One conversation turn
  // -------------------------------------------------------------------------

  async function sendTurn(input: { audio?: Blob; filename?: string; text?: string }) {
    if (busyRef.current || phaseRef.current === "thinking") return;
    busyRef.current = true;
    const epoch = epochRef.current;
    setError(null);
    setLevel(0);
    setPhaseSafe("thinking");

    try {
      const fd = new FormData();
      if (input.audio) fd.append("audio", input.audio, input.filename || "clip.webm");
      else fd.append("text", input.text || "");

      const history = messagesRef.current
        .filter((m) => m.text)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.text }));
      fd.append("history", JSON.stringify(history));
      fd.append("state", JSON.stringify(stateRef.current));

      const res = await fetch("/api/turn", { method: "POST", body: fd });
      let data: TurnResponse | null = null;
      try {
        data = (await res.json()) as TurnResponse;
      } catch {
        data = null;
      }
      if (epoch !== epochRef.current) return; // demo was reset mid-request
      if (!res.ok || !data || !data.ok) {
        throw new Error(data?.error || `The concierge service replied with an error (${res.status}). Please try again.`);
      }

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: uid(),
        role: "user",
        text: data.transcript,
        at: now,
        langCode: data.languageCode,
      };
      const assistantMsg: ChatMessage = {
        id: uid(),
        role: "assistant",
        text: data.reply,
        at: now + 1,
        audio: data.audio ?? undefined,
        actions: data.actions ?? [],
        meta: data.meta,
      };
      commitMessages([...messagesRef.current, userMsg, assistantMsg]);
      commitState(normalizeState(data.state));
      markOnboarded();

      if (data.audio) {
        playReply(data.audio);
      } else {
        setPhaseSafe("idle");
        if (data.ttsError) console.warn("TTS unavailable:", data.ttsError);
        if (callActiveRef.current && viewRef.current === "guest") scheduleAutoListen(600);
      }
    } catch (err) {
      if (epoch !== epochRef.current) return;
      const message =
        err instanceof TypeError
          ? "Couldn't reach the concierge service. Check your connection and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong. Please try again.";
      setError(message);
      setPhaseSafe("idle");
    } finally {
      if (epoch === epochRef.current) busyRef.current = false;
    }
  }

  function submitText(raw: string) {
    const text = raw.trim();
    if (!text || busyRef.current || phaseRef.current === "thinking") return;
    stopPlayback();
    void sendTurn({ text });
  }

  function replay(msg: ChatMessage) {
    if (!msg.audio) {
      setError("That recording has expired. Ask Atithi again to hear the reply.");
      return;
    }
    setError(null);
    playReply(msg.audio);
  }

  function clearChat() {
    endCall();
    commitMessages([]);
  }

  function resetAll() {
    endCall();
    commitState(createInitialState());
    commitMessages([]);
  }

  function updateOrderStatus(id: string, status: OrderStatus) {
    commitState({
      ...stateRef.current,
      orders: stateRef.current.orders.map((o) => (o.id === id ? { ...o, status } : o)),
    });
  }

  function updateTicketStatus(id: string, status: TicketStatus) {
    commitState({
      ...stateRef.current,
      tickets: stateRef.current.tickets.map((t) => (t.id === id ? { ...t, status } : t)),
    });
  }

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  if (!hydrated) {
    return (
      <div className="boot">
        <div className="boot-mark" aria-hidden="true">
          अ
        </div>
        <div className="boot-title">Atithi</div>
        <div className="boot-sub">Warming up your concierge…</div>
      </div>
    );
  }

  const openCount =
    state.tickets.filter((t) => t.status !== "resolved").length + state.orders.filter((o) => o.status !== "delivered").length;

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
              <span>Voice Concierge · Aranya Beach Resort</span>
            </span>
          </div>

          <nav className="view-tabs" role="tablist" aria-label="Views">
            <button
              type="button"
              role="tab"
              aria-selected={view === "guest"}
              className={`view-tab ${view === "guest" ? "active" : ""}`}
              onClick={() => setView("guest")}
            >
              <Icon name="mic" size={15} />
              Guest Concierge
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "staff"}
              className={`view-tab ${view === "staff" ? "active" : ""}`}
              onClick={() => setView("staff")}
            >
              <Icon name="bell" size={15} />
              Front Desk
              {openCount > 0 && <span className="tab-badge">{openCount}</span>}
            </button>
          </nav>

          <div className="top-actions">
            <span className="live-pill">
              <i aria-hidden="true" /> Live
            </span>
            <a className="ghost-btn" href="/demo" title="Watch the 15-second demo">
              <Icon name="play" size={13} />
              Demo
            </a>
            <button type="button" className="ghost-btn" onClick={resetAll} title="Reset demo data and conversation">
              <Icon name="rotate" size={14} />
              Reset
            </button>
          </div>
        </div>
      </header>

      <main className="page">
        {view === "guest" ? (
          <GuestView
            state={state}
            messages={messages}
            phase={phase}
            level={level}
            error={error}
            onToggleMic={toggleMic}
            onSendText={submitText}
            onReplay={replay}
            onClearChat={clearChat}
            onDismissError={() => setError(null)}
            showOnboarding={showOnboarding}
            onDismissOnboarding={markOnboarded}
            onOpenStaff={() => {
              markOnboarded();
              setView("staff");
            }}
            onReset={resetAll}
            callActive={callActive}
            callSeconds={callSeconds}
            onEndCall={endCall}
          />
        ) : (
          <StaffView state={state} onOrderStatus={updateOrderStatus} onTicketStatus={updateTicketStatus} />
        )}
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">
            <span className="footer-mark" aria-hidden="true">
              अ
            </span>
            Atithi · A voice concierge demo for Aranya Beach Resort, Goa
          </span>
          <span className="footer-stack">
            Powered by Sarvam AI <i>·</i> Saaras v4 <i>→</i> Sarvam-105B <i>→</i> Bulbul v4 Flash <i>+</i> Mayura
          </span>
          <a
            className="footer-link"
            href="mailto:ranawatharsh06@gmail.com?subject=Atithi%20demo%20feedback&body=What%20I%20tried%3A%0AWhere%20I%20got%20stuck%3A%0AWhat%20surprised%20me%3A%0A"
          >
            Testing this? Tell us what got you stuck
          </a>
        </div>
      </footer>
    </div>
  );
}
