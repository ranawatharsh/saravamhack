import { NextResponse } from "next/server";
import { readJson, requireOwner } from "@/lib/api-auth";
import { updateProperty, type PropertyPatch } from "@/lib/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;

  const body = await readJson(req);
  const patch: PropertyPatch = {};
  const fields: Array<keyof PropertyPatch> = [
    "name",
    "location",
    "phone",
    "email",
    "wifiNetwork",
    "wifiPassword",
    "checkinTime",
    "checkoutTime",
    "facts",
    "webhookUrl",
  ];
  for (const key of fields) {
    if (typeof body[key] === "string") {
      (patch as Record<string, unknown>)[key] = (body[key] as string).trim();
    }
  }
  if (typeof body.onboarded === "boolean") patch.onboarded = body.onboarded;

  if (patch.name !== undefined && patch.name.length < 2) {
    return NextResponse.json({ ok: false, error: "Hotel name is too short." }, { status: 400 });
  }
  if (patch.email !== undefined && patch.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email)) {
    return NextResponse.json({ ok: false, error: "Enter a valid contact email." }, { status: 400 });
  }
  if (patch.webhookUrl !== undefined && patch.webhookUrl && !/^https?:\/\//i.test(patch.webhookUrl)) {
    return NextResponse.json({ ok: false, error: "Webhook URL must start with http:// or https://" }, { status: 400 });
  }

  const updated = await updateProperty(guard.auth.property.id, patch);
  return NextResponse.json({ ok: true, property: updated });
}
