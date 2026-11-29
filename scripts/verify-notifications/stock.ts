/**
 * Stock alerts: raised when units physically leave or arrive and carry a piece
 * across a line, once, and never for a hold.
 */
import { prisma } from "../../src/lib/prisma";
import { inventoryService } from "../../src/modules/inventory";
import { check } from "../verify-helpers";
import { makeVariant, TAG, type TestVariant } from "./fixtures";

const LOW = "inventory.low";
const OUT = "inventory.out";
const BACK = "inventory.back";

/** The alerts about one piece since the last time this was asked. */
function watcher(variant: TestVariant) {
  const seen = new Set<string>();
  return async (): Promise<string[]> => {
    const rows = await prisma.notification.findMany({ where: { reference: variant.sku }, select: { id: true, type: true } });
    const fresh = rows.filter((r) => !seen.has(r.id));
    fresh.forEach((r) => seen.add(r.id));
    return fresh.map((r) => r.type).sort();
  };
}

function actions(variant: TestVariant) {
  const lines = (quantity: number) => [{ variantId: variant.variantId, quantity }];
  const order = (ref: string) => ({ referenceId: `${TAG}-${ref}`, actorId: "verify" });
  return {
    out: (n: number, key?: string) =>
      inventoryService.adjust(lines(n), "ADJUSTMENT_OUT", { reason: "Verify", idempotencyKey: key }),
    add: (n: number, reason = "Verify") => inventoryService.adjust(lines(n), "ADJUSTMENT_IN", { reason }),
    sell: (n: number, ref: string) => inventoryService.commitSale(lines(n), order(ref)),
    reserve: (n: number, ref: string) => inventoryService.reserve(lines(n), order(ref)),
    release: (n: number, ref: string) => inventoryService.release(lines(n), order(ref)),
    commit: (n: number, ref: string) => inventoryService.commitSale(lines(n), { ...order(ref), fromReservation: true }),
    giveBack: (n: number, ref: string) => inventoryService.returnStock(lines(n), order(ref)),
  };
}

export async function stockAlerts(): Promise<void> {
  console.log("Stock crossing its lines");
  const v = await makeVariant("stock", 6, 3);
  const fresh = watcher(v);
  const s = actions(v);
  await s.out(2);
  check("above the reorder point says nothing", await fresh(), []);
  await s.out(1, `${TAG}-cross`);
  await s.out(1, `${TAG}-cross`);
  check("reaching it says low, once even if retried", await fresh(), [LOW]);
  await s.sell(1, "s1");
  check("already low says nothing more", await fresh(), []);
  await s.sell(2, "s2");
  check("reaching nothing says out", await fresh(), [OUT]);
  await s.giveBack(1, "s2");
  check("coming back from nothing says back in stock", await fresh(), [BACK]);
  await s.add(1);
  check("adding to what is there says nothing", await fresh(), []);
  await s.out(2);
  check("running out again is said again", await fresh(), [OUT]);
  await s.add(10);
  check("restocked", await fresh(), [BACK]);
  await s.out(10);
  check("straight to nothing says out only", await fresh(), [OUT]);
  const row = await prisma.notification.findFirstOrThrow({ where: { reference: v.sku, type: OUT } });
  check("category, priority and link", [row.category, row.priority, row.href?.includes(v.sku), row.body.includes("0 available")], ["INVENTORY", "HIGH", true, true]);

  console.log("Opening stock is not a restock");
  await s.add(5, "Opening stock");
  check("no back-in-stock for opening stock", await fresh(), []);
  await s.out(5);
  await fresh();
  await s.add(5, "Opening stock from import");
  check("nor for a longer opening-stock reason", await fresh(), []);

  console.log("A retired piece running down");
  const r = await makeVariant("retired", 4, 3);
  await prisma.product.update({ where: { id: r.productId }, data: { retiredAt: new Date() } });
  const retired = watcher(r);
  await actions(r).out(2);
  check("is never low", await retired(), []);
  await actions(r).out(2);
  check("but is reported out", await retired(), [OUT]);

  await holds();
}

async function holds(): Promise<void> {
  console.log("Holds move no units");
  const h = await makeVariant("holds", 4, 3);
  const fresh = watcher(h);
  const s = actions(h);
  await s.reserve(4, "h1");
  check("holding everything says nothing", await fresh(), []);
  await s.release(4, "h1");
  check("releasing it says nothing, not back in stock", await fresh(), []);
  await s.reserve(1, "h2");
  await s.commit(1, "h2");
  check("selling a held piece across the line says low", await fresh(), [LOW]);

  console.log("Several holds sold one after another");
  const two = await makeVariant("two-holds", 5, 3);
  const lowOnce = watcher(two);
  const t = actions(two);
  await t.reserve(1, "t1");
  await t.reserve(1, "t2");
  await t.commit(1, "t1");
  await t.commit(1, "t2");
  check("low is said once", await lowOnce(), [LOW]);

  const last = await makeVariant("last-pieces", 2, 0);
  const outOnce = watcher(last);
  const l = actions(last);
  await l.reserve(1, "l1");
  await l.reserve(1, "l2");
  await l.commit(1, "l1");
  check("one piece still here, nothing yet", await outOnce(), []);
  await l.commit(1, "l2");
  check("out is said once", await outOnce(), [OUT]);

  console.log("A counter sale while a piece is held");
  const mixed = await makeVariant("mixed", 5, 3);
  const mixedAlerts = watcher(mixed);
  const m = actions(mixed);
  await m.reserve(1, "m1");
  await m.sell(1, "m2");
  await m.commit(1, "m1");
  check("low is said once", await mixedAlerts(), [LOW]);
}
