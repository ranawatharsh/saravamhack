// Shared guards for API route handlers.

import { forbidden, getAuth, unauthorized } from "./auth";
import { getPropertyByApiKey } from "./repo";
import type { AuthContext, Property } from "./types";

export type UserGuard = { ok: true; auth: AuthContext } | { ok: false; error: Response };
export type ApiKeyGuard = { ok: true; property: Property } | { ok: false; error: Response };

export async function requireUser(): Promise<UserGuard> {
  const auth = await getAuth();
  if (!auth) return { ok: false, error: unauthorized() };
  return { ok: true, auth };
}

export async function requireOwner(): Promise<UserGuard> {
  const result = await requireUser();
  if (!result.ok) return result;
  if (result.auth.user.role !== "owner") return { ok: false, error: forbidden("Only the hotel owner can manage this.") };
  return result;
}

export async function requireApiKey(req: Request): Promise<ApiKeyGuard> {
  const key = req.headers.get("x-api-key")?.trim() ?? "";
  if (!key) return { ok: false, error: Response.json({ ok: false, error: "Missing x-api-key header." }, { status: 401 }) };
  const property = await getPropertyByApiKey(key);
  if (!property) return { ok: false, error: Response.json({ ok: false, error: "Invalid API key." }, { status: 401 }) };
  return { ok: true, property };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function str(value: unknown): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}
