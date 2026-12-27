# Testing kit — Checkpoint 3 ("Hand it to someone who has never seen it")

**Due:** Today (Dec 27), 11:59 PM IST · **Submit at:** https://tally.so/r/X5qPvY

The brief: hand the live link to someone who has never seen Atithi. **Don't explain anything** — watch what they do. The spot where they get stuck is the best thing to fix today.

**Live link to share:** https://atithi-voice-concierge.vercel.app

---

## 1. Message to send a friend (copy-paste)

> Hey! I built a little voice concierge for hotels for a hackathon. Can you try it for 2 minutes on your phone or laptop? Just open this and use it like a guest would — don't read anything first:
> https://atithi-voice-concierge.vercel.app
>
> Also, could you screen-record yourself trying it (only the screen is fine, ~30 seconds) and send me the clip? I'd love to see where you get stuck or what surprises you. Are you okay with me sharing the clip with the hackathon organisers? No names needed.

**Tips that raise the chance of a useful test**

- Send it to someone comfortable with phones/browsers but **not** someone you've already walked through the demo with. 2–4 friends is plenty; one is enough for the checkpoint.
- **Do not** say "tap the mic and ask for a sandwich" or "check the Front Desk tab". The page itself now says "First time here?" and lists the three steps — whether they read it is exactly the signal.
- Ask them to **screen-record**. iPhone/Android: screen recorder in the quick settings / Control Center (enable mic if possible). Laptop: Win+Shift+S or Loom / Xbox Game Bar (Win+G) / QuickTime. It has to capture taps, not their face.
- **Ask permission before they record** (the brief requires it) and tell them filming only the screen or their hands is fine.

## 2. Questions to ask afterwards (keep it light)

1. Could you use it without my help? What did you think it would do when you opened it?
2. Where did you get stuck, hesitate, or get confused? What surprised you (good or bad)?
3. Did the voice reply play? Did the Front Desk tab show your request? What did you expect to happen after checkout?

## 3. Checkpoint 3 form — answer template

Fill the blanks from the test (no names needed):

- **Who tried it:** e.g. "A friend who has never seen the project — uses a phone daily, not technical" / "A cousin, on an Android phone over WhatsApp".
- **Could they use it without help?** e.g. "Yes — within ~15 seconds they tapped the mic / a suggestion and completed an order" OR "Mostly — they read the chips, placed an order, but didn't notice the Front Desk tab until I pointed at it."
- **Where they got stuck / what surprised them:** one or two concrete observations (e.g. opened inside WhatsApp's in-app browser and the mic was blocked; tapped the orb then waited without speaking; expected the order to appear on the same page; surprised that Hindi got a Hindi voice reply; checked out and then couldn't order again).
- **One thing you fixed (or will fix) because of it:** the single change you're making from that observation — be specific.
- **Recording link:** a YouTube **unlisted** / Google Drive ("anyone with the link can view") / Streamable link to their screen recording.

## 4. What was already fixed before sharing (from a first-run self-review)

| Potential first-run friction | What changed |
| --- | --- |
| New visitors don't know what to do or that there are two views | Dismissible **"First time here?"** strip with 3 numbered steps, shown only on the very first visit (including a shortcut that opens the Front Desk) |
| Tapping the mic before every sentence felt like a walkie-talkie, not a concierge | **Call mode** — one tap starts a call: Atithi auto-relistens after every reply, the stage shows an **"On call · 00:12"** timer and an **End call** button; tapping the orb interrupts Atithi to speak; ~7s of silence pauses quietly ("Still on the call") instead of erroring |
| Off-menu requests (tester's favourite moment): asking for something not on the menu | Atithi apologises, names what is unavailable and offers a specific in-menu alternative with its price — it never invents a dish/price, never orders and never silently substitutes. Prompt tightened around this and locked with `npm run test:menu-guard` (3 live cases: cold coffee + chicken burger, chocolate cake + veg biryani, pepperoni pizza) |
| After express checkout, orders are politely refused — testers would think the app broke | A **"Room 204 has completed express checkout — Start over"** banner appears with a one-tap reset |
| Links sent on WhatsApp/Instagram open in an in-app browser that blocks the mic | Mic-blocked error now tells them to tap ⋯ → "Open in browser", or type instead |
| Real speakers pause mid-sentence to think (the demo clip used a tighter pause) | Silence auto-stop relaxed to **~1.3s** (was 0.85s); max recording 12s; no-speech timeout 7s; tapping the orb still stops manually |
| iOS Safari can start the Web Audio context suspended | `audioContext.resume()` after mic permission is granted |
| Testers have no easy way to tell you what broke | Footer link **"Testing this? Tell us what got you stuck"** opens a pre-filled email |
| Shared links on WhatsApp showed no preview | Added a 1200×630 Open Graph / Twitter share image (`/og.jpg`) and metadata |

Everything above is verified by `npm run test:first-run` (onboarding visibility, checkout → Start over flow, Front Desk shortcut, mobile overflow = 0, no console errors) and `npm run test:call` (one tap starts a call; two voice orders placed in a single call without touching the orb again; silent-mic quiet pause keeps the call open with no error; tap resumes; typed message works on the call; tapping the orb mid-reply interrupts; End call removes the call UI and stops further turns) — and both were re-verified on the deployed URL.

## 5. Known limitations testers may notice (not bugs)

- Atithi is a demo for one fictional property (Aranya Beach Resort, Room 204); menus, folios and emails are simulated.
- The state is per-browser (`localStorage`): refreshing keeps your stay, **Reset** restores the seed, and another device starts fresh.
- Voice needs mic permission; typing and the "Try saying" chips always work as a fallback.
- Checkout blocks further orders for Room 204 by design — use **Start over** to run the demo again.
- 11 Indian languages + English are supported for speech; other languages fall back to English.
- Call mode is turn-based inside a live call: Atithi reopens the mic after each reply, so interrupting it mid-sentence is done by **tapping the orb** (there is no always-on streaming or voice-only barge-in yet). If a tester just stays quiet, the call pauses quietly after ~7s and waits for a tap or **End call**.
- Some testers may forget to press **End call** after they're done (the mic reopens after each reply) — note whether the coral "On call" pill and End call button made that obvious, or whether they expected the call to end by itself.
