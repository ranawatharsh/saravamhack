import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { createStaff, listStaff } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const users = await listStaff(guard.auth.property.id);
  return NextResponse.json({ ok: true, users });
}

export async function POST(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const body = await readJson(req);
  const name = str(body.name).trim();
  const email = str(body.email).trim().toLowerCase();
  const password = str(body.password);
  if (name.length < 2) return NextResponse.json({ ok: false, error: "Enter the staff member's name." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ ok: false, error: "Password must be at least 8 characters." }, { status: 400 });
  const result = await createStaff(guard.auth.property.id, { name, email, password });
  if (!result.ok) return NextResponse.json({ ok: false, error: result.error }, { status: 409 });
  return NextResponse.json({ ok: true, user: result.user });
}
