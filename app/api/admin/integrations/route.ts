import { NextResponse } from "next/server";
import { readJson, requireOwner, str } from "@/lib/api-auth";
import { regenerateApiKey, updateProperty } from "@/lib/repo";

export const runtime = "nodejs";

export async function GET() {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const { property } = guard.auth;
  return NextResponse.json({
    ok: true,
    slug: property.slug,
    name: property.name,
    apiKey: property.apiKey,
    webhookUrl: property.webhookUrl,
  });
}

export async function POST(req: Request) {
  const guard = await requireOwner();
  if (!guard.ok) return guard.error;
  const body = await readJson(req);
  const action = str(body.action);

  if (action === "rotate_key") {
    const apiKey = await regenerateApiKey(guard.auth.property.id);
    return NextResponse.json({ ok: true, apiKey });
  }

  if (action === "set_webhook") {
    const webhookUrl = str(body.webhookUrl).trim();
    if (webhookUrl && !/^https?:\/\//i.test(webhookUrl)) {
      return NextResponse.json({ ok: false, error: "Webhook URL must start with http:// or https://" }, { status: 400 });
    }
    await updateProperty(guard.auth.property.id, { webhookUrl });
    return NextResponse.json({ ok: true, webhookUrl });
  }

  return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
}
