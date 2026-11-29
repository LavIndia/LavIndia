/**
 * Telling the shop when stock needs attention.
 *
 * An alert fires when units physically leave or arrive and carry the piece
 * ACROSS a line — down to its reorder point, down to nothing, or back from
 * nothing — so a piece already low is not reported again on every sale. Holds
 * placed at checkout move no units and raise nothing.
 *
 * The lines are judged on units on hand, not on sellable units: selling a held
 * piece leaves the sellable figure unchanged, so judged on that figure each of
 * several held sales would appear to cross the same line again.
 *
 * One read for the whole basket, and none when no line could have crossed.
 */
import type { Tx } from "../../_shared/db";
import { publish, storeEvents, type NewNotification } from "../../notifications";
import { MAX_REORDER_POINT } from "../../catalog/variants/reorder-point-rules";
import type { LevelMutationResult } from "./level-mutations";

export interface StockChange {
  movementId: string;
  variantId: string;
  /** Units added (positive) or removed (negative). */
  delta: number;
  /** Units on hand once the change is applied, held ones included. */
  onHandAfter: number;
  /** Sellable units once the change is applied. */
  availableAfter: number;
}

export function toStockChange(movementId: string, variantId: string, level: LevelMutationResult): StockChange {
  return {
    movementId,
    variantId,
    delta: level.afterQuantity - level.beforeQuantity,
    onHandAfter: level.afterQuantity,
    availableAfter: level.afterQuantity - level.afterReserved,
  };
}

const couldCross = (c: StockChange) =>
  c.delta < 0 ? c.onHandAfter <= MAX_REORDER_POINT : c.delta > 0 && c.onHandAfter - c.delta <= 0;

export async function raiseStockAlerts(
  tx: Tx,
  changes: readonly StockChange[],
  options: { restocks?: boolean } = {},
): Promise<void> {
  const restocks = options.restocks ?? true;
  const candidates = changes.filter((c) => couldCross(c) && (c.delta < 0 || restocks));
  if (candidates.length === 0) return;

  const variants = await tx.productVariant.findMany({
    where: { id: { in: candidates.map((c) => c.variantId) } },
    select: {
      id: true,
      name: true,
      sku: true,
      isDefault: true,
      reorderPoint: true,
      product: { select: { name: true, retiredAt: true } },
    },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));

  const events: NewNotification[] = [];
  for (const change of candidates) {
    const variant = byId.get(change.variantId);
    if (!variant) continue;
    const after = change.onHandAfter;
    const before = after - change.delta;
    const ref = {
      movementId: change.movementId,
      label: variant.isDefault ? variant.product.name : `${variant.product.name} — ${variant.name}`,
      sku: variant.sku,
      available: Math.max(change.availableAfter, 0),
    };

    if (change.delta > 0) {
      if (after > 0) events.push(storeEvents.backInStock(ref));
    } else if (before > 0 && after <= 0) {
      events.push(storeEvents.outOfStock(ref));
    } else if (
      // A retired piece is meant to run down, so it is never "low".
      !variant.product.retiredAt &&
      before > variant.reorderPoint &&
      after > 0 &&
      after <= variant.reorderPoint
    ) {
      events.push(storeEvents.lowStock(ref));
    }
  }
  await publish(tx, events);
}
