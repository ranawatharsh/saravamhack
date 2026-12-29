import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Atithi — demo walkthrough",
  description:
    "Watch the 2-minute walkthrough of Atithi: the problem, the voice concierge in action on Room 204, the live front-desk queue, the hotel admin (rooms, QR codes, menu, facts) and the PMS integration API. Built with Sarvam AI.",
};

const CHAPTERS: Array<{ time: string; title: string; body: string }> = [
  {
    time: "0:00",
    title: "The problem",
    body: "Hotel front desks run on phone calls — orders get misheard, requests vanish between shifts, and guests who speak another language struggle to be understood.",
  },
  {
    time: "0:35",
    title: "One tap, a real order",
    body: "A guest taps the mic on Room 204 and asks for a veg club sandwich and two masala chais. Saaras v4 transcribes it, Sarvam-105B calls the order tool, Bulbul v4 Flash speaks the reply — ₹780 charged to the folio in ~3 seconds.",
  },
  {
    time: "1:17",
    title: "Live front desk",
    body: "The same order lands on the front-desk dashboard. Staff move it from Placed → Preparing → On the way → Delivered, and the guest's screen stays in sync.",
  },
  {
    time: "1:31",
    title: "For the hotel",
    body: "Rooms with printable QR codes and private guest links, an editable menu and hotel-facts editor, and a PMS API + webhooks for check-in, checkout and live events.",
  },
];

export default function DemoPage() {
  return (
    <div className="demo-page">
      <div className="bg-decor" aria-hidden="true" />

      <header className="demo-top">
        <Link href="/" className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            अ
          </span>
          <span className="brand-copy">
            <strong>Atithi</strong>
            <span>Voice Concierge · Multi-tenant for hotels</span>
          </span>
        </Link>
        <Link href="/" className="ghost-btn">
          <Icon name="arrow-right" size={14} style={{ transform: "rotate(180deg)" }} />
          Open the live app
        </Link>
      </header>

      <main className="demo-main">
        <div className="eyebrow">
          <span className="eyebrow-line" aria-hidden="true" />
          2-minute walkthrough · Sound on · Captions included
        </div>
        <h1 className="page-title">
          From front-desk chaos to <em>one tap.</em>
        </h1>
        <p className="page-sub">
          The problem, the product, and it actually working on the live deployment: a voice order on Room 204, the front-desk queue updating in
          real time, the hotel admin, and the PMS integration API. Voiceover by Bulbul v4 Flash; the guest voice and Atithi&apos;s reply are
          recorded live from the app.
        </p>

        <div className="demo-player card">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video className="demo-video" controls playsInline preload="metadata" poster="/demo-full-poster.jpg">
            <source src="/demo-full.mp4" type="video/mp4" />
            Your browser does not support the video tag. <a href="/demo-full.mp4">Download the walkthrough</a>.
          </video>
        </div>

        <div className="demo-links" style={{ marginBottom: 26 }}>
          <a href="/r/aranya/204?k=aranya-204-demo" className="primary-link">
            <Icon name="mic" size={16} /> Try the live guest demo (Room 204)
          </a>
          <Link href="/login" className="ghost-btn">
            <Icon name="bell" size={15} /> Hotel login / demo front desk
          </Link>
          <a href="/demo-full.mp4" download className="ghost-btn">
            <Icon name="volume" size={15} /> Download the 2-min clip (MP4)
          </a>
        </div>

        <div className="demo-chapters">
          {CHAPTERS.map((c) => (
            <div className="demo-chapter" key={c.time}>
              <span className="demo-time">{c.time}</span>
              <div>
                <b>{c.title}</b>
                <p>{c.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="card-eyebrow" style={{ marginTop: 34 }}>
          Short clip · 13.6 seconds
        </div>
        <h2 className="section-title" style={{ fontSize: 28, marginTop: 6 }}>
          The 15-second version
        </h2>
        <p className="page-sub" style={{ marginBottom: 16 }}>
          Just the voice turn and the order landing on the front desk — recorded earlier on the same live flow.
        </p>
        <div className="demo-player card" style={{ marginTop: 0 }}>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video className="demo-video" controls playsInline preload="metadata" poster="/demo-poster.jpg">
            <source src="/demo.mp4" type="video/mp4" />
            Your browser does not support the video tag. <a href="/demo.mp4">Download the clip</a>.
          </video>
        </div>

        <div className="demo-links" style={{ marginTop: 22 }}>
          <a href="/demo.mp4" download className="ghost-btn">
            <Icon name="volume" size={15} /> Download the short clip (MP4)
          </a>
          <Link href="/signup" className="primary-link">
            <Icon name="arrow-right" size={15} /> Create your hotel account
          </Link>
        </div>
      </main>
    </div>
  );
}
