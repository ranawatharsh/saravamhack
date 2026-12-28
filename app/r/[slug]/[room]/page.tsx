import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/Icons";
import GuestPortal from "@/components/GuestPortal";
import { buildPublicRoomPayload, getPropertyBySlug, listMenu, resolveGuestRoom, toMenuItems } from "@/lib/repo";

export const dynamic = "force-dynamic";

type Params = { slug: string; room: string };
type Search = { k?: string | string[] };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug, room } = await params;
  const property = await getPropertyBySlug(slug).catch(() => null);
  return {
    title: `${property?.name ?? "Atithi"} · Room ${room} concierge`,
    description: "Your in-room voice concierge — room service, housekeeping, checkout and anything about your stay.",
    robots: { index: false, follow: false },
  };
}

function GuestNotice({
  title,
  body,
  propertyName,
  emoji,
}: {
  title: string;
  body: string;
  propertyName?: string;
  emoji: string;
}) {
  return (
    <div className="app">
      <div className="bg-decor" aria-hidden="true" />
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="brand brand-link">
            <span className="brand-mark" aria-hidden="true">
              अ
            </span>
            <span className="brand-copy">
              <strong>Atithi</strong>
              <span>{propertyName ? `${propertyName} · Guest concierge` : "Guest concierge"}</span>
            </span>
          </Link>
        </div>
      </header>
      <main className="page">
        <div className="guest-notice card">
          <span className="guest-notice-ic" aria-hidden="true">
            {emoji}
          </span>
          <div className="card-eyebrow">Room concierge</div>
          <h1 className="card-title" style={{ fontSize: 28, marginBottom: 8 }}>
            {title}
          </h1>
          <p className="page-sub" style={{ marginBottom: 18 }}>
            {body}
          </p>
          <div className="form-actions" style={{ justifyContent: "center" }}>
            <Link href="/" className="btn-ghost btn-sm">
              <Icon name="arrow-right" size={14} style={{ transform: "rotate(180deg)" }} /> Atithi home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default async function GuestRoomPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { slug, room: roomParam } = await params;
  const sp = await searchParams;
  const keyRaw = Array.isArray(sp.k) ? sp.k[0] : sp.k;

  const resolved = await resolveGuestRoom(slug, roomParam, keyRaw ?? null);

  if (resolved.status === "invalid") {
    return (
      <GuestNotice
        emoji="🔑"
        title="This room link isn't valid"
        body="Scan the QR code in your room, or ask the front desk for a fresh link. If a new QR code was printed recently, the old link stops working."
      />
    );
  }

  const { property, room } = resolved;

  if (resolved.status === "vacant") {
    return (
      <GuestNotice
        emoji="🛎️"
        propertyName={property.name}
        title={`Room ${room.number} is getting ready`}
        body="This room isn't checked in yet. Please see the front desk — once you're checked in, Atithi will be right here on this link."
      />
    );
  }

  const [payload, menuRecords] = await Promise.all([buildPublicRoomPayload(property, room), listMenu(property.id, { availableOnly: true })]);

  return (
    <GuestPortal
      slug={property.slug}
      roomNumber={room.number}
      accessKey={room.accessKey}
      stay={payload.stay}
      initialState={payload.state}
      menu={toMenuItems(menuRecords)}
    />
  );
}
