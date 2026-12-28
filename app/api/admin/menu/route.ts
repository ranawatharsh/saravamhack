import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { createMenuItem, listMenu } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const items = await listMenu(guard.auth.property.id);
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const body = await readJson(req);
  const result = await createMenuItem(guard.auth.property.id, {
    name: str(body.name),
    price: Number(body.price),
    category: str(body.category) || "mains",
    veg: body.veg === undefined ? true : Boolean(body.veg),
    prepMins: Number(body.prepMins) || 15,
  });
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, item: result.item });
}
