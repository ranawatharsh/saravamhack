# Testing kit — Checkpoint 3 ("Hand it to someone who has never seen it")

**Due:** Dec 27, 11:59 PM IST · **Submit at:** https://tally.so/r/X5qPvY

The brief: hand the live link to someone who has never seen Atithi. **Don't explain anything** — watch what they do. The spot where they get stuck is the best thing you can fix today.

**Guest demo link to share:** https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo
**Hotel side (for the follow-up demo):** https://atithi-voice-concierge.vercel.app/login → "Enter the demo front desk"

---

## 1. Message to send a friend (copy-paste)

> Hey! I built a little voice concierge for hotels for a hackathon. Can you try it for 2 minutes on your phone or laptop? Just open this and use it like a guest would — don't read anything first:
> https://atithi-voice-concierge.vercel.app/r/aranya/204?k=aranya-204-demo
>
> Also, could you screen-record yourself trying it (only the screen is fine, ~30 seconds) and send me the clip? I'd love to see where you get stuck or what surprises you. Are you okay with me sharing the clip with the hackathon organisers? No names needed.

**Tips that raise the chance of a useful test**

- Send it to someone comfortable with phones/browsers but **not** someone you've already walked through the demo with. 2–4 friends is plenty; one is enough for the checkpoint.
- **Do not** say "tap the mic and ask for a sandwich" or "ask for something off the menu". The page itself now says "First time here?" and lists the three steps — whether they read it is exactly the signal.
- Ask them to **screen-record**. iPhone/Android: screen recorder in Control Center / quick settings (enable mic if possible). Laptop: Win+G (Xbox Game Bar) / QuickTime / Loom. It has to capture taps, not their face.
- **Ask permission before they record** (the brief requires it) and tell them filming only the screen or their hands is fine.

## 2. Questions to ask afterwards (keep it light)

1. Could you use it without my help? What did you think it would do when you opened it?
2. Where did you get stuck, hesitate, or get confused? What surprised you (good or bad)?
3. Did the voice reply play? Did the front desk show your request? What did you expect to happen after checkout?

## 3. Checkpoint 3 form — answer template

Fill the blanks from the test (no names needed):

- **Who tried it:** e.g. "A friend who has never seen the project — uses a phone daily, not technical."
- **Could they use it without help?** e.g. "Yes — within ~15 seconds they tapped the mic and completed an order" or "Mostly — they used the suggestion chips but didn't notice the call stays open until End call."
- **Where they got stuck / what surprised them:** one or two concrete observations (e.g. opened inside WhatsApp's in-app browser and the mic was blocked; tapped the orb then waited; surprised that a Hindi request got a Hindi voice reply; surprised that asking for something not on the menu got a polite apology + closest alternative, with no wrong order or charge).
- **One thing you fixed (or will fix) because of it:** the single change you're making from that observation — be specific.
- **Recording link:** a YouTube **unlisted** / Google Drive ("anyone with the link can view") / Streamable link to their screen recording.

## 4. What was fixed before sharing (and what v2 added)

| First-run friction | What changed |
| --- | --- |
| New visitors don't know what to do | Dismissible **"First time here?"** strip with 3 numbered steps, shown only on the very first visit of a room's guest portal |
| Tapping the mic before every sentence felt like a walkie-talkie | **Call mode** — one tap starts a call; microphones auto-reopen after each reply; a coral **"On call · 00:12"** timer + **End call** button; tapping the orb interrupts Atithi; ~7 s of silence pauses quietly ("Still on the call") instead of erroring |
| Links opened inside WhatsApp/Instagram block the mic | Mic error tells the guest to tap ⋯ → "Open in browser", or type instead |
| Real speakers pause mid-sentence | Silence auto-stop set to ~1.3 s; manual tap finishes the turn; max 12 s recording |
| iOS Safari starts Web Audio suspended after a permission prompt | `audioContext.resume()` added |
| Off-menu requests (tester's favourite moment) | Atithi apologises, names the unavailable item, offers a specific in-menu item with price — never invents a dish/price, never orders, never charges. Locked by `npm run test:menu-guard` (3 live cases) |
| Testers have no easy way to report problems | Every hotel footer / landing page has **"Testing this? Tell us what got you stuck"** (pre-filled email) |
| Shared links had no preview | 1200×630 share image (`/og.jpg`) + Open Graph/Twitter metadata |
| "How would a real hotel actually use this?" (v2, Dec 28) | Multi-tenant accounts (signup/login/sessions), onboarding wizard, **admin panel** for rooms + printable QR codes, menu editor, hotel-facts editor, staff logins, **PMS check-in/out API + webhooks**, and a live authenticated front desk |

Verified locally and on the deployed URL: `npm run test:ui` (25 checks incl. fake-mic voice call → order → desk queue, guest order-card note + kitchen note box, zero console errors) and `npm run verify:live`.

> **Tester-driven fix (Dec 28):** a Hinglish test ("two chai and a sandwich, less spicy") surfaced that the note appeared in the voice reply but not on the order card. Fixed: notes now render as an amber **"Note for the kitchen: …"** pill on the guest's order card, and the front-desk queue shows a highlighted **Kitchen note** box. Covered by e2e + UI tests.

## 5. Known limitations testers may notice (not bugs)

- This is the demo hotel **Aranya Beach Resort, Room 204** (Aarav Sharma). Menus, folios and confirmation emails are simulated; no real payment is taken.
- Voice needs mic permission; typing and the "Try saying" chips always work as a fallback. If you open the link in WhatsApp/Instagram, use ⋯ → Open in browser for the mic.
- After a guest completes express checkout, further orders for that room are politely declined by design (a real hotel would check in the next guest or via the admin/PMS).
- In the single-hotel demo a tester may try the **Front Desk** button on `/login` to watch requests land live.
- 11 Indian languages + English are supported for speech; other languages fall back to English.
- Call mode is turn-based inside a live call: interrupting Atithi mid-sentence is a tap on the orb (no always-on streaming or voice-only barge-in yet).
