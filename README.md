# Atithi — 24/7 AI Voice Concierge for Hotels & Resorts

**Guests talk. Atithi gets it done.** A multilingual voice concierge that lives on the in-room tablet (or any browser), takes room-service orders, dispatches housekeeping and engineering, settles bills with express checkout, books taxis and wake-up calls, answers stay FAQs — and shows the front desk everything in real time.

Built for the **Sarvam Year-End Hackathon** · Track: **Stop Procrastinating** (an agent that gets everyday tasks done for you) · Powered by **Saaras v4 · Sarvam-105B · Bulbul v4 Flash · Mayura**.

<p>
  <a href="https://atithi-voice-concierge.vercel.app"><strong>Live app</strong></a> &nbsp;·&nbsp;
  <a href="https://atithi-voice-concierge.vercel.app/demo"><strong>15-second demo video</strong></a> &nbsp;·&nbsp;
  <a href="https://github.com/ranawatharsh/saravamhack"><strong>GitHub repo</strong></a>
</p>

![Atithi demo — guest speaks, order lands on the front-desk dashboard](docs/demo-poster.jpg)

---

## The problem

A hotel's front desk is the guest's remote control — but it is a phone line, a human memory and a paper pad. Guests call for a sandwich, extra towels, an AC that won't cool, the WiFi password or their bill. Staff juggle calls while checking people in, orders get misheard, requests get lost between shifts, and guests who don't speak the local language struggle to be understood.

**Atithi** turns the front desk into a tool that never sleeps: guests simply **speak in their own language**, and the concierge takes the action end-to-end and files it for the team.

## What it does

| Guest says | What Atithi does |
| --- | --- |
| “Bring me a veg club sandwich and two masala chais, less sugar” | Matches the menu, places the order, charges the folio, speaks the total (₹780) and ETA (25 min); a kitchen ticket lands on the dashboard |
| “मेरे कमरे में दो एक्स्ट्रा तौलिए भेज दीजिए” | Understands Hindi, replies in Hindi with a natural voice, opens a housekeeping ticket with ETA |
| “The AC isn't cooling properly” | Apologises, raises an urgent maintenance ticket and tells the guest when engineering will arrive |
| “What's my total? I want to check out” | Reads the itemised bill, asks for explicit confirmation, then completes express checkout, marks the room checked out and emails the folio |
| “Can I get a late checkout till 1:30 PM?” | Auto-approves up to the free 2 PM window; beyond 2 PM it explains the ₹1,000 + taxes fee and creates a front-desk approval request |
| “Book a taxi to Mopa airport at 7:30 AM tomorrow” | Creates a concierge transfer request with an estimated fare and travel time |
| “What's the WiFi password? / breakfast timings? / pool hours?” | Answers from grounded hotel facts — and escalates to a human instead of guessing when the answer isn't covered |
| “I have a stomach ache, can a doctor come?” | Raises an **urgent** front-desk escalation and promises a callback in ~2 minutes |

...and the **Front Desk dashboard** shows every order, ticket and folio as it happens, with status controls (`Placed → Preparing → On the way → Delivered`, `Open → In progress → Resolved`) that sync back to the guest's tablet in real time (even across browser tabs).

### Screenshots

| Guest concierge | Voice turn in progress |
| --- | --- |
| ![Guest view](docs/screenshot-guest.jpg) | ![Speaking state](docs/screenshot-listening.jpg) |

| Order confirmed by voice | Front-desk dashboard |
| --- | --- |
| ![Voice reply with order card](docs/screenshot-voice-reply.jpg) | ![Front desk dashboard](docs/screenshot-dashboard.jpg) |

<p align="center"><img src="docs/screenshot-mobile.jpg" alt="Mobile view" width="300" /></p>

<p align="center"><img src="docs/screenshot-onboarding.jpg" alt="First-visit onboarding strip with three steps" width="820" /></p>

<p align="center"><img src="docs/screenshot-call.jpg" alt="Call mode: On call timer, End call button, and listening state" width="820" /></p>

First-time visitors get a dismissible three-step "First time here?" strip; **one tap starts a call** with an `On call · 00:12` timer and an **End call** button; after express checkout a **Start over** banner appears instead of a dead-end. The usability test plan and first-run fixes are in [`TESTING.md`](TESTING.md).

There is also a [`/demo`](https://atithi-voice-concierge.vercel.app/demo) page in the app that plays the 15-second clip (`public/demo.mp4`, 1080p with sound and captions).

---

## Sarvam AI products used

Every product is called **server-side only**, with the `api-subscription-key` header. The key lives in `SARVAM_API_KEY` and never reaches the browser.

| Sarvam product | Model ID | Endpoint | What it does in Atithi |
| --- | --- | --- | --- |
| **Saaras v4** (speech to text) | `saaras:v4` | `POST /speech-to-text` | Transcribes the guest's mic recording in `transcribe` mode and auto-detects the language (11+ Indian languages and English; code-mixed speech works) |
| **Sarvam-105B conversations** (agent) | `sarvam-105b-conversations` | `POST /v2/chat/completions` | The concierge brain: grounded system prompt + OpenAI-compatible `tools` for function calling, multi-step tool loop, replies in the guest's language and script. Falls back to `sarvam-105b` (with reasoning disabled) if the conversational variant rejects tools |
| **Bulbul v4 Flash** (text to speech) | `bulbul:v4-flash` | `POST /text-to-speech` | Speaks each reply as MP3 audio (`simran_en_customer` persona, pace 1.1). TTS language is picked from the script of the reply, so Hindi replies get a Hindi voice and Roman Hinglish gets the English–Hindi persona; speaker falls back automatically if one is rejected |
| **Mayura** (translation) | `mayura:v1` | `POST /translate` | Translates Indic-script guest notes/requests into English for the kitchen and front-desk staff, surfaced as a “Translated by Mayura” callout on the ticket |

All four are used on live turns and the wiring is exercised by the repo's smoke / e2e / UI tests.

## How it works

```mermaid
flowchart LR
  G["Guest tablet (browser)<br/>mic · playback · localStorage state"] -->|"audio blob + history + state snapshot"| API["POST /api/turn"]
  API --> STT["Saaras v4<br/>speech to text"]
  STT --> AGENT["Sarvam-105B<br/>tool-calling agent loop"]
  AGENT -->|"tool_calls"| TOOLS["Concierge tools<br/>orders · bills · tickets · taxi"]
  TOOLS --> STATE["Folios · orders · tickets<br/>checkouts · wake-ups"]
  TOOLS -.->|"Indic-script notes"| MAYURA["Mayura<br/>translate → English"]
  AGENT --> TTS["Bulbul v4 Flash<br/>text to speech"]
  TTS -->|"reply + action cards + mp3 + new state"| G
  STATE --> DASH["Front-desk dashboard<br/>live queue · status controls · folios"]
```

**One turn, end to end**

1. The guest taps the orb once to **start a call** and speaks. The browser records with `MediaRecorder`, watches the mic level with a Web Audio analyser and **auto-stops after ~1.3s of silence** (or 12s max, or a second tap).
2. `POST /api/turn` sends the audio to **Saaras v4**. The transcript + detected language come back in ~0.3–0.6s.
3. The server builds a fresh system prompt (current resort time, guest, room, live folio total, hotel facts, full menu with ids, latest language/script hint) and calls **Sarvam-105B** with the conversation history and nine tool definitions.
4. The agent loop executes tool calls, appends `role: "tool"` results, and repeats (max 5 steps) until the model returns a short spoken reply. Every tool mutates the guest's operational state and returns a structured `action` that becomes an on-screen card.
5. **Bulbul v4 Flash** turns the reply into an MP3. The API returns `{ transcript, reply, audio, actions, state, meta }`; the browser appends the messages, plays the voice, shows action chips and updates the state everywhere (guest view, side panel, dashboard).
6. If the guest wrote or said something in an Indic script (e.g. a Hindi special request), **Mayura** translates it to English and it appears on the staff ticket as “Translated by Mayura”.
7. **The call continues.** About 0.4s after Bulbul finishes speaking, the mic reopens by itself for the guest's next request — no second tap. If the guest stays quiet, the mic closes after ~7s and the call waits quietly (“Still on the call”) until they tap the orb again or tap **End call** (which stops mic + playback and discards any in-flight turn). Switching to the Front Desk tab keeps the call open but pauses listening.

**Tools available to the agent**

| Tool | Effect |
| --- | --- |
| `place_room_service_order` | Validates menu ids (with a forgiving fuzzy matcher), prices the order, adds an ETA, charges the folio, creates a kitchen order |
| `get_bill` | Returns every folio line and the total; flags an already-settled room |
| `express_checkout` | Requires `confirm=true`; refuses to run before explicit guest confirmation; settles the folio, records the checkout, creates a resolved ticket |
| `request_housekeeping` | Ticket with ETA (15 min normal / 5 min urgent) |
| `report_maintenance` | Ticket with ETA (30 min normal / 10 min urgent) |
| `request_late_checkout` | Auto-approves ≤ 2 PM free; beyond that creates a front-desk approval ticket with the ₹1,000 + taxes fee |
| `book_wakeup_call` | Adds a wake-up entry + ticket |
| `book_taxi` | Concierge transfer ticket with estimated fare/travel time (Mopa GOX, Dabolim GOI or local) |
| `escalate_to_human` | Front-desk callback ticket; used for anything outside hotel facts (spa bookings, doctor, unknown policies) |

### Design decisions worth knowing

- **Call mode, text-compatible.** One tap on the orb starts a call: Atithi listens, thinks, speaks, then **reopens the mic by itself** for the next request while the stage shows an `On call · 00:12` timer and an **End call** button. Tapping the orb while Atithi speaks interrupts it (barge-in); going quiet for ~7s closes the mic but keeps the call open ("Still on the call") instead of throwing an error; End call stops mic + playback, discards any in-flight turn and resets the stage. Every suggestion chip and the text box run the exact same `/api/turn` pipeline, so the app is fully usable without a microphone.
- **Stateless server, no database.** The operational state (folios, orders, tickets, checkouts, wake-ups) is a small JSON snapshot stored in `localStorage` and passed with every turn, validated on the server (`normalizeState`). It works on serverless hosting with zero setup, syncs across tabs via `storage` events, and the **Reset** button restores the seeded demo data.
- **Grounded, not hallucinated.** The system prompt contains the hotel's real facts and menu with prices; the model is told never to invent dishes/policies and to call `escalate_to_human` when unsure. The bill/checkout flow is enforced in the tool layer too (`confirm=true` requirement), not only in the prompt.
- **Fast.** Typical text turn: **1.1–2.1s** total (Sarvam-105B conversations answers in ~150–400ms). Voice turn: ~2.1s including STT + TTS. Replies are capped at 20 words so spoken answers stay crisp.
- **Resilient.** Per-request timeouts, friendly error banners (bad key / no credits / rate limit / mic blocked), speaker fallback for TTS, model fallback for chat, TTS failure still returns the text reply, mic-permission guidance. The UI shows a small latency chip with a tooltip breaking down STT / LLM / TTS milliseconds.
- **Demo-safe.** Seeded with a realistic in-house guest (Aarav Sharma, Room 204), other rooms' orders/tickets, and folios so the dashboard looks alive on first open.
- **First-run friendly (for people who have never seen it).** A dismissible three-step "First time here?" strip appears only on the first visit and links straight to the Front Desk. After express checkout, a "Start over" banner explains why new orders are declined and resets in one tap. Mic errors mention the WhatsApp/Instagram in-app browser fix (open in browser, or type instead), and a footer link opens a pre-filled feedback email. See [`TESTING.md`](TESTING.md).

## 15-second demo — how the clip was recorded

The clip at `public/demo.mp4` (13.6s, 1920×1080, H.264 + AAC) is not a mock-up; it is a real run of the app:

1. `scripts/record-demo.mjs` launches Chrome headless via Playwright with **Chrome's fake microphone device playing a guest voice line generated with Sarvam Bulbul** (`scripts/make-guest-audio.mjs`).
2. The script clicks the real orb with a visible cursor overlay. The page records the fake mic, auto-stops on silence, calls `/api/turn` (Saaras → 105B → Bulbul), plays the real reply and updates the dashboard. The script clicks **Front Desk** and marks the new order **Preparing**.
3. The two voice tracks (guest WAV + the reply MP3 captured from the API response) are placed on the timeline at the exact moments the UI enters `Listening…` / `Speaking…`; captions are burned in with ffmpeg/libass. No audio is studio-dubbed.

Re-record it any time with `npm run demo:audio && npm run demo:record` (see [Scripts](#scripts--testing)).

---

## Run it locally

**Prerequisites:** Node.js 20+ (tested on 22), npm, and a Sarvam API key from [indus.sarvam.ai/key-management](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/ranawatharsh/saravamhack.git
cd saravamhack
npm install

# 1) configure the key (never committed)
cp .env.example .env        # Windows: copy .env.example .env
# then edit .env:  SARVAM_API_KEY=sk_...

# 2) run
npm run dev                 # http://localhost:3000
```

Production build:

```bash
npm run build
npm run start               # http://localhost:3000
```

**Deploy to Vercel:** import the repo, add the `SARVAM_API_KEY` environment variable, and deploy — no database, storage or other services are needed. (Or from the CLI: `vercel deploy --env SARVAM_API_KEY=sk_...`.)

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `SARVAM_API_KEY` | yes | Sarvam AI subscription key (`sk_...`). Server-side only. |
| `SARVAM_CHAT_MODEL` | no | Override the agent model (defaults to `sarvam-105b-conversations`). |

### API routes

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/turn` | `POST` | The whole concierge turn. Accepts `multipart/form-data` with `audio` (Blob) **or** `text`, plus `history` (JSON) and `state` (JSON snapshot). Returns transcript, detected language, reply, audio data-URL, actions, updated state and timing metadata. |
| `/api/health` | `GET` | `{ ok, keyConfigured, models }` — confirms the server sees the key and which model ids are wired. |
| `/demo` | `GET` | Page that plays `public/demo.mp4` with a three-step explanation. |

## Project structure

```
app/
  layout.tsx                 fonts (Fraunces + Plus Jakarta Sans), metadata
  page.tsx                   renders <AtithiApp/>
  globals.css                full design system (ivory · emerald · brass, responsive)
  icon.svg                   favicon
  demo/page.tsx              /demo page with the 15-second video
  api/turn/route.ts          the voice/text turn endpoint (STT → agent → TTS)
  api/health/route.ts        config + model info
components/
  AtithiApp.tsx              shell, view tabs, voice engine, persistence, cross-tab sync
  GuestView.tsx              voice stage, conversation, stay card, prompt chips, activity
  StaffView.tsx              KPIs, live queue, status controls, folios, wake-up calls
  Icons.tsx                  hand-drawn stroke icon set (no icon library)
lib/
  types.ts                   shared domain types
  hotel.ts                   static property config: rooms, guests, menu, prompts
  state.ts                   seed state, totals, INR formatting, state validation
  language.ts                script detection, language labels, speech-language mapping
  format.ts                  labels, relative time, clock formatting
  sarvam.ts                  server-only Sarvam clients (Saaras, 105B, Bulbul, Mayura)
  tools.ts                   9 tool schemas + validated executors + action cards
  agent.ts                   system prompt + tool-calling loop + fallbacks
public/
  demo.mp4, demo-poster.jpg  the 15-second demo clip and poster
  og.jpg                     1200×630 Open Graph / WhatsApp share preview
scripts/
  smoke.mjs                  live smoke test of all four Sarvam endpoints
  e2e.mjs                    full text-turn suite: FAQ, order, Hindi, checkout guard
  e2e2.mjs                   late checkout, wake-up, taxi, escalation, Hinglish
  make-guest-audio.mjs       generates the demo guest WAVs via Bulbul
  ui-test.mjs                Playwright UI test + screenshots with a fake microphone
  first-run-test.mjs         onboarding, checkout → Start over, Front Desk shortcut, mobile overflow
  call-mode-test.mjs         one tap → multi-turn call, quiet pause, resume, barge-in, End call
  menu-guard-test.mjs        off-menu requests: apologise, offer an alternative, never order/charge
  record-demo.mjs            records + muxes the 13.6-second demo video
  verify-live.mjs            checks the deployed production site end-to-end
docs/                        README screenshots and demo poster
TESTING.md                   Checkpoint 3 tester kit, feedback questions, first-run fixes
```

## Scripts & testing

All scripts load `SARVAM_API_KEY` from `.env` (or the process environment).

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | TypeScript strict check |
| `npm run smoke` | Direct live smoke test: Bulbul (English + Hindi), Saaras round-trip of the generated audio, Sarvam-105B tool calling, Mayura translation |
| `npm run test:e2e` | Needs a running server: WiFi FAQ (no tools), room-service order with notes, Hindi housekeeping, maintenance, breakfast FAQ, two-step checkout (must not check out before confirmation, then completes), post-checkout order refusal |
| `npm run test:e2e:extended` | Late checkout within/after 2 PM, wake-up call, airport taxi, urgent escalation, Hinglish order, unknown-policy escalation, bill anytime |
| `npm run test:ui` | Chrome via Playwright with a fake microphone: text prompts, a real voice turn (fake mic plays `scripts/.tmp/guest-order.wav`), dashboard KPIs, mobile overflow check, console error check, screenshots into `scripts/.tmp/shots/` |
| `npm run test:first-run` | Fresh-visitor checks: onboarding strip shows once and disappears after the first message, Front Desk shortcut, checkout → banner → Start over flow, footer feedback link, mobile overflow = 0, zero console errors |
| `npm run test:call` | Call mode with fake mics: one tap starts a call; with a looping guest voice, **two orders are placed in one call without touching the orb**; with a silent mic, listening pauses quietly ("Still on the call", no error), tapping resumes, typed messages work on the call, tapping the orb mid-reply interrupts (barge-in), and End call removes all call UI and stops further turns |
| `npm run test:menu-guard` | Off-menu exception path (3 cases, runs against the live URL by default): Atithi apologises, names the unavailable item, offers a specific in-menu alternative with its price, places **no** order and invents no dish/price |
| `npm run demo:audio` / `npm run demo:record` | Regenerate the guest WAVs and re-record/remux `public/demo.mp4` + poster |
| `npm run verify:live` | Checks the deployed site: health, home, `/demo`, video file and one real `/api/turn` order |

Honest current limitations: the demo property and its PMS are simulated in local state (no real property-management or payment integration yet), express checkout marks the bill settled and emails are simulated, and the voice loop uses press-to-talk with automatic end-of-speech detection rather than always-on streaming. These are deliberate scope choices for the hackathon; the architecture leaves clear seams for a real PMS and telephony.

## What's next

- Plug a real PMS/folio API and payment gateway behind the existing tool executor (the agent layer doesn't change).
- Phone number + WhatsApp channel (Saaras/Bulbul in the same pipeline, or Sarvam Voice Agents for telephony) so guests can call from their own phones.
- Realtime streaming STT/TTS + TTS HTTP streaming for sub-second perceived latency; barge-in via server VAD.
- Ops analytics: peak order windows, recurring room issues, staff response times; multi-property menu and policy editor.
- Beta Testers track: drop in **Bulbul v4 Pro** voices for even more expressive, persona-driven guest replies.

## Hackathon

- **Event:** Sarvam Year-End Hackathon (Dec 25–30) · [event page](https://sarvam-year-end-hackathon.vercel.app/)
- **Track:** Stop Procrastinating — *“Build an agent that gets everyday tasks done for you.”* Atithi is an agent that gets the everyday requests of a hotel stay done — in one spoken sentence.
- **Checkpoint 2 ("It's Alive!") answers:** see [`SUBMISSION.md`](SUBMISSION.md).
- **Checkpoint 3 (usability test) kit:** see [`TESTING.md`](TESTING.md) — friend invite message, feedback questions, answer template and the first-run fixes made before sharing.
