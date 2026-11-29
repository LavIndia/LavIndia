/**
 * Verifies admin notifications against the database: recording them, each
 * administrator's read state, the list, and the alerts raised by orders,
 * payments, stock and offers.
 *
 *     npx tsx scripts/verify-notifications.ts
 *
 * Local database only. It creates its own products, orders and offer, and
 * removes every row it wrote; the invoice and credit-note counters are handed
 * back. No push is sent and no gateway is called.
 */
// Must come first: populates process.env before anything reads it.
import "./load-env";
import { assertLocalDatabase } from "../prisma/guard-destructive";
import { prisma } from "../src/lib/prisma";
import { isDomainError } from "../src/modules/_shared/errors";
import { check, results } from "./verify-helpers";
import { cleanUp, snapshotCounters } from "./verify-notifications/fixtures";
import { listing, publishing, readState } from "./verify-notifications/inbox";
import { counterSaleAndQueue, statusAndSettlement } from "./verify-notifications/orders";
import { stockAlerts } from "./verify-notifications/stock";

/** Stricter than the shared guard: there is no override for this script. */
function requireLocalhost(): void {
  assertLocalDatabase("scripts/verify-notifications.ts");
  const host = new URL(process.env.DATABASE_URL!).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error(`scripts/verify-notifications.ts: ${host} is not localhost. Refusing to run.`);
  }
}

async function main(): Promise<void> {
  requireLocalhost();
  const restoreCounters = await snapshotCounters();
  try {
    // A section that throws is reported and the rest still run.
    for (const section of [publishing, readState, listing, statusAndSettlement, counterSaleAndQueue, stockAlerts]) {
      try {
        await section();
      } catch (error) {
        check(`section ${section.name} completes`, isDomainError(error) ? `${error.code}: ${error.message}` : String(error), "completed");
        console.error(error);
      }
    }
  } finally {
    check("every test row removed", await cleanUp(restoreCounters), 0);
  }

  const { passed, failed } = results();
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
