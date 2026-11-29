import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiHandler } from "@/lib/api-handler";
import { requireAdmin } from "@/lib/require-admin";
import { pushPublicKey, removeSubscription, saveSubscription, sendTestPush } from "@/modules/notifications/push";

export const dynamic = "force-dynamic";

// The server later calls this address, so only a real https push service is
// accepted — never a plain or local one.
const endpoint = z
  .string()
  .url()
  .max(1000)
  .refine((value) => {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.includes(".") && !/^[\d.]+$/.test(url.hostname);
  }, "Not a push service address");

const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

// GET — the public key a browser needs to subscribe; null when push is off
export const GET = apiHandler(async () => {
  await requireAdmin();
  return NextResponse.json({ publicKey: pushPublicKey() });
});

// POST — allow this device, or send it a test alert
export const POST = apiHandler(async (req: NextRequest) => {
  const admin = await requireAdmin();
  const body = await req.json();
  if (body?.test === true) {
    return NextResponse.json({ delivered: await sendTestPush(admin.id) });
  }
  await saveSubscription(admin.id, subscribeSchema.parse(body), req.headers.get("user-agent"));
  return NextResponse.json({ subscribed: true });
});

// DELETE — stop alerts on this device
export const DELETE = apiHandler(async (req: NextRequest) => {
  const admin = await requireAdmin();
  const body = z.object({ endpoint }).parse(await req.json());
  await removeSubscription(admin.id, body.endpoint);
  return NextResponse.json({ subscribed: false });
});
