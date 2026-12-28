import { NextResponse } from "next/server";
import { readJson, requireUser, str } from "@/lib/api-auth";
import { updateTicketStatus } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const guard = await requireUser();
  if (!guard.ok) return guard.error;
  const { code } = await ctx.params;
  const body = await readJson(req);
  const status = str(body.status);
  const ok = await updateTicketStatus(guard.auth.property.id, code, status);
  if (!ok) return NextResponse.json({ ok: false, error: "Request not found or invalid status." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
