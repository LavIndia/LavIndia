/**
 * The alerts raised as orders and payments move: status changes, refunds,
 * gateway settlement, the webhook, the counter sale, offers running out and
 * the waiting-to-ship count.
 */
import type { OrderStatus } from "@prisma/client";
import { prisma } from "../../src/lib/prisma";
import { settleGatewayPayment } from "../../src/modules/ecommerce";
import { engineMode } from "../../src/modules/gst/state";
import { changeOrderStatus, ordersAwaitingShipment, orderService, recordRefund } from "../../src/modules/orders";
import { handleWebhookEvent } from "../../src/modules/payments/razorpay/webhook-events";
import { countOrderRedemption } from "../../src/modules/promotions/repository";
import { check } from "../verify-helpers";
import { makeOrder, makeVariant, orderIds, orderNumbers, PRICE, promotionIds, setStock, TAG } from "./fixtures";

/** The payment and order alerts of one order, as "type:priority", sorted. */
async function alerts(orderNumber: string): Promise<string[]> {
  const rows = await prisma.notification.findMany({
    where: { reference: orderNumber },
    select: { type: true, priority: true },
  });
  return rows.map((r) => `${r.type}:${r.priority}`).sort();
}

const move = (id: string, status: OrderStatus, actor = "verify") =>
  prisma.$transaction((tx) => changeOrderStatus(tx, id, status, actor), { timeout: 20_000 });
const settle = (orderId: string, paymentId: string) =>
  settleGatewayPayment({ orderId, razorpayPaymentId: `${TAG}-${paymentId}`, instrument: {} });
const PAID = "order.paid:HIGH";
const CANCELLED = "order.status.cancelled:HIGH";
const OWED = "payment.refund_owed:HIGH";

export async function statusAndSettlement(): Promise<void> {
  const variant = await makeVariant("orders", 200, 0);

  console.log("Settling a gateway payment");
  const a = await makeOrder(variant);
  check("first confirmation is paid", await settle(a.id, "pay_a"), "PAID");
  check("a repeat is already paid", await settle(a.id, "pay_a"), "ALREADY_PAID");
  check("one paid alert", await alerts(a.orderNumber), [PAID]);
  check("a second payment is a duplicate", await settle(a.id, "pay_a2"), "DUPLICATE");
  check("reported twice", await settle(a.id, "pay_a2"), "DUPLICATE");
  check("one critical duplicate alert", await alerts(a.orderNumber), [PAID, "payment.duplicate:CRITICAL"]);

  const together = await makeOrder(variant);
  await Promise.all([settle(together.id, "pay_t"), settle(together.id, "pay_t")]);
  check("browser and webhook at once raise one", await alerts(together.orderNumber), [PAID]);

  console.log("Cancelling a paid order, and recording the refund");
  await move(a.id, "CANCELLED", "verify-actor");
  await move(a.id, "CANCELLED");
  check("cancelled once, refund owed once", await alerts(a.orderNumber), [PAID, CANCELLED, "payment.duplicate:CRITICAL", OWED].sort());
  const cancelRow = await prisma.notification.findFirstOrThrow({ where: { reference: a.orderNumber, type: "order.status.cancelled" } });
  check("the actor is kept, the customer and link set", [cancelRow.actorId, cancelRow.body.includes("Verify Client"), cancelRow.href?.includes(a.orderNumber)], ["verify-actor", true, true]);
  const refund = () => prisma.$transaction((tx) => recordRefund(tx, a.id, { amountCents: PRICE, method: "UPI", reference: undefined }));
  await refund();
  await refund();
  check("refund recorded alert once", (await alerts(a.orderNumber)).filter((x) => x.startsWith("payment.refund_recorded")), ["payment.refund_recorded:NORMAL"]);
  await move(a.id, "REFUNDED");
  const refunded = await alerts(a.orderNumber);
  check("moving to refunded adds only its status", [refunded.length, refunded.includes("order.status.refunded:NORMAL")], [6, true]);

  const raced = await makeOrder(variant);
  await settle(raced.id, "pay_r");
  await Promise.all([move(raced.id, "CANCELLED"), move(raced.id, "CANCELLED")]);
  check("two cancels at once alert once", await alerts(raced.orderNumber), [PAID, CANCELLED, OWED].sort());

  const unpaid = await makeOrder(variant);
  await move(unpaid.id, "CANCELLED");
  check("unpaid cancel owes nothing", await alerts(unpaid.orderNumber), [CANCELLED]);

  console.log("A payment arriving after cancellation");
  check("settles as closed", await settle(unpaid.id, "pay_late"), "CLOSED");
  check("reported again", await settle(unpaid.id, "pay_late"), "CLOSED");
  check("one critical late-payment alert", await alerts(unpaid.orderNumber), [CANCELLED, "payment.after_cancellation:CRITICAL"].sort());

  console.log("A payment arriving after the pieces sold");
  const gone = await makeVariant("gone", 1, 0);
  const lapsed = await makeOrder(gone);
  await prisma.inventoryReservation.updateMany({ where: { referenceType: "ORDER", referenceId: lapsed.id }, data: { status: "RELEASED" } });
  await setStock(gone, 0);
  check("settles as closed", await settle(lapsed.id, "pay_gone"), "CLOSED");
  check("reported again", await settle(lapsed.id, "pay_gone"), "CLOSED");
  const lapsedAlerts = await alerts(lapsed.orderNumber);
  check("never told to ship it", lapsedAlerts.includes(PAID), false);
  check("cancellation and money owed, said once", lapsedAlerts, [CANCELLED, "payment.after_cancellation:CRITICAL"].sort());

  await webhook(variant);
}

async function webhook(variant: Awaited<ReturnType<typeof makeVariant>>): Promise<void> {
  console.log("The webhook: declines and wrong amounts");
  const w = await makeOrder(variant);
  const gatewayOrder = `${TAG}-order-w`;
  await prisma.payment.update({ where: { orderId: w.id }, data: { razorpayOrderId: gatewayOrder } });
  const failed = (paymentId: string) =>
    handleWebhookEvent({
      event: "payment.failed",
      payload: { payment: { entity: { id: `${TAG}-${paymentId}`, order_id: gatewayOrder, error_description: "Card declined" } } },
    });
  check("decline recorded", await failed("pay_f1"), "recorded");
  await failed("pay_f1");
  check("one alert for one attempt", await alerts(w.orderNumber), ["payment.failed:HIGH"]);
  await failed("pay_f2");
  check("a second attempt is its own alert", (await alerts(w.orderNumber)).length, 2);

  const captured = (paymentId: string, amount: number) =>
    handleWebhookEvent({
      event: "payment.captured",
      payload: { payment: { entity: { id: `${TAG}-${paymentId}`, order_id: gatewayOrder, amount, method: "upi" } } },
    });
  check("short payment recorded", await captured("pay_short", PRICE - 100), "recorded");
  await captured("pay_short", PRICE - 100);
  const mismatches = await prisma.notification.findMany({ where: { reference: w.orderNumber, type: "payment.amount_mismatch" } });
  check("one critical mismatch alert", mismatches.map((m) => [m.priority, m.category]), [["CRITICAL", "PAYMENTS"]]);
  check("it names what arrived", mismatches[0]?.body.includes("1,249.00"), true);
  check("the right amount settles", await captured("pay_good", PRICE), "settled");
  check("the same event again is ignored", await captured("pay_good", PRICE), "ignored");
  check("one paid alert", (await alerts(w.orderNumber)).filter((x) => x === PAID), [PAID]);
  const before = (await alerts(w.orderNumber)).length;
  check("a late decline on a paid order is ignored", await failed("pay_f3"), "ignored");
  check("and raises nothing", (await alerts(w.orderNumber)).length, before);
}

export async function counterSaleAndQueue(): Promise<void> {
  console.log("Orders waiting to be shipped");
  const variant = await makeVariant("queue", 20, 0);
  const start = await ordersAwaitingShipment();
  const q = await makeOrder(variant);
  check("an unpaid order is not waiting", (await ordersAwaitingShipment()).count, start.count);
  await settle(q.id, "pay_q");
  const oldest = new Date("2001-01-01T00:00:00.000Z");
  await prisma.order.update({ where: { id: q.id }, data: { createdAt: oldest } });
  const waiting = await ordersAwaitingShipment();
  check("a paid order is, and is the oldest", [waiting.count - start.count, waiting.oldestAt?.toISOString()], [1, oldest.toISOString()]);
  await move(q.id, "SHIPPED");
  await move(q.id, "SHIPPED");
  check("shipping takes it off", (await ordersAwaitingShipment()).count, start.count);
  check("shipped alert once", await alerts(q.orderNumber), [PAID, "order.status.shipped:NORMAL"].sort());

  console.log("A counter sale");
  if ((await engineMode()) !== "OFF") {
    console.log("  Skipped: the GST engine is on, and its records cannot be deleted afterwards");
    return;
  }
  const sell = () =>
    orderService.createOrder({
      source: "STORE",
      lines: [{ variantId: variant.variantId, quantity: 1 }],
      payment: { method: "CASH", status: "COMPLETED" },
      actorId: "verify-cashier",
      idempotencyKey: `${TAG}-counter`,
    });
  const sale = await sell();
  orderIds.push(sale.orderId);
  orderNumbers.push(sale.orderNumber);
  check("a retried sale is the same order", (await sell()).orderId, sale.orderId);
  check("one counter-sale alert", await alerts(sale.orderNumber), ["order.counter_sale:NORMAL"]);
  check("it records who rang it up", (await prisma.notification.findFirst({ where: { reference: sale.orderNumber } }))?.actorId, "verify-cashier");
  await prisma.order.update({ where: { id: sale.orderId }, data: { status: "PROCESSING" } });
  check("a counter sale is never in the shipping queue", (await ordersAwaitingShipment()).count, start.count);

  await offerLimit(variant);
}

async function offerLimit(variant: Awaited<ReturnType<typeof makeVariant>>): Promise<void> {
  console.log("An offer running out");
  // Never activated, so no cart anywhere can pick it up.
  const offer = await prisma.promotion.create({
    data: { name: `${TAG} offer`, template: "VERIFY", benefit: {}, usageLimit: 1 },
  });
  promotionIds.push(offer.id);
  for (const n of [1, 2]) {
    const order = await makeOrder(variant);
    const item = await prisma.orderItem.findFirstOrThrow({ where: { orderId: order.id } });
    await prisma.promotionAllocation.create({
      data: { orderId: order.id, orderItemId: item.id, promotionId: offer.id, label: "Verify", applicationKey: `${TAG}-${n}`, amountCents: 100 },
    });
    await prisma.$transaction((tx) => countOrderRedemption(tx, order.id));
    await prisma.$transaction((tx) => countOrderRedemption(tx, order.id));
  }
  const rows = await prisma.notification.findMany({ where: { reference: offer.name } });
  check("said once, however many orders follow", rows.map((r) => [r.type, r.priority]), [["offer.limit_reached", "HIGH"]]);
}
