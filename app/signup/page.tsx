import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Icon } from "@/components/Icons";
import SignupForm from "@/components/admin/SignupForm";
import { getAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create your hotel account — Atithi" };

export default async function SignupPage() {
  const auth = await getAuth();
  if (auth) redirect(auth.user.role === "owner" ? "/admin" : "/desk");

  return (
    <div className="auth-shell">
      <div className="bg-decor" aria-hidden="true" />
      <Link href="/" className="auth-brand brand-link">
        <span className="brand-mark" aria-hidden="true">
          अ
        </span>
        <span className="brand-copy">
          <strong>Atithi</strong>
          <span>AI voice concierge for hotels</span>
        </span>
      </Link>
      <div className="auth-grid">
        <aside className="auth-aside">
          <div className="eyebrow">
            <span className="eyebrow-line" aria-hidden="true" />
            Free 14-day pilot
          </div>
          <h1 className="landing-title">
            Your first room can be <em>live in five minutes.</em>
          </h1>
          <p className="landing-sub">
            Create your hotel account, add a room, review the pre-loaded menu and print the QR code. No card, no installation, no app for
            guests.
          </p>
          <ul className="auth-points">
            <li>
              <Icon name="bed" size={16} />
              <span>
                <b>Rooms &amp; QR codes</b> — generated automatically for every room.
              </span>
            </li>
            <li>
              <Icon name="utensils" size={16} />
              <span>
                <b>Starter menu loaded</b> — edit names, prices and availability.
              </span>
            </li>
            <li>
              <Icon name="globe" size={16} />
              <span>
                <b>PMS-ready</b> — check-in and checkout API from day one.
              </span>
            </li>
          </ul>
          <Link href="/" className="link-plain">
            ← Back to home
          </Link>
        </aside>
        <div className="auth-right">
          <SignupForm />
        </div>
      </div>
    </div>
  );
}
