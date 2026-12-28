"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GuestView, { type GuestPrompt } from "./GuestView";
import type { AppState, ChatMessage, GuestStay, MenuItem, Phase, TurnResponse } from "@/lib/types";
import { normalizeState } from "@/lib/state";

const ONBOARD_KEY = "atithi.onboarded.v1";
const POLL_MS = 5000;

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
  speechDetected: boolean;
  hasAnalyser: boolean;
}

interface GuestPortalProps {
  slug: string;
  roomNumber: string;
  accessKey: string;
  stay: GuestStay;
  initialState: AppState;
  menu: MenuItem[];
}

type TurnPayload = TurnResponse & { roomStatus?: string };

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

function buildPrompts(menu: MenuItem[]): GuestPrompt[] {
  // Prefer popular defaults when they exist, otherwise pick any snack/main + drink.
  const snack =
    menu.find((m) => m.id === "veg-club-sandwich") ??
    menu.find((m) => m.category === "snacks" && m.veg) ??
    menu.find((m) => m.category === "snacks") ??
    menu.find((m) => m.category === "mains");
  const bev =
    menu.find((m) => m.id === "masala-chai") ??
    menu.find((m) => m.category === "beverages" && !/water/i.test(m.name)) ??
    menu.find((m) => m.category === "beverages");
  const prompts: GuestPrompt[] = [];
  if (snack && bev) prompts.push({ icon: "utensils", label: "Room service", text: `Send a ${snack.name} and a ${bev.name} to my room` });
  else if (snack) prompts.push({ icon: "utensils", label: "Room service", text: `Send a ${snack.name} to my room` });
  prompts.push({ icon: "wifi", label: "WiFi & stay FAQs", text: "What's the WiFi password?" });
  prompts.push({ icon: "globe", label: "हिंदी · housekeeping", text: "मेरे कमरे में दो एक्स्ट्रा तौलिए भेज दीजिए" });
  prompts.push({ icon: "door", label: "Express checkout", text: "I'd like to check out, please" });
  prompts.push({ icon: "wrench", label: "Report a problem", text: "The AC isn't cooling properly" });
  prompts.push({ icon: "car", label: "Airport transfer", text: "Book a taxi to the airport at 7:30 AM tomorrow" });
  return prompts;
}

export default function GuestPortal({ slug, roomNumber, accessKey, stay, initialState, menu }: GuestPortalProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [state, setState] = useState<AppState>(initialState);
  const [phase, setPhase] = useState<Phase>("idle");
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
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

  const prompts = useMemo(() => buildPrompts(menu), [menu]);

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

  const markOnboarded = useCallback(() => {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARD_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  // First-visit tips (client only, so SSR and hydration always match).
  useEffect(() => {
    try {
      setShowOnboarding(window.localStorage.getItem(ONBOARD_KEY) !== "1");
    } catch {
      /* ignore */
    }
  }, []);

  // Call duration timer.
  useEffect(() => {
    if (!callActive || callStartedAt === null) return;
    const tick = () => setCallSeconds(Math.floor((Date.now() - callStartedAt) / 1000));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [callActive, callStartedAt]);

  // -------------------------------------------------------------------------
  // Polling: pick up front-desk changes (order status, checkout by staff…)
  // -------------------------------------------------------------------------
  const refreshRoom = useCallback(async () => {
    try {
      const res = await fetch(`/api/public/room?slug=${encodeURIComponent(slug)}&room=${encodeURIComponent(roomNumber)}&key=${encodeURIComponent(accessKey)}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = (await res.json()) as { ok?: boolean; state?: AppState };
      if (!json.ok || !json.state) return;
      const next = normalizeState(json.state);
      if (JSON.stringify(next) !== JSON.stringify(stateRef.current)) {
        commitState(next);
      }
    } catch {
      /* offline — try again next tick */
    }
  }, [slug, roomNumber, accessKey, commitState]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshRoom();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshRoom();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refreshRoom]);

  // Release mic/audio/timers on unmount.
  useEffect(() => {
    return () => {
      if (autoListenRef.current !== null) window.clearTimeout(autoListenRef.current);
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
  // Call mode helpers
  // -------------------------------------------------------------------------
  function clearAutoListen() {
    if (autoListenRef.current !== null) {
      window.clearTimeout(autoListenRef.current);
      autoListenRef.current = null;
    }
  }

  function dropCallState() {
    clearAutoListen();
    callActiveRef.current = false;
    setCallActive(false);
    setCallStartedAt(null);
    setCallSeconds(0);
  }

  function scheduleAutoListen(delay = 420) {
    clearAutoListen();
    autoListenRef.current = window.setTimeout(() => {
      autoListenRef.current = null;
      if (!callActiveRef.current) return;
      if (!busyRef.current && phaseRef.current !== "thinking" && phaseRef.current !== "listening") {
        void startListening();
      }
    }, delay);
  }

  function endCall() {
    epochRef.current += 1;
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
          if (callActiveRef.current) scheduleAutoListen(420);
          else setPhaseSafe("idle");
        }
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.play().catch(() => {
        finish();
        setError("Autoplay was blocked — tap Replay on Atithi's message to hear the reply.");
      });
    } catch {
      if (callActiveRef.current) scheduleAutoListen(320);
      else setPhaseSafe("idle");
    }
  }

  // -------------------------------------------------------------------------
  // Recording (mic capture + silence detection)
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
    stopPlayback();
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
      if (callActiveRef.current) dropCallState();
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

      // Silence / too-quick tap: keep the call open quietly, don't call the API.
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

    try {
      const AudioCtor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        const audioCtx = new AudioCtor();
        h.audioCtx = audioCtx;
        if (audioCtx.state === "suspended") void audioCtx.resume().catch(() => {});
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
      /* level meter is optional; recording still works without it */
    }
  }

  function toggleMic() {
    if (phaseRef.current === "listening") {
      stopListening(false);
      return;
    }
    if (phaseRef.current === "thinking" || busyRef.current) return;
    if (!callActiveRef.current) {
      startCall();
      return;
    }
    clearAutoListen();
    stopPlayback();
    void startListening();
  }

  // -------------------------------------------------------------------------
  // One conversation turn (server owns state; we send room credentials)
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
      fd.append("slug", slug);
      fd.append("room", roomNumber);
      fd.append("key", accessKey);
      if (input.audio) fd.append("audio", input.audio, input.filename || "clip.webm");
      else fd.append("text", input.text || "");
      const history = messagesRef.current
        .filter((m) => m.text)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.text }));
      fd.append("history", JSON.stringify(history));

      const res = await fetch("/api/public/turn", { method: "POST", body: fd });
      let data: TurnPayload | null = null;
      try {
        data = (await res.json()) as TurnPayload;
      } catch {
        data = null;
      }
      if (epoch !== epochRef.current) return;
      if (!res.ok || !data || !data.ok) {
        throw new Error(data?.error || `The concierge service replied with an error (${res.status}). Please try again.`);
      }

      const now = Date.now();
      const userMsg: ChatMessage = { id: uid(), role: "user", text: data.transcript, at: now, langCode: data.languageCode };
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
        if (callActiveRef.current) scheduleAutoListen(600);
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
              <span>
                {stay.propertyName}
                {stay.location ? ` · ${stay.location}` : ""}
              </span>
            </span>
          </div>
          <div className="top-actions">
            <span className="live-pill">
              <i aria-hidden="true" /> Room {stay.roomNumber}
            </span>
          </div>
        </div>
      </header>

      <main className="page">
        <GuestView
          state={state}
          stay={stay}
          prompts={prompts}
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
          callActive={callActive}
          callSeconds={callSeconds}
          onEndCall={endCall}
        />
      </main>

      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">
            <span className="footer-mark" aria-hidden="true">
              अ
            </span>
            Atithi · {stay.propertyName}
            {stay.location ? `, ${stay.location}` : ""}
          </span>
          <span className="footer-stack">
            Powered by Sarvam AI <i>·</i> Saaras v4 <i>→</i> Sarvam-105B <i>→</i> Bulbul v4 Flash <i>+</i> Mayura
          </span>
        </div>
      </footer>
    </div>
  );
}
