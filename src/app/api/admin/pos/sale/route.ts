/**
 * Completes a counter sale.
 *
 * Thin by design: authorise, parse, hand to the POS service. The sale, the
 * stock movement and the invoice all happen inside one transaction there, so
 * this route has nothing to coordinate.
 */
import { pushAfterResponse } from "@/lib/push-after-response";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiHandler } from "@/lib/api-handler";
import { revalidateStockViews } from "@/lib/catalog-cache";
import { BESTSELLERS_TAG } from "@/lib/bestseller-ranking";
import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/require-admin";
import { createAuditLog } from "@/lib/audit";
import { posService } from "@/modules/pos";
import { verifyPosQrPayment } from "@/modules/payments/razorpay/pos-qr";
import { recordGstAuditSafely } from "@/modules/gst";
import { DomainError } from "@/modules/_shared/errors";
import { VariantId } from "@/modules/_shared/ids";
import { pricingContext } from "@/lib/promotions-cache";
import {
  OVERRIDE_REASON_MAX,
  isCompleteOverrideReason,
} from "@/modules/pos/override-reasons";

const schema = z.object({
  lines: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.number().int().positive(),
        // Prices are resolved from the catalog; only an explicit override is
        // accepted from the client, and it is recorded as an override.
        overridePriceCents: z.number().int().min(0).optional(),
        overrideReason: z.string().trim().max(OVERRIDE_REASON_MAX).optional(),
      })
      // A hand-changed price is a concession, and a concession without a
      // reason cannot be audited. Same rule the counter screen applies.
      .refine(
        (line) =>
          line.overridePriceCents === undefined || isCompleteOverrideReason(line.overrideReason),
        { message: "Say why the price was changed", path: ["overrideReason"] },
      ),
    )
    .min(1, "Add something to the sale first"),
  payment: z.object({
    method: z.enum(["CASH", "UPI", "CARD", "OTHER"]),
    reference: z.string().trim().max(120).optional(),
    payerVpa: z.string().trim().max(120).optional(),
    utr: z.string().trim().max(40).optional(),
    /**
     * A Razorpay counter QR that took this payment. When given, the payment
     * is looked up with the gateway and the payer and bank reference come
     * from there, not from anything the screen sent.
     */
    gatewayQrId: z.string().trim().min(1).max(60).optional(),
  }),
  customer: z
    .object({
      customerId: z.string().min(1).optional(),
      name: z.string().trim().max(120).optional(),
      mobile: z.string().trim().max(20).optional(),
      gstin: z.string().trim().max(20).optional(),
    })
    .optional(),
  discountCents: z.number().int().min(0).optional(),
  /** Offer codes the client handed over at the counter. */
  codes: z.array(z.string().trim().min(1).max(40)).max(5).optional(),
  /** The total the screen showed; the sale never charges more than this. */
  expectedGrandTotalCents: z.number().int().min(0).optional(),
  notes: z.string().trim().max(500).optional(),
  /** Makes a double-tap or a retry safe — the same key returns the same sale. */
  idempotencyKey: z.string().min(8).max(200).optional(),
});

export const POST = apiHandler(async (req: NextRequest) => {
  const actor = await requireAdmin("pos:sell");
  const input = schema.parse(await req.json());

  const overridden = input.lines.filter((line) => line.overridePriceCents !== undefined);
  if (overridden.length > 0) {
    // Overriding a price is a privileged act, checked separately from the
    // ability to ring up an ordinary sale.
    await requireAdmin("pos:override-price");
  }

  // The same live offers the counter screen showed, re-applied here: the
  // bill is priced on the server, never from what the screen sent.
  const pricing = await pricingContext({
    channel: "STORE",
    customerId: input.customer?.customerId ?? null,
    codes: input.codes,
    paymentMethod: input.payment.method === "OTHER" ? null : input.payment.method,
  });

  // A QR payment is proved against the gateway for the amount being charged,
  // before anything is recorded.
  let payment: Parameters<typeof posService.completeSale>[0]["payment"] = input.payment;
  if (input.payment.gatewayQrId) {
    if (input.payment.method !== "UPI" || input.expectedGrandTotalCents === undefined) {
      throw new DomainError("VALIDATION_FAILED", "A QR payment must be a UPI sale with its total");
    }
    const verified = await verifyPosQrPayment(input.payment.gatewayQrId, input.expectedGrandTotalCents);
    payment = {
      method: "UPI",
      reference: verified.gatewayPaymentId,
      payerVpa: verified.payerVpa ?? undefined,
      utr: verified.utr ?? undefined,
      gatewayPaymentId: verified.gatewayPaymentId,
    };
  }

  const sale = await posService.completeSale({
    lines: input.lines.map((line) => ({
      variantId: VariantId(line.variantId),
      quantity: line.quantity,
      overridePriceCents: line.overridePriceCents,
      overrideReason: line.overrideReason,
    })),
    payment,
    customer: input.customer,
    discountCents: input.discountCents,
    pricing,
    expectedGrandTotalCents: input.expectedGrandTotalCents,
    notes: input.notes,
    actorId: actor.id,
    idempotencyKey: input.idempotencyKey,
  });

  // With the GST engine in SHADOW, what it would have charged is recorded now
  // that the sale is safe; it never holds the sale up. (ENFORCE records its
  // calculation inside the sale's own transaction.)
  const { gst, ...publicSale } = sale;
  if (gst?.mode === "SHADOW") {
    await recordGstAuditSafely({ orderId: sale.orderId, orderNumber: sale.orderNumber, channel: "STORE", attachment: gst });
  }

  await createAuditLog({
    adminId: actor.id,
    adminName: actor.name ?? undefined,
    action: "POS_SALE",
    entity: "Order",
    entityId: sale.orderId,
    metadata: {
      orderNumber: sale.orderNumber,
      invoiceNumber: sale.invoiceNumber,
      totalCents: sale.grandTotalCents,
      paymentMethod: input.payment.method,
      overriddenLines: overridden.length,
    },
  });

  // A counter sale moves stock and counts towards the ranking exactly as an
  // online order does, so it drops the same caches.
  revalidateStockViews();
  revalidateTag(BESTSELLERS_TAG);
  pushAfterResponse();
  return NextResponse.json({ success: true, sale: publicSale });
});
