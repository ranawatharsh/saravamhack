import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { checkInRoom, completeCheckout, deleteRoom, listRooms, rotateRoomKey, updateRoomFields } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { id } = await ctx.params;
  const propertyId = guard.auth.property.id;
  const rooms = await listRooms(propertyId);
  const room = rooms.find((r) => r.id === id);
  if (!room) return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });

  const body = await readJson(req);
  const action = str(body.action);

  if (action === "checkin") {
    const guestName = str(body.guestName).trim();
    if (!guestName) return NextResponse.json({ ok: false, error: "Enter the guest's name to check in." }, { status: 400 });
    const updated = await checkInRoom(propertyId, room.number, {
      guestName,
      guests: Number(body.guests) || 1,
      roomType: str(body.roomType).trim() || room.roomType,
      checkIn: str(body.checkIn).trim() || null,
      checkOut: str(body.checkOut).trim() || null,
    });
    return NextResponse.json({ ok: true, room: updated });
  }

  if (action === "checkout") {
    const done = await completeCheckout(propertyId, room.number);
    if (!done) return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
    return NextResponse.json({ ok: true, room: done.room, total: done.total });
  }

  if (action === "rotate_key") {
    const updated = await rotateRoomKey(propertyId, id);
    return NextResponse.json({ ok: true, room: updated, slug: guard.auth.property.slug });
  }

  const updated = await updateRoomFields(propertyId, id, {
    roomType: typeof body.roomType === "string" ? body.roomType : undefined,
    guestName: typeof body.guestName === "string" ? body.guestName : undefined,
    guests: body.guests !== undefined ? Number(body.guests) : undefined,
  });
  return NextResponse.json({ ok: true, room: updated });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { id } = await ctx.params;
  const ok = await deleteRoom(guard.auth.property.id, id);
  if (!ok) return NextResponse.json({ ok: false, error: "Room not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
