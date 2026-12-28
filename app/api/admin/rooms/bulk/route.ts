import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { addRoomsBulk } from "@/lib/repo";

export const runtime = "nodejs";

/** POST /api/admin/rooms/bulk { numbers: "101, 102\n103", roomType? } */
export async function POST(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const body = await readJson(req);
  const raw = str(body.numbers);
  const numbers = raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 200);
  if (numbers.length === 0) return NextResponse.json({ ok: false, error: "Enter one or more room numbers." }, { status: 400 });
  const added = await addRoomsBulk(guard.auth.property.id, numbers, str(body.roomType).trim() || "Room");
  return NextResponse.json({ ok: true, added, skipped: numbers.length - added });
}
