/**
 * Telling the shop an offer has just run out of uses or budget. The dedupe key
 * means it is said once, however many orders follow.
 */
import { Prisma } from "@prisma/client";
import type { Tx } from "../_shared/db";
import { publish, storeEvents } from "../notifications";

export async function raiseOfferLimitAlerts(tx: Tx, promotionIds: readonly string[]): Promise<void> {
  if (promotionIds.length === 0) return;
  const reached = await tx.$queryRaw<Array<{ id: string; name: string; uses: boolean }>>(Prisma.sql`
    SELECT "id", "name", COALESCE("usedCount" >= "usageLimit", false) AS "uses"
      FROM "promotions"
     WHERE "id" IN (${Prisma.join([...promotionIds])})
       AND ("usedCount" >= "usageLimit" OR "discountGivenCents" >= "budgetCents")`);

  await publish(
    tx,
    reached.map((r) => storeEvents.offerLimitReached({ id: r.id, name: r.name, limit: r.uses ? "uses" : "budget" })),
  );
}
