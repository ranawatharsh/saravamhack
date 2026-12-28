// GET /api/public/room?slug=&room=&key= — polling endpoint for the guest portal
// (picks up staff status changes, checkout by the front desk, etc.).

import { NextResponse } from "next/server";
import { buildPublicRoomPayload, resolveGuestRoom } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const slug = (url.searchParams.get("slug") ?? "").trim();
  const room = (url.searchParams.get("room") ?? "").trim();
  const key = (url.searchParams.get("k") ?? url.searchParams.get("key") ?? "").trim();

  try {
    const resolved = await resolveGuestRoom(slug, room, key);
    if (resolved.status === "invalid") {
      return NextResponse.json({ ok: false, error: "This room link is invalid." }, { status: 403 });
    }
    const payload = await buildPublicRoomPayload(resolved.property, resolved.room);
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[public/room] error:", err);
    return NextResponse.json({ ok: false, error: "Couldn't load your stay right now." }, { status: 500 });
  }
}
