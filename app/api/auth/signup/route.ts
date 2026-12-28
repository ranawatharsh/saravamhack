import { NextResponse } from "next/server";
import { createSession, setSessionCookie } from "@/lib/auth";
import { readJson, str } from "@/lib/api-auth";
import { createPropertyWithOwner, findUserIdByEmail } from "@/lib/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const hotelName = str(body.hotelName).trim();
    const location = str(body.location).trim();
    const ownerName = str(body.ownerName).trim();
    const email = str(body.email).trim().toLowerCase();
    const password = str(body.password);

    if (hotelName.length < 2) return NextResponse.json({ ok: false, error: "Enter your hotel's name." }, { status: 400 });
    if (ownerName.length < 2) return NextResponse.json({ ok: false, error: "Enter your name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
    if (password.length < 8) return NextResponse.json({ ok: false, error: "Password must be at least 8 characters." }, { status: 400 });

    const existing = await findUserIdByEmail(email);
    if (existing) {
      return NextResponse.json({ ok: false, error: "An account with this email already exists. Try logging in instead." }, { status: 409 });
    }

    const { user, property } = await createPropertyWithOwner({ hotelName, location, ownerName, email, password });
    const session = await createSession(user.id);
    const res = NextResponse.json({ ok: true, redirect: "/onboarding", property: { name: property.name, slug: property.slug } });
    setSessionCookie(res, session.token, session.expiresAt);
    return res;
  } catch (err) {
    console.error("[auth/signup] error:", err);
    return NextResponse.json({ ok: false, error: "Couldn't create your account. Please try again." }, { status: 500 });
  }
}
