// Outbound webhooks for hotels that want to pipe Atithi events into their PMS,
// Slack/WhatsApp bot, or POS. Fire-and-forget with a short timeout.

import type { Property } from "./types";

export function fireWebhook(property: Property, event: string, data: Record<string, unknown>): void {
  const url = property.webhookUrl?.trim();
  if (!url || !/^https?:\/\//i.test(url)) return;
  void fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "Atithi-Webhook/1.0" },
    body: JSON.stringify({
      event,
      property: { slug: property.slug, name: property.name },
      data,
      at: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(4000),
  }).catch((err) => {
    console.warn(`[webhook] ${event} → ${url} failed:`, err instanceof Error ? err.message : err);
  });
}
