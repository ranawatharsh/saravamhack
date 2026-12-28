import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@/components/Icons";
import { getDemoRoomLink } from "@/lib/repo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Atithi — AI voice concierge for hotels & resorts",
  description:
    "Atithi answers the in-room tablet in 11 Indian languages, takes real action — room service, housekeeping, checkout — and keeps your front desk in the loop. Built with Sarvam AI.",
};

const FEATURES: Array<{ icon: "utensils" | "door" | "sparkles" | "wrench" | "bell" | "globe"; title: string; body: string }> = [
  {
    icon: "utensils",
    title: "Room service, by voice",
    body: "“Send a veg club sandwich and two masala chais.” Atithi matches your menu, places the order, charges the folio and tells the guest the total and ETA.",
  },
  {
    icon: "sparkles",
    title: "Housekeeping & maintenance",
    body: "Extra towels, a leaking tap, the AC not cooling — the right team gets a ticket with the room, the request and an ETA. Urgent issues are flagged.",
  },
  {
    icon: "door",
    title: "Express checkout with a safety net",
    body: "Atithi reads the bill, asks for explicit confirmation, then settles the folio and emails the receipt. It never checks a guest out on its own.",
  },
  {
    icon: "wrench",
    title: "Grounded in your hotel's facts",
    body: "WiFi, breakfast, pool, spa, late checkout — Atithi answers only from the facts you write. Anything it doesn't know is escalated to your team.",
  },
  {
    icon: "bell",
    title: "A live front desk queue",
    body: "Every order, request, taxi, wake-up call and checkout lands on one dashboard. Update a status and the guest's tablet reflects it within seconds.",
  },
  {
    icon: "globe",
    title: "11 Indian languages + English",
    body: "Guests speak Hindi, English, Hinglish, Tamil, Telugu, Bengali and more. Atithi replies in the same language and script — and translates notes for your staff.",
  },
];

const STEPS = [
  { n: "1", title: "Guest speaks", body: "One tap starts a call on the in-room tablet or QR-opened phone. Saaras v4 transcribes the request and detects the language." },
  { n: "2", title: "Atithi acts", body: "Sarvam-105B calls the right tools — place the order, charge the folio, dispatch housekeeping, fetch the bill, settle checkout." },
  { n: "3", title: "Atithi replies", body: "Bulbul v4 Flash answers in a natural voice, in the guest's own language, in a few seconds." },
  { n: "4", title: "Your team sees it", body: "The front desk queue updates live. Orders flow to your kitchen, requests to your staff, events to your PMS via webhooks." },
];

export default async function LandingPage() {
  const demo = await getDemoRoomLink();

  return (
    <div className="landing">
      <div className="bg-decor" aria-hidden="true" />

      <header className="landing-nav">
        <div className="wrap landing-nav-inner">
          <Link href="/" className="brand brand-link">
            <span className="brand-mark" aria-hidden="true">
              अ
            </span>
            <span className="brand-copy">
              <strong>Atithi</strong>
              <span>AI voice concierge for hotels</span>
            </span>
          </Link>
          <nav className="landing-links" aria-label="Sections">
            <a href="#product">Product</a>
            <a href="#how">How it works</a>
            <a href="#integrations">Integrations</a>
            <a href="#pricing">Pricing</a>
            <Link href="/demo">Demo video</Link>
          </nav>
          <div className="landing-nav-cta">
            <Link href="/login" className="ghost-btn">
              Hotel login
            </Link>
            <a href={demo.href} className="btn-primary btn-sm">
              Try guest demo
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="landing-hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                24/7 voice concierge · Built with Sarvam AI
              </div>
              <h1 className="landing-title">
                Every guest request, <em>handled in one call.</em>
              </h1>
              <p className="landing-sub">
                Atithi lives on the in-room tablet and answers in 11 Indian languages. It takes real action — room service, housekeeping,
                checkout — and keeps your front desk in the loop. No app for guests. No new PMS for you.
              </p>
              <div className="landing-ctas">
                <a href={demo.href} className="btn-primary btn-lg">
                  Try the live guest demo <Icon name="arrow-right" size={16} />
                </a>
                <Link href="/login" className="btn-ghost btn-lg">
                  Hotel login
                </Link>
                <Link href="/demo" className="link-plain">
                  <Icon name="play" size={13} /> Watch the 13s clip
                </Link>
              </div>
              <div className="landing-proof">
                <span>
                  <Icon name="check" size={14} /> Live in ~5 minutes
                </span>
                <span>
                  <Icon name="check" size={14} /> Works with your PMS
                </span>
                <span>
                  <Icon name="check" size={14} /> Hindi, English, Hinglish + 9 more
                </span>
              </div>
            </div>

            <div className="hero-shot-wrap">
              <Link href="/demo" className="hero-shot card" aria-label="Watch the Atithi demo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/demo-poster.jpg" alt="Atithi demo — guest speaks, order lands on the front desk" />
                <span className="hero-play" aria-hidden="true">
                  <Icon name="play" size={22} />
                </span>
              </Link>
              <div className="hero-shot-caption">
                <span className="live-pill">
                  <i aria-hidden="true" /> Live demo
                </span>
                Guest speaks → order placed → front desk marks it Preparing
              </div>
            </div>
          </div>
        </section>

        <div className="stack-strip">
          <div className="wrap">
            <span>
              <b>Saaras v4</b> speech to text
            </span>
            <i>→</i>
            <span>
              <b>Sarvam-105B</b> agent with tools
            </span>
            <i>→</i>
            <span>
              <b>Bulbul v4 Flash</b> natural voice
            </span>
            <i>+</i>
            <span>
              <b>Mayura</b> translation for staff
            </span>
          </div>
        </div>

        {/* Problem */}
        <section className="landing-section">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                The problem
              </div>
              <h2 className="section-title">
                The front desk is still <em>a phone line and a paper pad.</em>
              </h2>
              <p className="section-sub">
                Guests call for a sandwich, fresh towels, the WiFi password or their bill. Staff juggle those calls while checking people in.
                Orders get misheard. Requests vanish between shifts. Guests who speak another language struggle to be understood.
              </p>
            </div>
            <div className="problem-grid">
              <div className="problem-card">
                <span className="problem-ic">
                  <Icon name="phone" size={18} />
                </span>
                <b>Missed &amp; misheard requests</b>
                <p>One person can&apos;t be at the desk, on the phone and on WhatsApp during check-in hour. Orders and complaints slip.</p>
              </div>
              <div className="problem-card">
                <span className="problem-ic">
                  <Icon name="globe" size={18} />
                </span>
                <b>Language barriers</b>
                <p>India travels in many languages. A Tamil-speaking guest and a Hindi-speaking desk often settle for broken English.</p>
              </div>
              <div className="problem-card">
                <span className="problem-ic">
                  <Icon name="receipt" size={18} />
                </span>
                <b>Lost upsell &amp; slow checkout</b>
                <p>Room service, late checkout and airport transfers are friction — so guests skip them and the lobby queues at 11 AM.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Product */}
        <section className="landing-section alt" id="product">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                The product
              </div>
              <h2 className="section-title">
                Not a chatbot. <em>A concierge that gets things done.</em>
              </h2>
              <p className="section-sub">
                Nine tools behind one voice: room service, folio, express checkout, housekeeping, maintenance, late checkout, wake-up calls,
                taxis and escalation to your team.
              </p>
            </div>
            <div className="feature-grid">
              {FEATURES.map((f) => (
                <div className="feature-card" key={f.title}>
                  <span className="feature-ic">
                    <Icon name={f.icon} size={18} />
                  </span>
                  <b>{f.title}</b>
                  <p>{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="landing-section" id="how">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                How it works
              </div>
              <h2 className="section-title">
                One tap. <em>Four steps. A few seconds.</em>
              </h2>
            </div>
            <div className="how-grid">
              {STEPS.map((s) => (
                <div className="how-card" key={s.n}>
                  <span className="how-n">{s.n}</span>
                  <b>{s.title}</b>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Integrations */}
        <section className="landing-section alt" id="integrations">
          <div className="wrap integrations-grid">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                For your hotel
              </div>
              <h2 className="section-title">
                Drops into how you <em>already run the place.</em>
              </h2>
              <p className="section-sub">
                Every room gets a private link and a printable QR code. Your PMS checks guests in and out with one API call, and Atithi pushes
                orders, requests and checkouts to your webhook. Owners manage menu, policies, rooms and staff from one admin panel.
              </p>
              <ul className="check-list">
                <li>
                  <Icon name="check" size={15} /> <span><b>Rooms & QR codes</b> — check in a guest, print the QR, rotate a link any time.</span>
                </li>
                <li>
                  <Icon name="check" size={15} /> <span><b>Menu editor</b> — prices, prep times, veg/non-veg and availability in real time.</span>
                </li>
                <li>
                  <Icon name="check" size={15} /> <span><b>Hotel facts editor</b> — the only source Atithi answers policy questions from.</span>
                </li>
                <li>
                  <Icon name="check" size={15} /> <span><b>PMS API + webhooks</b> — check-in, checkout, full state, and outbound events.</span>
                </li>
                <li>
                  <Icon name="check" size={15} /> <span><b>Staff logins</b> — front desk sees the live queue; owners manage the hotel.</span>
                </li>
              </ul>
              <div className="landing-ctas" style={{ marginTop: 22 }}>
                <Link href="/signup" className="btn-primary">
                  Create your hotel account <Icon name="arrow-right" size={15} />
                </Link>
                <Link href="/login" className="btn-ghost">
                  See the demo front desk
                </Link>
              </div>
            </div>
            <div className="integration-demo card">
              <div className="integration-demo-head">
                <span className="http-method post">POST</span>
                <code>/api/v1/rooms/checkin</code>
              </div>
              <pre className="code-block">
                <code>{`curl -X POST https://your-hotel.example/api/v1/rooms/checkin \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ak_your_hotel_key" \\
  -d '{
    "room": "204",
    "guestName": "Aarav Sharma",
    "guests": 2,
    "roomType": "Deluxe Garden View"
  }'

→ 201 {
  "ok": true,
  "guestUrl": "/r/your-hotel/204?k=…",
  "stay": { "propertyName": "…", "checkOut": "30 Dec", … }
}`}</code>
              </pre>
              <div className="integration-demo-foot">
                <span>
                  <Icon name="bell" size={14} /> Webhooks: <code>order.created</code>, <code>ticket.created</code>, <code>checkout.completed</code>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="landing-section" id="pricing">
          <div className="wrap">
            <div className="section-head">
              <div className="eyebrow">
                <span className="eyebrow-line" aria-hidden="true" />
                Pricing
              </div>
              <h2 className="section-title">
                Priced per room. <em>Cheaper than one night shift.</em>
              </h2>
              <p className="section-sub">Start with a free pilot at one property. No setup fee, cancel any time.</p>
            </div>
            <div className="price-grid">
              <div className="price-card">
                <div className="card-eyebrow">Pilot</div>
                <div className="price-amount">
                  ₹0 <span>for 14 days</span>
                </div>
                <p>One property, every feature — voice concierge, front desk queue, QR codes and PMS API.</p>
                <ul className="check-list compact">
                  <li>
                    <Icon name="check" size={14} /> Up to 10 rooms
                  </li>
                  <li>
                    <Icon name="check" size={14} /> Hindi, English + 9 Indian languages
                  </li>
                  <li>
                    <Icon name="check" size={14} /> Guided setup on a call
                  </li>
                </ul>
                <Link href="/signup" className="btn-ghost btn-block">
                  Start free pilot
                </Link>
              </div>
              <div className="price-card featured">
                <div className="card-eyebrow">Standard</div>
                <div className="price-amount">
                  ₹1,499 <span>/ room / month</span>
                </div>
                <p>For independent hotels and resorts that want every guest request handled, 24/7.</p>
                <ul className="check-list compact">
                  <li>
                    <Icon name="check" size={14} /> Unlimited rooms and staff logins
                  </li>
                  <li>
                    <Icon name="check" size={14} /> Room service, folio, checkout &amp; tickets
                  </li>
                  <li>
                    <Icon name="check" size={14} /> PMS API, webhooks &amp; QR kit
                  </li>
                </ul>
                <Link href="/signup" className="btn-light btn-block">
                  Create your hotel account
                </Link>
              </div>
              <div className="price-card">
                <div className="card-eyebrow">Groups</div>
                <div className="price-amount">
                  Custom <span>multi-property</span>
                </div>
                <p>For chains and management companies rolling Atithi out across several properties.</p>
                <ul className="check-list compact">
                  <li>
                    <Icon name="check" size={14} /> Multi-property dashboard
                  </li>
                  <li>
                    <Icon name="check" size={14} /> Custom PMS / POS integration
                  </li>
                  <li>
                    <Icon name="check" size={14} /> Priority support &amp; SLAs
                  </li>
                </ul>
                <a href="mailto:ranawatharsh06@gmail.com?subject=Atithi%20for%20our%20group" className="btn-ghost btn-block">
                  Talk to us
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="landing-cta">
          <div className="wrap landing-cta-inner">
            <div>
              <h2 className="section-title">Give your guests a concierge who never puts them on hold.</h2>
              <p className="section-sub" style={{ marginBottom: 0 }}>
                Try the live guest demo for Room 204 — or create your hotel account and add your first room in under five minutes.
              </p>
            </div>
            <div className="landing-cta-buttons">
              <a href={demo.href} className="btn-primary btn-lg">
                Try guest demo <Icon name="arrow-right" size={16} />
              </a>
              <Link href="/signup" className="btn-light btn-lg">
                Start free pilot
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="wrap landing-footer-inner">
          <div className="footer-brand">
            <span className="footer-mark" aria-hidden="true">
              अ
            </span>
            Atithi · AI voice concierge for hotels &amp; resorts
          </div>
          <div className="landing-footer-links">
            <a href={demo.href}>Guest demo</a>
            <Link href="/login">Hotel login</Link>
            <Link href="/signup">Create account</Link>
            <Link href="/demo">Demo video</Link>
            <a href="mailto:ranawatharsh06@gmail.com?subject=Atithi%20feedback&body=What%20I%20tried%3A%0AWhere%20I%20got%20stuck%3A%0A">Testing this? Tell us what got you stuck</a>
          </div>
          <div className="landing-footer-note">
            Demo property: Aranya Beach Resort, Goa · Powered by Sarvam AI — Saaras v4 · Sarvam-105B · Bulbul v4 Flash · Mayura · Built for
            the Sarvam Year-End Hackathon.
          </div>
        </div>
      </footer>
    </div>
  );
}
