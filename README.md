# Atithi — Multi-tenant AI Voice Concierge for Hotels & Resorts

**Guests talk. Atithi gets it done.** A hotel-grade voice concierge platform: guests tap a room's QR code and speak in their own language; Atithi places room-service orders, charges the folio, dispatches housekeeping and engineering, settles bills with confirmed express checkout, answers stay FAQs from the hotel's own facts, and streams every request to a live front-desk dashboard.

Hotels sign up, get an admin panel (rooms + printable QR codes, menu editor, hotel facts, staff logins, API keys), and connect their PMS through a REST check-in/out API and webhooks.

Built for the **Sarvam Year-End Hackathon** · Track: **Stop Procrastinating** · Powered by **Saaras v4 · Sarvam-105B · Bulbul v4 Flash · Mayura**.

**Live:** https://atithi-voice-concierge.vercel.app
**Guest demo (Room 204):** https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo
**Hotel login / demo front desk:** https://atithi-voice-concierge.vercel.app/login
**2-minute walkthrough:** https://atithi-voice-concierge.vercel.app/demo · **13s short clip:** https://atithi-voice-concierge.vercel.app/demo#short
**Repo:** https://github.com/ranawatharsh/saravamhack

![Atithi landing page](docs/landing.jpg)

---

## What's in the product (v2 — multi-tenant)

| Surface | What it does |
| --- | --- |
| **Landing** `/` | Product site: problem, features, how it works, integration snippet, pricing, CTAs to the live guest demo and hotel signup |
| **Guest portal** `/r/[hotel]/[room]?k=…` | The room's private concierge page (opened by QR). Voice call mode with 11 Indian languages, chat, stay card, order/request/checkout actions. No app, no guest login |
| **Signup / Login** `/signup`, `/login` | Owners create a hotel account (pre-loaded starter menu + policy template). Staff and owners log in with email + password; one-click demo front desk |
| **Onboarding** `/onboarding` | Guided setup: hotel profile & facts → add rooms → review menu → add staff → go live |
| **Admin** `/admin/*` | Overview, **Rooms & QR** (add/bulk-add rooms, check guests in/out, rotate keys, copy links, printable QR codes), **Menu** editor (price, prep time, veg, availability), **Hotel info & facts** editor, **Staff** accounts, **Integrations** (API key, webhook URL, API docs) |
| **Front desk** `/desk` | Authenticated live queue (polled every 4 s): orders, housekeeping, maintenance, late checkout, wake-ups, taxis, escalations, checkouts; status controls that sync back to the guest's tablet; folios & checkout status |
| **PMS API** `/api/v1/*` | `x-api-key` authenticated: list rooms (with guest links), check-in, checkout, full state snapshot |
| **Webhooks** | Outbound JSON POSTs on `order.created`, `ticket.created`, `checkout.completed`, `room.checked_in`, `room.checked_out` |

### Demo credentials

| Role | Email | Password |
| --- | --- | --- |
| Owner (admin + front desk) | `owner@aranya.demo` | `atithi-demo` |
| Staff (front desk only) | `desk@aranya.demo` | `atithi-desk` |

Or just hit **"Enter the demo front desk"** on `/login`. The seeded demo hotel is **Aranya Beach Resort, Candolim, Goa** with Rooms 204 / 112 / 210, a 21-dish menu and seeded folios, orders and requests.

### Screenshots (taken from the live deployment)

| Guest portal (Room 204) | Voice reply + order card |
| --- | --- |
| ![Guest portal](docs/guest-portal.jpg) | ![Voice order](docs/call-mode.jpg) |

| Front desk live queue | Rooms & QR codes (admin) |
| --- | --- |
| ![Front desk](docs/desk.jpg) | ![Rooms and QR](docs/admin-rooms.jpg) |

| Admin overview | Integrations (PMS API + webhooks) |
| --- | --- |
| ![Admin overview](docs/admin-overview.jpg) | ![Integrations](docs/admin-integrations.jpg) |

| First-visit onboarding strip | Hotel setup flow |
| --- | --- |
| ![Guest first visit](docs/guest-reply.jpg) | ![Onboarding](docs/onboarding.jpg) |

<p align="center"><img src="docs/mobile-guest.jpg" alt="Guest portal on mobile" width="300" /></p>

---

## Architecture

```mermaid
flowchart LR
  subgraph Guest["Guest device (QR link)"]
    MIC["Tap once → call mode<br/>mic · playback"]
  end
  subgraph Hotel["Hotel team"]
    ADMIN["Admin panel<br/>rooms · QR · menu · facts · staff"]
    DESK["Front desk dashboard<br/>live queue + statuses"]
    PMS["Hotel PMS / booking system"]
  end
  subgraph App["Next.js app on Vercel"]
    PUB["POST /api/public/turn"]
    STT["Saaras v4 — speech to text"]
    AGENT["Sarvam-105B — tool-calling agent"]
    TOOLS["DB-backed tools<br/>9 actions scoped to property + room"]
    TTS["Bulbul v4 Flash — text to speech"]
    MAYURA["Mayura — translate to English"]
    API1["/api/v1/* (x-api-key)"]
    HOOK["Outbound webhooks"]
  end
  DB[("Neon Postgres<br/>multi-tenant schema")]

  MIC -->|"audio/text + room key"| PUB --> STT --> AGENT
  AGENT -->|"tool calls"| TOOLS --> DB
  TOOLS -.->|"Indic notes"| MAYURA
  AGENT --> TTS -->|"reply + audio + actions + fresh state"| MIC
  ADMIN --> DB
  DESK <-->|"poll / status updates"| DB
  PMS --> API1 --> DB
  TOOLS --> HOOK --> PMS
  MIC -.->|"polls room state every 5s"| DB
```

**One guest turn**

1. Guest taps the orb once → **call mode** starts. The browser records with `MediaRecorder`, watches the mic with a Web Audio analyser, auto-stops after ~1.3 s of silence, then sends `{slug, room, key, audio|text, history}` to `POST /api/public/turn` (or attaches after a previous turn).
2. Server verifies the room's private `k` key, transcribes audio with **Saaras v4** (auto language detection) and loads the hotel's facts + available menu from Postgres.
3. **Sarvam-105B conversations** gets a per-hotel system prompt (hotel profile, facts, menu, live folio total, guest & room) and the 9 tool definitions. The server executes tool calls against Postgres — every write is scoped to the property and room, prices come from the hotel's menu, and checkout requires explicit confirmation.
4. **Bulbul v4 Flash** speaks the reply (MP3, script-based language). **Mayura** translates Indic-script notes for staff on the ticket.
5. The API returns `{ transcript, reply, audio, actions, state, stay, meta }`; the browser plays the voice, shows action cards and updates the room snapshot. About 0.4 s after the reply the mic reopens automatically for the next request until the guest taps **End call**.
6. The front-desk dashboard (polling every 4 s) shows the new order/ticket with status controls. The guest portal polls its room snapshot every 5 s, so staff status changes and checkouts sync back live.

### Sarvam AI products used (all server-side, `api-subscription-key` header)

| Product | Model ID | Endpoint | Role in Atithi |
| --- | --- | --- | --- |
| **Saaras v4** | `saaras:v4` | `POST /speech-to-text` | Transcribes guest voice; auto-detects language |
| **Sarvam-105B conversations** | `sarvam-105b-conversations` (fallback `sarvam-105b`) | `POST /v2/chat/completions` | Concierge brain: grounded prompt + tool calling loop |
| **Bulbul v4 Flash** | `bulbul:v4-flash` | `POST /text-to-speech` | Speaks replies in the guest's language/script (`simran_en_customer`, pace 1.1, MP3) |
| **Mayura** | `mayura:v1` | `POST /translate` | English translations of Indic-script guest notes for staff |

The Sarvam key lives only in server env (`SARVAM_API_KEY`) and never reaches the browser.

### Concierge tools (DB-backed, tenant-scoped)

| Tool | Effect |
| --- | --- |
| `place_room_service_order` | Fuzzy-matches items to the **hotel's available menu**, prices from DB, computes ETA, inserts an order, charges the folio, fires `order.created`. Guest notes ("less spicy", "less sugar") are stored on the order, shown on the guest's order card as **Note for the kitchen: …**, and highlighted as a **Kitchen note** box on the front-desk queue |
| `get_bill` | Itemised folio + total + checked-out flag |
| `express_checkout` | Requires `confirm=true` after explicit guest confirmation; settles folio, marks room checked out, inserts checkout + resolved ticket, fires `checkout.completed` |
| `request_housekeeping` | Ticket with priority + ETA (5/15 min) |
| `report_maintenance` | Ticket with priority + ETA (10/30 min) |
| `request_late_checkout` | Auto-approves ≤ 2 PM; later → front-desk approval ticket with ₹1,000 + taxes notice |
| `book_wakeup_call` | Wake-up row + ticket |
| `book_taxi` | Concierge transfer ticket with fare/time estimate |
| `escalate_to_human` | Front-desk callback ticket (used for anything outside hotel facts) |

Off-menu requests never get invented or charged: Atithi apologises, names the unavailable item, offers a specific in-menu alternative with its price (locked by `npm run test:menu-guard`).

![Special note shown on the order card](docs/order-note.jpg)

---

## Multi-tenancy, auth & data

- **Postgres schema** (auto-created + demo hotel seeded on first request): `properties`, `users`, `sessions`, `rooms`, `menu_items`, `folio_entries`, `orders`, `tickets`, `wakeups`, `checkouts`.
- **Isolation:** every admin/desk/PMS query is filtered by the authenticated user's `property_id` (or the API key's property). Guest endpoints require the room's private `k` key and only return that room's current stay.
- **Auth:** passwords hashed with `scrypt` + per-user salt; sessions are random 32-byte tokens stored **hashed (SHA-256)** in Postgres; browser holds only an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie valid 30 days. Roles: `owner` (admin + desk) and `staff` (desk only; admin APIs return 403).
- **Room links:** each room has an unguessable `access_key` (`k_…`) in its URL/QR. Rotating the key invalidates old QR codes. Check-in starts a fresh folio; guest-visible history begins at check-in time.
- **Idempotent bootstrap:** schema + seed are guarded by Postgres advisory locks, so concurrent serverless cold starts don't race.
- **Webhooks:** fire-and-forget with a 4 s timeout; single URL per property; no retries yet.

### PMS integration API (`/api/v1/*`, header `x-api-key: <property api key>`)

```bash
# Who is in which room (guest links, status, folio totals)
curl https://atithi-voice-concierge.vercel.app/api/v1/rooms \
  -H "x-api-key: ak_your_hotel_key"

# Check a guest in from your PMS (creates the room if new, fresh folio, returns guest link)
curl -X POST https://atithi-voice-concierge.vercel.app/api/v1/rooms/checkin \
  -H "Content-Type: application/json" -H "x-api-key: ak_your_hotel_key" \
  -d '{"room":"204","guestName":"Aarav Sharma","guests":2,"roomType":"Deluxe Garden View"}'

# Check out from your PMS (settles folio total, stops new orders)
curl -X POST https://atithi-voice-concierge.vercel.app/api/v1/rooms/checkout \
  -H "Content-Type: application/json" -H "x-api-key: ak_your_hotel_key" \
  -d '{"room":"204"}'

# Full snapshot: rooms, orders, requests, wake-ups, checkouts, folios
curl https://atithi-voice-concierge.vercel.app/api/v1/state -H "x-api-key: ak_your_hotel_key"
```

Webhooks POST `{ event, property: { slug, name }, data, at }` to the hotel's configured URL. Events: `order.created` (`data.order`), `ticket.created` (`data.ticket`), `checkout.completed`, `room.checked_in`, `room.checked_out`.

### App API routes

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/public/turn` | room key | Guest voice/text turn: STT → agent → tools → TTS |
| `GET /api/public/room` | room key | Guest polling: stay + room-scoped state snapshot |
| `POST /api/auth/signup` · `login` · `demo` · `logout` | — / cookie | Tenant + session management |
| `GET /api/desk/state` · `PATCH /api/desk/orders/[code]` · `PATCH /api/desk/tickets/[code]` | session | Live queue + status updates |
| `GET/PATCH /api/admin/property` · `GET/POST /api/admin/rooms` · `POST /api/admin/rooms/bulk` · `PATCH/DELETE /api/admin/rooms/[id]` | owner | Hotel profile & rooms (check-in/out/rotate-key actions) |
| `GET/POST /api/admin/menu` · `PATCH/DELETE /api/admin/menu/[id]` | owner | Menu editing |
| `GET/POST /api/admin/staff` · `DELETE /api/admin/staff/[id]` | owner | Staff accounts |
| `GET/POST /api/admin/integrations` | owner | API key rotation, webhook URL |
| `GET /api/qr?text=…` | public | Branded SVG QR codes for room signage |
| `GET /api/health` | public | Key + database status |

---

## Run it locally

**Prerequisites:** Node.js 20+ (tested on 22), a **Postgres database** (Neon free tier works — the repo's Vercel project uses Neon), and a **Sarvam API key** from [indus.sarvam.ai/key-management](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/ranawatharsh/saravamhack.git
cd saravamhack
npm install

# 1) configure environment (never committed)
cp .env.example .env
# edit .env:
#   SARVAM_API_KEY=sk_...
#   DATABASE_URL=postgresql://user:pass@host/db?sslmode=require

# 2) run
npm run dev        # http://localhost:3000
```

Tables are created automatically and the demo hotel is seeded on the first request (watch `/api/health` → `"database": "connected"`).

Production build: `npm run build && npm run start`.

**Deploy to Vercel:** import the repo, add `SARVAM_API_KEY` and `DATABASE_URL` (or install Neon Postgres from the Vercel Marketplace and connect it to the project), then deploy. No other services are required.

### Environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `SARVAM_API_KEY` | yes | Sarvam AI subscription key. Server-only. |
| `DATABASE_URL` | yes | Postgres connection string (Neon, Supabase, RDS… any Postgres). |
| `SARVAM_CHAT_MODEL` | no | Override the agent model (defaults to `sarvam-105b-conversations`). |

---

## Project structure

```
app/
  page.tsx                    landing page (product, pricing, integrations)
  login/page.tsx, signup/     auth pages
  onboarding/page.tsx         guided hotel setup (owner)
  admin/                      layout (owner guard) + overview, rooms, menu, info, staff, integrations
  desk/page.tsx               front desk dashboard (staff or owner)
  r/[slug]/[room]/page.tsx    guest portal (validates room key; handles invalid/vacant states)
  demo/page.tsx, demo.mp4     the short demo clip page
  api/public/turn, room       guest turn + polling (room-key auth)
  api/auth/*                  signup, login, demo login, logout
  api/desk/*                  live state + status updates (session auth)
  api/admin/*                 property, rooms (+bulk, [id]), menu (+[id]), staff (+[id]), integrations (owner auth)
  api/v1/*                    PMS API: rooms, rooms/checkin, rooms/checkout, state (x-api-key auth)
  api/qr, api/health          QR SVG + status
  globals.css                 full design system (ivory · emerald · brass) + landing/auth/admin styles
components/
  GuestPortal.tsx             guest voice engine: call mode, STT/TTS round-trip, polling
  GuestView.tsx               voice stage, conversation, stay card, menu-driven prompts, activity
  DeskClient.tsx, StaffView.tsx   live front-desk dashboard with 4s polling + optimistic status updates
  Icons.tsx                   hand-drawn stroke icon set
  admin/                      AdminShell, LoginForm, SignupForm, OnboardingClient, RoomsClient, MenuClient,
                              StaffClient, IntegrationsClient, HotelProfileForm
lib/
  db.ts, seed.ts              pooled Postgres client, schema DDL, race-safe demo seed, starter menu/facts
  auth.ts, password.ts        scrypt hashing, hashed session tokens, HttpOnly cookies, auth context
  repo.ts                     tenant-scoped data access: properties, rooms, menu, folio, orders, tickets, snapshots
  tools.ts, agent.ts          DB-backed tool executors + prompt building + Sarvam-105B tool loop
  sarvam.ts                   server-only Sarvam clients (Saaras, 105B, Bulbul, Mayura) + fallbacks
  api-auth.ts                 route guards (owner / user / api key)
  webhook.ts                  outbound webhook delivery
  hotel.ts, types.ts, format.ts, language.ts, state.ts, server-origin.ts
public/                       demo-full.mp4 (2-min walkthrough) + demo-full-poster.jpg, demo.mp4 (13s clip) + demo-poster.jpg, og.jpg
scripts/
  smoke.mjs                   Sarvam API smoke test (no DB needed)
  e2e.mjs                     full API + product suite (61 checks): signup → admin → guest turns → desk → PMS → webhook → cleanup
  menu-guard-test.mjs         off-menu exception guard on a throwaway hotel (3 cases)
  ui-test.mjs                 Playwright browser suite (25 checks) with fake microphone
  make-guest-audio.mjs        generates the fake-mic guest WAV via Bulbul
  make-final-narration.mjs    generates the 2-minute walkthrough voiceover with Bulbul v4 Flash
  record-final-demo.mjs       records the live app and mixes voiceover + guest + live reply + captions into public/demo-full.mp4
  verify-live.mjs             read-only verification of the deployed production app
docs/                         README screenshots
TESTING.md                    Checkpoint 3 usability kit + first-run fixes
SUBMISSION.md                 Checkpoint 2 write-up
FINAL_SUBMISSION.md           Final submission copy-paste answers + pre-submit checklist
```

## Testing

```bash
npm run typecheck        # TypeScript strict
npm run smoke            # live Sarvam APIs: Bulbul (en+hi), Saaras round-trip, 105B tool call, Mayura
npm run test:e2e         # full API suite (needs the app running; BASE_URL to target prod; creates + deletes a throwaway hotel)
npm run test:menu-guard  # off-menu requests: apologise + alternative + no order/charge (throwaway hotel)
npm run test:ui          # Playwright: landing, demo guest portal, login/demo desk, admin pages, QR, fake-mic voice call, desk queue, mobile overflow
npm run verify:live      # read-only checks against https://atithi-voice-concierge.vercel.app
```

Latest results against **production**: `test:e2e` **61/61**, `test:menu-guard` **3/3**, `test:ui` **25/25** with 0 console errors, `verify:live` all passed.

The **2-minute walkthrough** (`public/demo-full.mp4`, 2:25, 1080p, voiceover by Bulbul v4 Flash + captions) was recorded live on the production app: landing → Room 204 voice call (real Saaras → 105B tools → Bulbul) → order card + folio → front-desk queue with status changes → admin rooms/QR, menu, hotel facts → PMS API & webhooks → closing. The **13.6 s short clip** (`public/demo.mp4`) shows the voice turn + desk hand-off on the earlier single-screen layout. Both play from `/demo`; the recording scripts are `scripts/make-final-narration.mjs` + `scripts/record-final-demo.mjs`.

## Honest limitations & roadmap

- **Payments:** express checkout settles the folio and records the checkout; no payment gateway (Razorpay/Stripe) is wired yet. Real folios are seeded/tracked in our DB — a production rollout should sync with the hotel's PMS as the source of truth.
- **PMS integration** is an inbound REST API + outbound webhooks with one API key per property; pre-built connectors for Opera/eZee/IDS/Hotelogix are not included.
- **Accounts:** email + password only — no email verification, password reset, 2FA, or SSO yet. Sessions don't rotate on password change.
- **Multi-property groups:** each owner account manages one property; a group/chain dashboard is not built yet.
- **Voice:** turn-based call mode (auto re-listen after each reply; tap to interrupt). Always-on streaming / voice barge-in needs realtime streaming STT+TTS.
- **Simulated bits:** checkout email is a confirmation message (no email provider); demo hotel data is fictional; webhooks have no retry queue; no rate limiting on public endpoints.
- **Next:** Razorpay checkout + real folio sync, WhatsApp/phone channels on the same brain, group dashboard, 2FA + password reset, streaming voice, deeper PMS connectors.

## Hackathon

- **Event:** Sarvam Year-End Hackathon (Dec 25–30, 2026) · [event page](https://sarvam-year-end-hackathon.vercel.app/)
- **Track:** Stop Procrastinating — an agent that gets everyday tasks done for you.
- **Checkpoint 2 ("It's Alive!") write-up:** [`SUBMISSION.md`](SUBMISSION.md)
- **Checkpoint 3 (usability test) kit:** [`TESTING.md`](TESTING.md)
- **v2 (Dec 28):** evolved from the single-hotel hackathon demo into a multi-tenant product — Postgres + Neon, accounts & sessions, hotel onboarding, admin (rooms/QR/menu/facts/staff), tenant-scoped agent tools, live desk, PMS API + webhooks, landing page.
- **Final submission (Dec 29):** 2-minute walkthrough recorded on production, `FINAL_SUBMISSION.md` with ready answers, test accounts and a private-window link checklist.
