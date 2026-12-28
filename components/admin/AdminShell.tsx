"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Icon, type IconName } from "../Icons";

interface AdminShellProps {
  property: { name: string; location: string; slug: string };
  user: { name: string; email: string; role: string };
  children: ReactNode;
}

const NAV: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/admin", label: "Overview", icon: "sparkles" },
  { href: "/admin/rooms", label: "Rooms & QR", icon: "bed" },
  { href: "/admin/menu", label: "Menu", icon: "utensils" },
  { href: "/admin/info", label: "Hotel info", icon: "wifi" },
  { href: "/admin/staff", label: "Staff", icon: "users" },
  { href: "/admin/integrations", label: "Integrations", icon: "globe" },
];

export default function AdminShell({ property, user, children }: AdminShellProps) {
  const pathname = usePathname() || "/admin";
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    window.location.href = "/";
  }

  return (
    <div className="app">
      <div className="bg-decor" aria-hidden="true" />
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/admin" className="brand brand-link">
            <span className="brand-mark" aria-hidden="true">
              अ
            </span>
            <span className="brand-copy">
              <strong>Atithi</strong>
              <span>{property.name} · Admin</span>
            </span>
          </Link>
          <div className="top-actions">
            <a className="ghost-btn" href="/desk">
              <Icon name="bell" size={14} /> Front desk
            </a>
            <span className="user-chip" title={user.email}>
              <Icon name="users" size={13} /> {user.name}
            </span>
            <button type="button" className="ghost-btn" onClick={logout} disabled={loggingOut}>
              <Icon name="arrow-right" size={14} /> {loggingOut ? "Logging out…" : "Log out"}
            </button>
          </div>
        </div>
      </header>

      <nav className="admin-nav" aria-label="Hotel admin">
        <div className="admin-nav-inner">
          {NAV.map((item) => {
            const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            return (
              <Link key={item.href} href={item.href} className={`admin-tab ${active ? "on" : ""}`} aria-current={active ? "page" : undefined}>
                <Icon name={item.icon} size={15} /> {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <main className="page">{children}</main>

      <footer className="footer">
        <div className="footer-inner">
          <span className="footer-brand">
            <span className="footer-mark" aria-hidden="true">
              अ
            </span>
            Atithi · {property.name}
            {property.location ? `, ${property.location}` : ""}
          </span>
          <span className="footer-stack">
            Powered by Sarvam AI <i>·</i> Saaras v4 <i>→</i> Sarvam-105B <i>→</i> Bulbul v4 Flash <i>+</i> Mayura
          </span>
        </div>
      </footer>
    </div>
  );
}
