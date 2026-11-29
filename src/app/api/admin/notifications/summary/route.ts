import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api-handler";
import { requireAdmin } from "@/lib/require-admin";
import { bellFeed, type NotificationSummary } from "@/modules/notifications";
import { ordersAwaitingShipment } from "@/modules/orders";

export const dynamic = "force-dynamic";

// GET /api/admin/notifications/summary — what the bell polls
export const GET = apiHandler(async () => {
  const admin = await requireAdmin();
  const [feed, shipping] = await Promise.all([bellFeed(admin.id), ordersAwaitingShipment()]);
  const body: NotificationSummary = {
    ...feed,
    toShip: shipping.count,
    oldestToShipAt: shipping.oldestAt?.toISOString() ?? null,
  };
  return NextResponse.json(body);
});
