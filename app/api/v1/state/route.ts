// GET /api/v1/state â€” full property snapshot for a PMS dashboard / sync job
// (rooms, folios, orders, requests/tickets, wake-ups, checkouts).

import { NextResponse } from "next/server";
import { requireApiKey } from "@/lib/api-auth";
import { buildDeskState } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const guard = await requireApiKey(req);
  if (!guard.ok) return guard.error;
  const { property } = guard;
  const { state, rooms } = await buildDeskState(property.id);
  return NextResponse.json(
    {
      ok: true,
      property: { name: property.name, slug: property.slug, location: property.location },
      rooms,
      orders: state.orders,
      requests: state.tickets,
      wakeups: state.wakeups,
      checkouts: state.checkouts,
      folios: state.folios,
      serverTime: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
