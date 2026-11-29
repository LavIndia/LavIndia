/**
 * What an administrator does with their notifications. Each action is one
 * statement and touches only that person's receipts.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../_shared/db";
import type { BulkAction } from "./types";

export async function applyAction(userId: string, action: BulkAction, ids: readonly string[] = []): Promise<number> {
  const single = action === "read" || action === "unread" || action === "delete";
  if (single && ids.length === 0) return 0;

  const target = single
    ? Prisma.sql`n."id" IN (${Prisma.join([...ids])})`
    : action === "readAll"
      ? Prisma.sql`r."deletedAt" IS NULL AND (r."readAt" IS NULL)`
      : // clearRead: exactly what the screen shows as read.
        Prisma.sql`r."deletedAt" IS NULL AND CASE WHEN r."userId" IS NULL
            THEN n."actorId" IS NOT DISTINCT FROM ${userId}
            ELSE r."readAt" IS NOT NULL END`;

  const readAt = action === "unread" ? Prisma.sql`NULL::timestamp` : Prisma.sql`now()`;
  const deletedAt =
    action === "delete" || action === "clearRead" ? Prisma.sql`now()` : Prisma.sql`NULL::timestamp`;

  return prisma.$executeRaw`
    INSERT INTO "notification_receipts" ("notificationId", "userId", "readAt", "deletedAt")
    SELECT n."id", ${userId}, ${readAt}, ${deletedAt}
      FROM "notifications" n
      LEFT JOIN "notification_receipts" r
        ON r."notificationId" = n."id" AND r."userId" = ${userId}
     WHERE ${target}
    ON CONFLICT ("notificationId", "userId")
    DO UPDATE SET "readAt" = EXCLUDED."readAt",
                  "deletedAt" = COALESCE("notification_receipts"."deletedAt", EXCLUDED."deletedAt")`;
}
