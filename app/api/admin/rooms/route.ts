import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { addRoom, listRooms } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const rooms = await listRooms(guard.auth.property.id);
  return NextResponse.json({ ok: true, rooms, slug: guard.auth.property.slug });
}

export async function POST(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const body = await readJson(req);
  const number = str(body.number).trim();
  if (!number) return NextResponse.json({ ok: false, error: "Enter a room number." }, { status: 400 });
  if (number.length > 12) return NextResponse.json({ ok: false, error: "Room number is too long." }, { status: 400 });
  const guests = Number(body.guests);
  const room = await addRoom(guard.auth.property.id, {
    number,
    roomType: str(body.roomType).trim() || "Room",
    guestName: str(body.guestName).trim(),
    guests: Number.isFinite(guests) && guests > 0 ? guests : 1,
  });
  if (!room) return NextResponse.json({ ok: false, error: `Room ${number} already exists.` }, { status: 409 });
  return NextResponse.json({ ok: true, room, slug: guard.auth.property.slug });
}
