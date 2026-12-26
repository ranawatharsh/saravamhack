import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Atithi — 15-second demo",
  description:
    "Watch Atithi handle a real room service order by voice: Saaras v4 transcribes, Sarvam-105B calls tools and charges the folio, Bulbul v4 Flash speaks the reply, and the front desk sees it live.",
};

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
            <span>Voice Concierge · Aranya Beach Resort</span>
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
          15-second demo · Sound on
        </div>
        <h1 className="page-title">
          One sentence. <em>Everything handled.</em>
        </h1>
        <p className="page-sub">
          A guest asks for a veg club sandwich and two masala chais. Atithi hears it with Saaras v4, places the order using
          Sarvam-105B tools, speaks back with Bulbul v4 Flash, and the front desk sees it — with the folio updated — in real
          time.
        </p>

        <div className="demo-player card">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video className="demo-video" controls playsInline preload="metadata" poster="/demo-poster.jpg">
            <source src="/demo.mp4" type="video/mp4" />
            Your browser does not support the video tag. <a href="/demo.mp4">Download the clip</a>.
          </video>
        </div>

        <div className="demo-facts">
          <div className="demo-fact">
            <span>1</span>
            <b>Guest speaks</b>
            <p>
              “Hi, can I get a veg club sandwich and two masala chais, please?” — captured from the in-room tablet and
              transcribed by <strong>Saaras v4</strong>.
            </p>
          </div>
          <div className="demo-fact">
            <span>2</span>
            <b>Agent acts</b>
            <p>
              <strong>Sarvam-105B</strong> calls <code>place_room_service_order</code>: ₹780 charged to Room 204&apos;s folio,
              ETA 25 minutes, and a kitchen ticket created.
            </p>
          </div>
          <div className="demo-fact">
            <span>3</span>
            <b>Atithi replies</b>
            <p>
              <strong>Bulbul v4 Flash</strong> answers in a natural voice — and the front desk marks the order
              &ldquo;Preparing&rdquo; on the live dashboard.
            </p>
          </div>
        </div>

        <div className="demo-links">
          <Link href="/" className="primary-link">
            <Icon name="mic" size={16} /> Try the live concierge
          </Link>
          <a href="/demo.mp4" download className="ghost-btn">
            <Icon name="volume" size={15} /> Download the clip (MP4)
          </a>
        </div>
      </main>
    </div>
  );
}
