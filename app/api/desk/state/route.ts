import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api-auth";
import { buildDeskSnapshot } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireUser();
  if (!guard.ok) return guard.error;
  try {
    const snapshot = await buildDeskSnapshot(guard.auth);
    return NextResponse.json({ ok: true, snapshot }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[desk/state] error:", err);
    return NextResponse.json({ ok: false, error: "Couldn't load the front desk right now." }, { status: 500 });
  }
}
