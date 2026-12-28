// PMS Integration API (v1) â€” authenticated with the property's x-api-key.

import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { getFolioTotal, listRooms } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireApiKey(req);
  if (!guard.ok) return guard.error;
  const { property } = guard;
  const rooms = await listRooms(property.id);
  const withTotals = await Promise.all(
    rooms.map(async (r) => ({
      number: r.number,
      roomType: r.roomType,
      guestName: r.guestName,
      guests: r.guests,
      status: r.status,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      folioTotal: await getFolioTotal(property.id, r.number),
      guestUrl: `/r/${property.slug}/${r.number}?k=${r.accessKey}`,
    })),
  );
  return NextResponse.json({ ok: true, property: { name: property.name, slug: property.slug }, rooms: withTotals });
}
