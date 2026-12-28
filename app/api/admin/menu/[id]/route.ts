import { NextResponse } from "next/server";
import { readJson, requireOwner } from "@/lib/api-auth";
import { deleteMenuItem, updateMenuItem } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { id } = await ctx.params;
  const body = await readJson(req);
  const result = await updateMenuItem(guard.auth.property.id, id, {
    name: typeof body.name === "string" ? body.name : undefined,
    price: body.price !== undefined ? Number(body.price) : undefined,
    category: typeof body.category === "string" ? body.category : undefined,
    veg: body.veg !== undefined ? Boolean(body.veg) : undefined,
    prepMins: body.prepMins !== undefined ? Number(body.prepMins) : undefined,
    available: body.available !== undefined ? Boolean(body.available) : undefined,
  });
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 404 });
  return NextResponse.json({ ok: true, item: result.item });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { id } = await ctx.params;
  const ok = await deleteMenuItem(guard.auth.property.id, id);
  if (!ok) return NextResponse.json({ ok: false, error: "Item not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
