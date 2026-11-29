/**
 * The test data of verify-notifications: its own category, product, variant,
 * orders and offer, all named after this run, and their removal. No existing
 * row is borrowed; only the invoice and credit-note counters are shared, and
 * they are handed back.
 */
import { prisma } from "../../src/lib/prisma";
import { checkoutService } from "../../src/modules/ecommerce";
import { inventoryService } from "../../src/modules/inventory";
import { OrderId, VariantId } from "../../src/modules/_shared/ids";

export const run = Date.now().toString(36);
export const TAG = `vntf${run}`;
export const ADMIN_A = `${TAG}-admin-a`;
export const ADMIN_B = `${TAG}-admin-b`;
export const PRICE = 125_000;

export const orderIds: string[] = [];
export const orderNumbers: string[] = [];
export const promotionIds: string[] = [];
const variantIds: string[] = [];
const productIds: string[] = [];
const categoryIds: string[] = [];

/** A published piece of this run's own, with `quantity` on the shelf. */
export async function makeVariant(label: string, quantity: number, reorderPoint = 3) {
  const category = await prisma.category.create({
    data: { name: `Verify ${TAG} ${label}`, slug: `${TAG}-${label}-cat` },
  });
  categoryIds.push(category.id);
  const product = await prisma.product.create({
    data: {
      name: `Verify ${TAG} ${label}`,
      slug: `${TAG}-${label}`,
      priceCents: PRICE,
      isPublished: true,
      categoryId: category.id,
      variants: { create: { name: "Default", isDefault: true, sku: `${TAG}-${label}`.toUpperCase(), reorderPoint } },
    },
    include: { variants: true },
  });
  productIds.push(product.id);
  const variantId = VariantId(product.variants[0].id);
  variantIds.push(variantId);
  const locationId = await inventoryService.getDefaultLocationId();
  await prisma.inventoryLevel.create({ data: { variantId, locationId, quantity } });
  return { variantId, sku: product.variants[0].sku!, productId: product.id, locationId };
}

export type TestVariant = Awaited<ReturnType<typeof makeVariant>>;

export async function setStock(variant: TestVariant, quantity: number, reservedQuantity = 0): Promise<void> {
  await prisma.inventoryLevel.update({
    where: { variantId_locationId: { variantId: variant.variantId, locationId: variant.locationId } },
    data: { quantity, reservedQuantity },
  });
}

/** An unpaid website order for one piece, held as checkout holds it. */
export async function makeOrder(variant: TestVariant): Promise<{ id: string; orderNumber: string }> {
  const orderNumber = `${TAG}-${orderNumbers.length + 1}`.toUpperCase();
  orderNumbers.push(orderNumber);
  return prisma.$transaction(async (tx) => {
    const created = await tx.order.create({
      data: {
        orderNumber,
        customerName: "Verify Client",
        totalCents: PRICE,
        paymentMethod: "razorpay",
        paymentStatus: "PENDING",
        status: "PENDING",
        items: { create: { variantId: variant.variantId, quantity: 1, priceCents: PRICE, name: "Verify" } },
        payment: { create: { amountCents: PRICE, method: "razorpay", status: "PENDING" } },
      },
      select: { id: true },
    });
    orderIds.push(created.id);
    await checkoutService.reserveForOrder(OrderId(created.id), [{ variantId: variant.variantId, quantity: 1 }], tx);
    return { id: created.id, orderNumber };
  });
}

/** The shared document counters as they stand, and a way to hand numbers back. */
export async function snapshotCounters() {
  const invoices = await prisma.invoiceSequence.findMany();
  const notes = await prisma.creditNoteSequence.findMany();

  return async function restore(): Promise<void> {
    // Rewound only when every number taken since was this run's own, so a
    // sale made meanwhile never has its number issued a second time.
    const ours = { where: { orderId: { in: orderIds } }, select: { financialYear: true } } as const;
    const [ourInvoices, ourNotes] = await Promise.all([prisma.invoice.findMany(ours), prisma.creditNote.findMany(ours)]);
    return void (await prisma.$transaction(async (tx) => {
      for (const row of await tx.invoiceSequence.findMany()) {
        const before = invoices.find((s) => s.financialYear === row.financialYear)?.lastNumber ?? 0;
        const taken = ourInvoices.filter((i) => i.financialYear === row.financialYear).length;
        if (taken === 0) continue;
        if (row.lastNumber !== before + taken) {
          console.warn(`Invoice counter ${row.financialYear} left at ${row.lastNumber}: others took numbers during the run.`);
          continue;
        }
        await tx.invoiceSequence.update({ where: { financialYear: row.financialYear }, data: { lastNumber: before } });
      }
      for (const row of await tx.creditNoteSequence.findMany()) {
        const existed = notes.find((s) => s.financialYear === row.financialYear);
        const before = existed?.lastNumber ?? 0;
        const taken = ourNotes.filter((n) => n.financialYear === row.financialYear).length;
        if (taken === 0 || row.lastNumber !== before + taken) continue;
        const where = { financialYear: row.financialYear };
        if (existed) await tx.creditNoteSequence.update({ where, data: { lastNumber: before } });
        else await tx.creditNoteSequence.delete({ where });
      }
    }));
  };
}

/** Removes what this run wrote, and nothing else. Returns what is left over. */
export async function cleanUp(restoreCounters: () => Promise<void>): Promise<number> {
  // Read before the orders go: the counters are compared with our documents.
  await restoreCounters();
  const insensitive = { contains: TAG, mode: "insensitive" as const };
  const ours = {
    OR: [
      { dedupeKey: insensitive },
      { reference: insensitive },
      { reference: { in: orderNumbers } },
      ...orderIds.map((id) => ({ dedupeKey: { contains: id } })),
    ],
  };
  await prisma.notification.deleteMany({ where: ours });
  await prisma.notificationReceipt.deleteMany({ where: { userId: { in: [ADMIN_A, ADMIN_B] } } });
  await prisma.promotionAllocation.deleteMany({ where: { orderId: { in: orderIds } } });
  await prisma.promotion.deleteMany({ where: { id: { in: promotionIds } } });
  await prisma.inventoryMovement.deleteMany({ where: { variantId: { in: variantIds } } });
  await prisma.inventoryReservation.deleteMany({ where: { variantId: { in: variantIds } } });
  await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  await prisma.category.deleteMany({ where: { id: { in: categoryIds } } });

  const left = await Promise.all([
    prisma.notification.count({ where: ours }),
    prisma.notificationReceipt.count({ where: { userId: { in: [ADMIN_A, ADMIN_B] } } }),
    prisma.order.count({ where: { id: { in: orderIds } } }),
    prisma.product.count({ where: { id: { in: productIds } } }),
  ]);
  return left.reduce((sum, n) => sum + n, 0);
}
