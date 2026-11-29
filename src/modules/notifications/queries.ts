/**
 * What one administrator sees.
 *
 * Read state is per person. With no receipt, a notification is unread — except
 * to the admin who caused it, who has no need to be told. A receipt overrides
 * that either way, so "mark unread" works on one's own actions too.
 */
import { Prisma } from "@prisma/client";
import { prisma } from "../_shared/db";
import type { Category, NotificationDto, NotificationPage, Priority, View } from "./types";

export const PAGE_SIZE = 20;
const LATEST = 8;

interface Row {
  id: string;
  type: string;
  category: Category;
  priority: Priority;
  title: string;
  body: string;
  reference: string | null;
  href: string | null;
  createdAt: Date;
  read: boolean;
}

/** Every notification this admin has not deleted, with their read state. */
const mine = (userId: string) => Prisma.sql`
  SELECT n."id", n."type", n."category", n."priority", n."title", n."body",
         n."reference", n."href", n."createdAt",
         CASE WHEN r."userId" IS NULL
              THEN n."actorId" IS NOT DISTINCT FROM ${userId}
              ELSE r."readAt" IS NOT NULL END AS "read"
    FROM "notifications" n
    LEFT JOIN "notification_receipts" r
      ON r."notificationId" = n."id" AND r."userId" = ${userId}
   WHERE r."deletedAt" IS NULL`;

const toDto = (row: Row): NotificationDto => ({ ...row, createdAt: row.createdAt.toISOString() });

/** The bell: unread counts and the newest few, in two small reads. */
export async function bellFeed(userId: string) {
  const [counts, latest] = await Promise.all([
    prisma.$queryRaw<Array<{ unread: number; critical: number }>>`
      SELECT COUNT(*)::int AS "unread",
             (COUNT(*) FILTER (WHERE m."priority" = 'CRITICAL'))::int AS "critical"
        FROM (${mine(userId)}) m WHERE NOT m."read"`,
    prisma.$queryRaw<Row[]>`
      SELECT * FROM (${mine(userId)}) m
       ORDER BY m."createdAt" DESC, m."id" DESC LIMIT ${LATEST}`,
  ]);
  return {
    unread: counts[0]?.unread ?? 0,
    criticalUnread: counts[0]?.critical ?? 0,
    latest: latest.map(toDto),
  };
}

export interface ListInput {
  view: View;
  category?: Category;
  priority?: Priority;
  search?: string;
  page: number;
}

export async function listNotifications(userId: string, input: ListInput): Promise<NotificationPage> {
  const filters: Prisma.Sql[] = [Prisma.sql`TRUE`];
  if (input.view === "unread") filters.push(Prisma.sql`NOT m."read"`);
  if (input.view === "read") filters.push(Prisma.sql`m."read"`);
  if (input.category) filters.push(Prisma.sql`m."category"::text = ${input.category}`);
  if (input.priority) filters.push(Prisma.sql`m."priority"::text = ${input.priority}`);
  if (input.search) {
    // The wildcard characters are matched as typed.
    const term = `%${input.search.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push(Prisma.sql`(m."title" ILIKE ${term} OR m."body" ILIKE ${term} OR m."reference" ILIKE ${term})`);
  }
  const where = Prisma.join(filters, " AND ");
  const offset = (input.page - 1) * PAGE_SIZE;

  const [counts, rows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number; unread: number; matching: number }>>`
      SELECT COUNT(*)::int AS "total",
             (COUNT(*) FILTER (WHERE NOT m."read"))::int AS "unread",
             (COUNT(*) FILTER (WHERE ${where}))::int AS "matching"
        FROM (${mine(userId)}) m`,
    prisma.$queryRaw<Row[]>`
      SELECT * FROM (${mine(userId)}) m WHERE ${where}
       ORDER BY m."createdAt" DESC, m."id" DESC LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
  ]);

  const { total, unread, matching } = counts[0] ?? { total: 0, unread: 0, matching: 0 };
  return { items: rows.map(toDto), total, unread, matching, page: input.page, pageSize: PAGE_SIZE };
}
