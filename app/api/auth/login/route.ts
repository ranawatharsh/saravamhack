import { NextResponse } from "next/server";
import { authenticate, createSession, setSessionCookie } from "@/lib/auth";
import { readJson, str } from "@/lib/api-auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    const email = str(body.email).trim();
    const password = str(body.password);
    if (!email || !password) {
      return NextResponse.json({ ok: false, error: "Enter your email and password." }, { status: 400 });
    }
    const auth = await authenticate(email, password);
    if (!auth) {
      return NextResponse.json({ ok: false, error: "Incorrect email or password." }, { status: 401 });
    }
    const session = await createSession(auth.user.id);
    const res = NextResponse.json({
      ok: true,
      redirect: auth.user.role === "owner" ? "/admin" : "/desk",
      user: { name: auth.user.name, role: auth.user.role },
      property: { name: auth.property.name, slug: auth.property.slug },
    });
    setSessionCookie(res, session.token, session.expiresAt);
    return res;
  } catch (err) {
    console.error("[auth/login] error:", err);
    return NextResponse.json({ ok: false, error: "Login failed. Please try again." }, { status: 500 });
  }
}
