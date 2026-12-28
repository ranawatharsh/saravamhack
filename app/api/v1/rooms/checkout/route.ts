// POST /api/v1/rooms/checkout  { room }
// Called by a hotel's PMS at checkout: marks the room checked out, settles the
// open folio total and records the checkout.

import { NextResponse } from "next/server";
import { readJson, requireApiKey, str } from "@/lib/api-auth";
import { completeCheckout } from "@/lib/repo";
import { fireWebhook } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const guard = await requireApiKey(req);
  if (!guard.ok) return guard.error;
  const { property } = guard;
  const body = await readJson(req);
  const roomNumber = str(body.room).trim();
  if (!roomNumber) return NextResponse.json({ ok: false, error: "Missing 'room'." }, { status: 400 });

  const done = await completeCheckout(property.id, roomNumber);
  if (!done) return NextResponse.json({ ok: false, error: `Room ${roomNumber} not found.` }, { status: 404 });

  if (!done.already) {
    fireWebhook(property, "room.checked_out", { room: roomNumber, guestName: done.room.guestName, total: done.total });
  }
  return NextResponse.json({
    ok: true,
    alreadyCheckedOut: done.already,
    room: roomNumber,
    guestName: done.room.guestName,
    total: done.total,
    currency: "INR",
  });
}
