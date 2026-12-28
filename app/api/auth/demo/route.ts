import { NextResponse } from "next/server";
import { createSession, setSessionCookie } from "@/lib/auth";
import { ensureDemoAccount } from "@/lib/repo";

export const runtime = "nodejs";

/** Logs into the seeded demo hotel (owner role — can see the front desk and admin). */
export async function POST() {
  try {
    const userId = await ensureDemoAccount();
    if (!userId) {
      return NextResponse.json({ ok: false, error: "The demo hotel isn't seeded yet. Try again in a moment." }, { status: 503 });
    }
    const session = await createSession(userId);
    const res = NextResponse.json({ ok: true, redirect: "/desk" });
    setSessionCookie(res, session.token, session.expiresAt);
    return res;
  } catch (err) {
    console.error("[auth/demo] error:", err);
    return NextResponse.json({ ok: false, error: "Couldn't start the demo. Please try again." }, { status: 500 });
  }
}
