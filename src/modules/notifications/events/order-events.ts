/**
 * The wording, priority and link of every order and payment notification.
 */
import { formatPaisa } from "../../_shared/money";
import type { NewNotification, Priority } from "../types";

export interface OrderRef {
  id: string;
  orderNumber: string;
  customerName?: string | null;
  amountCents: number;
}

const orderHref = (o: OrderRef) => `/admin/orders?search=${encodeURIComponent(o.orderNumber)}`;

/** "LVI-123 · Ananya Rao · ₹12,345.00" — the customer left out when unknown. */
const summary = (o: OrderRef) =>
  [o.orderNumber, o.customerName?.trim(), formatPaisa(o.amountCents)].filter(Boolean).join(" · ");

function order(
  o: OrderRef,
  fields: { type: string; title: string; priority: Priority; key: string; note?: string; actorId?: string | null; payment?: boolean },
): NewNotification {
  return {
    type: fields.type,
    category: fields.payment ? "PAYMENTS" : "ORDERS",
    priority: fields.priority,
    title: fields.title,
    body: fields.note ? `${summary(o)}. ${fields.note}` : summary(o),
    reference: o.orderNumber,
    href: orderHref(o),
    actorId: fields.actorId,
    dedupeKey: fields.key,
  };
}

export const orderEvents = {
  /** Cash on delivery: a real order the moment it is placed. */
  codPlaced: (o: OrderRef) =>
    order(o, { type: "order.placed", title: "New order — pack and ship", priority: "HIGH", key: `order.placed:${o.id}`, note: "Cash on delivery." }),

  /** Placed on the website, money not yet confirmed. Not to be shipped. */
  awaitingPayment: (o: OrderRef) =>
    order(o, { type: "order.awaiting_payment", title: "New order, awaiting payment", priority: "NORMAL", key: `order.awaiting:${o.id}`, note: "Do not ship until paid." }),

  paid: (o: OrderRef) =>
    order(o, { type: "order.paid", title: "Order paid — pack and ship", priority: "HIGH", key: `order.paid:${o.id}`, note: "Payment received online." }),

  counterSale: (o: OrderRef, actorId?: string | null) =>
    order(o, { type: "order.counter_sale", title: "Counter sale", priority: "NORMAL", key: `order.counter:${o.id}`, actorId }),

  statusChanged: (o: OrderRef, status: string, at: Date, actorId?: string | null) => {
    const titles: Record<string, string> = {
      PENDING: "Order moved back to pending",
      PROCESSING: "Order confirmed and processing",
      SHIPPED: "Order shipped",
      OUT_FOR_DELIVERY: "Order out for delivery",
      DELIVERED: "Order delivered",
      CANCELLED: "Order cancelled",
      REFUNDED: "Order refunded",
    };
    return order(o, {
      type: `order.status.${status.toLowerCase()}`,
      title: titles[status] ?? "Order updated",
      priority: status === "CANCELLED" ? "HIGH" : "NORMAL",
      key: `order.status:${o.id}:${status}:${at.getTime()}`,
      actorId,
    });
  },

  refundOwed: (o: OrderRef) =>
    order(o, { type: "payment.refund_owed", title: "Refund owed to client", priority: "HIGH", key: `refund.owed:${o.id}`, note: "The order was cancelled after payment. Send the refund and record it.", payment: true }),

  refundRecorded: (o: OrderRef, refundedCents: number, method: string, actorId?: string | null) =>
    order(o, { type: "payment.refund_recorded", title: "Refund recorded", priority: "NORMAL", key: `refund.recorded:${o.id}:${refundedCents}:${method}`, note: `${formatPaisa(refundedCents)} sent back.`, payment: true, actorId }),

  paymentFailed: (o: OrderRef, attemptId: string, reason: string) =>
    order(o, { type: "payment.failed", title: "Payment failed", priority: "HIGH", key: `payment.failed:${attemptId}`, note: reason, payment: true }),

  amountMismatch: (o: OrderRef, paymentId: string, receivedCents: number) =>
    order(o, { type: "payment.amount_mismatch", title: "Wrong amount received — check before shipping", priority: "CRITICAL", key: `payment.mismatch:${paymentId}`, note: `${formatPaisa(receivedCents)} arrived.`, payment: true }),

  signatureMismatch: (o: OrderRef) =>
    order(o, { type: "payment.signature_mismatch", title: "Payment could not be verified", priority: "CRITICAL", key: `payment.signature:${o.id}`, note: "Check it in Razorpay before shipping.", payment: true }),

  latePayment: (o: OrderRef, paymentId: string) =>
    order(o, { type: "payment.after_cancellation", title: "Payment on a cancelled order — refund owed", priority: "CRITICAL", key: `payment.late:${paymentId}`, note: "Do not ship. Send the money back.", payment: true }),

  duplicatePayment: (o: OrderRef, paymentId: string) =>
    order(o, { type: "payment.duplicate", title: "Paid twice — refund owed", priority: "CRITICAL", key: `payment.duplicate:${paymentId}`, note: `The extra payment is ${paymentId}.`, payment: true }),
};
