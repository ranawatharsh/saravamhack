import { NextResponse } from "next/server";
import { clearSessionCookie, destroyCurrentSession } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST() {
  await destroyCurrentSession().catch(() => {});
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
