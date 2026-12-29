# Final submission — Sarvam Year-End Hackathon

**Form:** https://tally.so/r/GeLR4p · **Deadline:** Dec 29, 11:59 PM IST
Everything below is ready to copy-paste into the form. Open every link in a private window before submitting.

---

## Team

**One submission per team. Add every member's name and email (edit if you have teammates).**

| Name | Email |
| --- | --- |
| Harsh Ranawat (solo) | ranawatharsh06@gmail.com |

*(Confirm the spelling of your name and add any teammates who registered on Luma with the same team name.)*

---

## Project

**Project name:** Atithi — Multi-tenant AI voice concierge for hotels & resorts

**Track (pick one):** **Stop Procrastinating (Resolution 05)** — *"Build an agent that gets everyday tasks done for you."*
Atithi gets a hotel guest's everyday errands done in one spoken sentence — room service, housekeeping, maintenance, bill, checkout, taxis, wake-ups — and keeps the front desk in the loop.

**Short description (one-liner):**
A 24/7 multilingual voice concierge for hotels: guests scan their room's QR, tap once and speak; Atithi places room-service orders, charges the folio, dispatches housekeeping/engineering, settles bills with confirmed express checkout and streams every request to a live front-desk dashboard. Hotels get a self-serve admin panel, printable QR codes and a PMS API + webhooks.

**Longer description (problem, solution, what's built):**
Hotel front desks still run on a phone line and a paper pad: orders get misheard, requests get lost between shifts, non-local guests struggle to be understood, and staff juggle calls while checking people in.

Atithi turns each room into a voice concierge. A guest scans the room's private QR link, taps the orb once to start a call, and speaks in any of 11 Indian languages or English (code-mixed Hinglish works too). Atithi takes real action through nine database-backed tools — room-service ordering priced from the hotel's own menu, folio charges, housekeeping/maintenance tickets, late-checkout rules (free until 2 PM, fee + approval after), wake-up calls, taxi requests, bill + two-step express checkout, and escalation to the front desk when it doesn't know something. It replies in a natural voice in the guest's own language, and every request lands on an authenticated front-desk dashboard in real time.

It is a multi-tenant product, not a single-hotel demo: hotel signup/login with hashed sessions and owner/staff roles, guided onboarding, an admin panel for rooms + printable QR codes (check-in/out, key rotation), menu editor (price, prep time, veg, availability), hotel-facts editor, staff accounts, and an integrations page with a PMS REST API (`/api/v1/rooms`, `/rooms/checkin`, `/rooms/checkout`, `/state`, `x-api-key`) and outbound webhooks (`order.created`, `ticket.created`, `checkout.completed`, `room.checked_in`, `room.checked_out`). Data lives in Neon Postgres with per-property isolation.

**Sarvam AI products used (4):**
- **Saaras v4** (`saaras:v4`, `POST /speech-to-text`) — transcribes guest voice, auto-detects language.
- **Sarvam-105B conversations** (`sarvam-105b-conversations`, fallback `sarvam-105b`, `POST /v2/chat/completions`) — the concierge brain: grounded hotel prompt, tool-calling loop, replies in the guest's language and script.
- **Bulbul v4 Flash** (`bulbul:v4-flash`, `POST /text-to-speech`) — speaks every reply (MP3, script-based language); also voiced the walkthrough narration.
- **Mayura** (`mayura:v1`, `POST /translate`) — English translations of Indic-script guest notes for hotel staff.

**What's verified on the live deployment:** API e2e suite 61/61 (signup → admin → guest orders/Hindi/off-menu → webhooks → desk statuses → PMS check-in/out → role isolation → cleanup), off-menu guard 3/3, browser UI suite 25/25 with zero console errors (including a real fake-mic voice call → order → front-desk queue on production), plus read-only live checks.

**Traction so far:** tested by friends and another builder for the hackathon's usability checkpoint; one tester's Hinglish order ("two chai and a sandwich, less spicy") ran in ~3 seconds and surfaced a UX gap (the note wasn't on the order card) — fixed the same day: notes now show as a "Note for the kitchen" pill on the guest's order card and as a highlighted "Kitchen note" box on the front-desk queue.

---

## Demo video (~2 minutes)

**Watch:** https://atithi-voice-concierge.vercel.app/demo
**Direct MP4:** https://atithi-voice-concierge.vercel.app/demo-full.mp4
**Length:** 2 min 25 s · 1080p · voiceover + burned-in captions.
**What it covers:** the problem → Atithi on Room 204 taking a live voice order (Saaras → 105B tools → Bulbul) → order card and folio → the front desk queue with status changes → admin rooms/QR, menu and facts editors → PMS API/webhooks → closing. The guest voice, Atithi's reply and the dashboard updates are recorded live on the production deployment. (A 13.6 s short clip is also on the same page.)

---

## GitHub repo

https://github.com/ranawatharsh/saravamhack

- Public, contains README with **what it does**, **how to run** (env vars, Postgres/Neon, scripts), architecture, API routes, which Sarvam products are used and where, tests, and honest limitations.
- **No real API keys or passwords in the code:** `SARVAM_API_KEY` and `DATABASE_URL` live only in environment variables (`.env*` are git-ignored; `.env.example` shows the required names). The repo contains only the intentionally public demo credentials for the seeded fictional demo hotel (`owner@aranya.demo` / `atithi-demo`, `desk@aranya.demo` / `atithi-desk`) and its demo PMS API key `ak_aranya_demo_key` so judges can try the live demo.

## Live link + test accounts

**Live app:** https://atithi-voice-concierge.vercel.app

| What | Link / credentials |
| --- | --- |
| Guest demo — Room 204 (no login needed) | https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo |
| Hotel login page | https://atithi-voice-concierge.vercel.app/login |
| One-click demo front desk | On `/login`, click **"Enter the demo front desk"** |
| Owner test account (front desk + admin) | `owner@aranya.demo` / `atithi-demo` |
| Staff test account (front desk only) | `desk@aranya.demo` / `atithi-desk` |
| Demo walkthrough video | https://atithi-voice-concierge.vercel.app/demo |
| Demo hotel PMS API key (read-only demo) | `ak_aranya_demo_key` |

**Try it in 60 seconds:** open the guest demo → tap the orb → say "Bring me a veg club sandwich and two masala chais, less spicy" → then open `/login` → "Enter the demo front desk" to see the order and kitchen note land in the live queue.

---

## Pre-submit checklist (do these before hitting submit)

- [ ] Open every link below in a **private/incognito window** (should never ask for access):
  - [ ] https://atithi-voice-concierge.vercel.app
  - [ ] https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo (tap a suggestion chip or the mic once)
  - [ ] https://atithi-voice-concierge.vercel.app/login → "Enter the demo front desk"
  - [ ] https://atithi-voice-concierge.vercel.app/demo (2-min video plays with sound)
  - [ ] https://atithi-voice-concierge.vercel.app/demo-full.mp4 (downloads/plays)
  - [ ] https://github.com/ranawatharsh/saravamhack (public repo + README renders)
- [ ] Confirm team name/email on the form (currently Harsh Ranawat — ranawatharsh06@gmail.com, solo).
- [ ] Select track: **Stop Procrastinating** (Resolution 05).
- [ ] Paste the description above (short + longer version).
- [ ] Paste demo video, repo and live links (+ test accounts).
- [ ] Submit at **https://tally.so/r/GeLR4p** — don't wait for the last hour. Deadline **Dec 29, 11:59 PM IST**.
