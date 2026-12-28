// Session + auth helpers (server-side). Sessions are random tokens stored hashed
// in Postgres; the browser only ever sees an HttpOnly cookie.

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { ensureDb, query } from "./db";
import { verifyPassword } from "./password";
import type { AuthContext, AuthUser, Property, UserRole } from "./types";

export const SESSION_COOKIE = "atithi_session";
const SESSION_DAYS = 30;

export function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  await ensureDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [tokenHash(token), userId, expiresAt]);
  return { token, expiresAt };
}

export function setSessionCookie(res: NextResponse, token: string, expiresAt: Date): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function mapPropertyRow(row: Record<string, unknown>): Property {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    location: String(row.location ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    wifiNetwork: String(row.wifi_network ?? ""),
    wifiPassword: String(row.wifi_password ?? ""),
    checkinTime: String(row.checkin_time ?? "2:00 PM"),
    checkoutTime: String(row.checkout_time ?? "11:00 AM"),
    facts: String(row.facts ?? ""),
    apiKey: String(row.api_key ?? ""),
    webhookUrl: String(row.webhook_url ?? ""),
    onboarded: Boolean(row.onboarded),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at ?? ""),
  };
}

const AUTH_SELECT = `
  select u.id as auth_user_id, u.property_id as auth_property_id, u.email as auth_email,
         u.name as auth_name, u.role as auth_role, s.expires_at as session_expires_at, p.*
  from sessions s
  join users u on u.id = s.user_id
  join properties p on p.id = u.property_id
  where s.token_hash = $1
`;

function toContext(row: Record<string, unknown>): AuthContext {
  const user: AuthUser = {
    id: String(row.auth_user_id),
    propertyId: String(row.auth_property_id),
    email: String(row.auth_email),
    name: String(row.auth_name),
    role: (row.auth_role === "owner" ? "owner" : "staff") as UserRole,
  };
  return { user, property: mapPropertyRow(row) };
}

/** Reads the session cookie (route handlers + server components). */
export async function getAuth(): Promise<AuthContext | null> {
  await ensureDb();
  let token: string | undefined;
  try {
    const jar = await cookies();
    token = jar.get(SESSION_COOKIE)?.value;
  } catch {
    return null;
  }
  if (!token) return null;
  const res = await query(AUTH_SELECT, [tokenHash(token)]);
  const row = res.rows[0];
  if (!row) return null;
  if (new Date(String(row.session_expires_at)).getTime() < Date.now()) {
    await query("delete from sessions where token_hash = $1", [tokenHash(token)]).catch(() => {});
    return null;
  }
  return toContext(row);
}

export async function authenticate(email: string, password: string): Promise<AuthContext | null> {
  await ensureDb();
  const res = await query(
    `select u.id as auth_user_id, u.property_id as auth_property_id, u.email as auth_email,
            u.name as auth_name, u.role as auth_role, u.password_hash, p.*
     from users u join properties p on p.id = u.property_id
     where lower(u.email) = lower($1)`,
    [email.trim()],
  );
  const row = res.rows[0];
  if (!row) return null;
  if (!verifyPassword(password, String(row.password_hash))) return null;
  return toContext(row);
}

export async function destroyCurrentSession(): Promise<void> {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (token) await query("delete from sessions where token_hash = $1", [tokenHash(token)]);
  } catch {
    /* ignore */
  }
}

/** API helper: returns auth or an error response. */
export function unauthorized(message = "Please log in to continue."): Response {
  return Response.json({ ok: false, error: message }, { status: 401 });
}

export function forbidden(message = "You don't have permission to do that."): Response {
  return Response.json({ ok: false, error: message }, { status: 403 });
}
