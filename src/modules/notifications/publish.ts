/**
 * Recording that something happened.
 *
 * Called with the caller's transaction, so the notification exists exactly
 * when the event does: a rolled-back order leaves no alert behind. One insert;
 * a repeat of the same event (a retried webhook, a double tap) is skipped by
 * its dedupe key.
 *
 * A notification must never cost a sale. Postgres abandons a whole transaction
 * when one statement in it fails, so inside a transaction the insert sits
 * behind a savepoint: if it fails, it alone is undone and the order carries on.
 */
import { prisma, type Db } from "../_shared/db";
import type { NewNotification } from "./types";

export async function publish(db: Db, events: NewNotification | readonly NewNotification[]): Promise<void> {
  const list: readonly NewNotification[] = Array.isArray(events) ? events : [events as NewNotification];
  if (list.length === 0) return;
  const inTransaction = db !== prisma;

  try {
    if (inTransaction) await db.$executeRawUnsafe("SAVEPOINT notify");
    await db.notification.createMany({ data: [...list], skipDuplicates: true });
    if (inTransaction) await db.$executeRawUnsafe("RELEASE SAVEPOINT notify");
  } catch (error) {
    console.error("Could not record a notification:", list.map((n) => n.dedupeKey), error);
    if (inTransaction) await db.$executeRawUnsafe("ROLLBACK TO SAVEPOINT notify");
  }
}
