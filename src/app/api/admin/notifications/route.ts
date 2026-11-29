import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiHandler } from "@/lib/api-handler";
import { requireAdmin } from "@/lib/require-admin";
import { applyAction, CATEGORIES, listNotifications, PRIORITIES, VIEWS } from "@/modules/notifications";

export const dynamic = "force-dynamic";

const listSchema = z.object({
  view: z.enum(VIEWS).catch("all"),
  category: z.enum(CATEGORIES).optional().catch(undefined),
  priority: z.enum(PRIORITIES).optional().catch(undefined),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const actionSchema = z.object({
  action: z.enum(["read", "unread", "delete", "readAll", "clearRead"]),
  ids: z.array(z.string().min(1).max(60)).max(100).optional(),
});

// GET /api/admin/notifications — one page of the signed-in admin's list
export const GET = apiHandler(async (req: NextRequest) => {
  const admin = await requireAdmin();
  const input = listSchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return NextResponse.json(await listNotifications(admin.id, input));
});

// POST /api/admin/notifications — mark read or unread, delete, clear
export const POST = apiHandler(async (req: NextRequest) => {
  const admin = await requireAdmin();
  const { action, ids } = actionSchema.parse(await req.json());
  return NextResponse.json({ changed: await applyAction(admin.id, action, ids) });
});
