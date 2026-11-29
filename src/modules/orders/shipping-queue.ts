/**
 * Website orders waiting to be packed and sent: confirmed (cash on delivery,
 * or paid online) and not yet marked Shipped. The count stays until the order
 * moves on, however many alerts about it have been read.
 */
import { prisma } from "../_shared/db";

export async function ordersAwaitingShipment(): Promise<{ count: number; oldestAt: Date | null }> {
  const result = await prisma.order.aggregate({
    where: { source: "ONLINE", status: "PROCESSING" },
    _count: { _all: true },
    _min: { createdAt: true },
  });
  return { count: result._count._all, oldestAt: result._min.createdAt };
}
