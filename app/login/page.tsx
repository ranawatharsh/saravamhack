import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Icon } from "@/components/Icons";
import LoginForm from "@/components/admin/LoginForm";
import { getAuth } from "@/lib/auth";
import { getDemoRoomLink } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hotel login — Atithi" };

export default async function LoginPage() {
  const auth = await getAuth();
  if (auth) redirect(auth.user.role === "owner" ? "/admin" : "/desk");
  const demo = await getDemoRoomLink();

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
            For hotel teams
          </div>
          <h1 className="landing-title">
            Your front desk, <em>always answering.</em>
          </h1>
          <p className="landing-sub">
            Sign in to watch guest requests land live, manage rooms and the menu, print QR codes and connect your PMS.
          </p>
          <ul className="auth-points">
            <li>
              <Icon name="bell" size={16} />
              <span>
                <b>Live queue</b> — orders, housekeeping, maintenance and checkouts in one place.
              </span>
            </li>
            <li>
              <Icon name="bed" size={16} />
              <span>
                <b>Rooms &amp; QR</b> — a private guest link and printable QR code for every room.
              </span>
            </li>
            <li>
              <Icon name="globe" size={16} />
              <span>
                <b>Integrations</b> — PMS check-in API, webhooks and a menu editor.
              </span>
            </li>
          </ul>
          <Link href="/" className="link-plain">
            ← Back to home
          </Link>
        </aside>
        <div className="auth-right">
          <LoginForm demoGuestHref={demo.href} />
        </div>
      </div>
    </div>
  );
}
