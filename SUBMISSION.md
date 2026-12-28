# Checkpoint 2 — "It's Alive!" submission

**Deadline:** Dec 26, 11:59 PM IST · **Submit at:** https://tally.so/r/q5Pq27
**Track to pick:** Stop Procrastinating (Resolution 05) — *"Build an agent that gets everyday tasks done for you."*

---

## v2 update (Dec 28) — from hackathon MVP to multi-tenant product

Atithi is now a real multi-tenant product, not just a single-hotel demo:

- **Accounts & auth** — hotel signup/login (scrypt + hashed session tokens in HttpOnly cookies), owner vs staff roles, one-click demo front desk.
- **Hotel onboarding & admin** — guided setup, rooms + **printable QR code & private guest link per room**, check-in/check-out, menu editor (price/prep/veg/availability), hotel-facts editor, staff logins.
- **Guest portal per room** — `/r/[hotel]/[room]?k=…` with call-mode voice (11 Indian languages), menu-driven suggestions, live state polling, no guest login/app.
- **Postgres (Neon) backend** — every order, ticket, folio and checkout is persisted and scoped to the property; guarded idempotent schema + demo seed.
- **PMS integration** — `x-api-key` REST API (`/api/v1/rooms`, `/rooms/checkin`, `/rooms/checkout`, `/state`) + outbound webhooks (`order.created`, `ticket.created`, `checkout.completed`, `room.checked_in`, `room.checked_out`).
- **Landing page** with product story, integration snippet and pricing (free pilot / ₹1,499 per room per month / groups).
- **Ops dashboard** — live front desk with 4-second polling; status updates sync back to the guest's tablet.

Verified on production: API suite **61/61**, off-menu guard **3/3**, browser UI suite **25/25** (including a real HTTPS fake-mic voice call → order → desk queue, note handling on order card + kitchen queue, zero console errors), read-only live checks all pass.

**Fixed from live tester feedback (Dec 28):** a visitor's Hinglish order ("two chai and a sandwich, less spicy") got everything right in ~3s, but flagged that the "less spicy" note was in the reply and not on the order card. Now guest notes appear on the order card as an amber "Note for the kitchen: …" pill, and the desk queue highlights a "Kitchen note" box.

**Try it:** guest demo → https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo · hotel side → https://atithi-voice-concierge.vercel.app/login (click "Enter the demo front desk").

---

## Copy-paste answers for the Tally form

### Project name
Atithi — 24/7 AI voice concierge for hotels & resorts

### 1. The problem you're solving, and what you're building
Hotels and resorts still run their guest experience through the front-desk phone line: room-service orders, extra towels, an AC that won't cool, the WiFi password, the bill, checkout and a hundred small doubts. Staff juggle those calls while checking guests in, orders get misheard, requests get lost between shifts, and guests who speak another language struggle to be understood.

I'm building **Atithi** — a 24/7 multilingual voice concierge for hotels and resorts. A guest taps the mic on the in-room tablet (or any browser) and just speaks in their own language. Atithi understands the request, takes the action end-to-end — places the room-service order and charges the folio, sends housekeeping or engineering, reads the bill and completes express checkout after confirmation, approves or escalates late checkout, books taxis and wake-up calls, answers stay FAQs — replies in a natural voice in the guest's language, and files a live ticket on a front-desk dashboard with an English translation and the updated folio.

### 2. Which Sarvam product or model are you using
Four Sarvam products:
- **Saaras v4** (`saaras:v4`) — speech to text
- **Sarvam-105B conversations** (`sarvam-105b-conversations`, fallback `sarvam-105b`) — the reasoning + tool-calling agent
- **Bulbul v4 Flash** (`bulbul:v4-flash`) — text to speech (the concierge's voice)
- **Mayura** (`mayura:v1`) — translation of guest-language notes into English for hotel staff

### 3. What it does in your project
- **Saaras v4** turns the guest's mic recording into text and auto-detects the language (English, Hindi, Hinglish and more).
- **Sarvam-105B** is the concierge brain: it follows a grounded hotel prompt, decides when to call one of 9 tools (order food, fetch bill, express checkout, housekeeping, maintenance, late checkout, wake-up call, taxi, escalate to human), and writes a short reply in the guest's language and script. Live example: "Hi! Can I get a veg club sandwich and two masala chais?" → tool call → order placed for ₹780, ETA 25 min, folio charged.
- **Bulbul v4 Flash** speaks every reply aloud as MP3 audio (e.g. "Your veg club sandwich and 2 masala chai are on the way, 780 rupees, about 25 minutes."). A Hindi request gets a Hindi voice reply.
- **Mayura** translates Indic-script guest requests/notes to English so the kitchen and front desk can read them ("Translated by Mayura" callout on the staff ticket).

### 4. How you've connected it, in 2–3 lines
All four Sarvam APIs are called server-side from Next.js route handlers with the `api-subscription-key` header (key lives in `SARVAM_API_KEY`, never exposed to the browser). Each guest turn runs: audio → `POST /speech-to-text` (Saaras v4) → `POST /v2/chat/completions` with OpenAI-style `tools` (Sarvam-105B, tool loop executed on the server) → `POST /text-to-speech` (Bulbul v4 Flash, MP3) → audio + reply + action cards + updated folio state returned to the browser. Mayura's `POST /translate` runs inside the order/ticket tools whenever the guest's note is in an Indic script.

### 5. Recording (15 seconds)
**Watch here (no login needed):** `https://atithi-voice-concierge.vercel.app/demo`
**Direct MP4:** `https://atithi-voice-concierge.vercel.app/demo.mp4`

*(The clip is 13.6 seconds, 1080p, with sound and burned-in captions. It is also committed in the repo at `public/demo.mp4`.)*

**What happens in the clip:**
- 0–1.5s: Guest Concierge open on Room 204's tablet for the first time.
- 1.5–7.5s: Cursor taps the orb once → a call starts ("On call · 00:04", "Listening…") → guest says "Hi! Can I get a veg club sandwich and two masala chais?" → auto-stops on silence → "Thinking…".
- 8–11.5s: Atithi speaks the reply ("Your veg club sandwich and two masala chai are on the way, 780 rupees, about 25 minutes."), the **Order** card appears (Veg Club Sandwich ×1, Masala Chai ×2 · ₹780 · ETA 25 min) and "Your recent requests" updates.
- 11.7–13.6s: Clicks **Front Desk** → the order is at the top of the live queue, folio 204 has the new ₹780 line (total ₹20,310), and the cursor marks the order **Preparing**.

---

## Links

| What | URL |
| --- | --- |
| Live app (landing) | `https://atithi-voice-concierge.vercel.app` |
| Guest demo — Room 204 (live guest portal) | `https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo` |
| Hotel login / demo front desk | `https://atithi-voice-concierge.vercel.app/login` |
| Demo page (13.6s clip) | `https://atithi-voice-concierge.vercel.app/demo` |
| Demo MP4 (direct) | `https://atithi-voice-concierge.vercel.app/demo.mp4` |
| GitHub repo | https://github.com/ranawatharsh/saravamhack |

## Before hitting submit

1. Open `https://atithi-voice-concierge.vercel.app/demo` in an **incognito window** (no login should be asked; video should play with sound).
2. Open the guest demo (`/r/aranya/204?k=aranya-204-demo`) in incognito, tap the mic once (or click a "Try saying" chip) to confirm the live key works; then try "Enter the demo front desk" on `/login`.
3. Submit at https://tally.so/r/q5Pq27 before **11:59 PM IST today (Dec 26)**.
4. (Bonus leaderboard points) Share the clip on X/LinkedIn/Instagram tagging **@SarvamAI** and **@SarvamForDevs**, then add the post link in the "Add a social post" form on the hackathon page.

### Social post draft (optional)

> Built **Atithi** for the @SarvamAI Year-End Hackathon — a 24/7 voice concierge for hotels & resorts.
> A guest just speaks: Saaras v4 hears it, Sarvam-105B places the order with tool calls, Bulbul v4 Flash answers in a natural voice, Mayura translates for staff — and the front desk sees the order & updated folio live. 15-sec demo 👇
> @SarvamAI @SarvamForDevs #SarvamAI #BuildInPublic
