import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/api-auth";
import { deleteStaff } from "@/lib/repo";

export const runtime = "nodejs";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { id } = await ctx.params;
  if (id === guard.auth.user.id) {
    return NextResponse.json({ ok: false, error: "You can't remove your own account." }, { status: 400 });
  }
  const ok = await deleteStaff(guard.auth.property.id, id);
  if (!ok) return NextResponse.json({ ok: false, error: "Staff account not found (owners can't be removed)." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
