// POST /api/v1/rooms/checkin  { room, guestName, guests?, roomType?, checkIn?, checkOut? }
// Called by a hotel's PMS when a guest checks in. Creates the room if missing
// and starts a fresh folio for the stay.

import { NextResponse } from "next/server";
import { readJson, requireApiKey, str } from "@/lib/api-auth";
import { buildGuestStay, checkInRoom, formatStayDate } from "@/lib/repo";
import { fireWebhook } from "@/lib/webhook";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const guard = await requireApiKey(req);
  if (!guard.ok) return guard.error;
  const { property } = guard;
  const body = await readJson(req);

  const roomNumber = str(body.room).trim();
  const guestName = str(body.guestName).trim();
  if (!roomNumber) return NextResponse.json({ ok: false, error: "Missing 'room'." }, { status: 400 });
  if (!guestName) return NextResponse.json({ ok: false, error: "Missing 'guestName'." }, { status: 400 });

  const room = await checkInRoom(property.id, roomNumber, {
    guestName,
    guests: Number(body.guests) || 1,
    roomType: str(body.roomType).trim() || undefined,
    checkIn: str(body.checkIn).trim() || null,
    checkOut: str(body.checkOut).trim() || null,
  });
  if (!room) return NextResponse.json({ ok: false, error: "Couldn't check in that room." }, { status: 400 });

  const stay = buildGuestStay(property, room);
  const guestUrl = `/r/${property.slug}/${room.number}?k=${room.accessKey}`;
  fireWebhook(property, "room.checked_in", { room: { number: room.number, guestName: room.guestName, checkIn: room.checkIn, checkOut: room.checkOut } });

  return NextResponse.json({
    ok: true,
    room: {
      number: room.number,
      roomType: room.roomType,
      guestName: room.guestName,
      guests: room.guests,
      status: room.status,
      checkIn: formatStayDate(room.checkIn),
      checkOut: formatStayDate(room.checkOut),
    },
    guestUrl,
    stay,
  });
}
