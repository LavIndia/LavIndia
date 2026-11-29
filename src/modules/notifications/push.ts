/**
 * Alerts to an administrator's phone or computer, dashboard open or not.
 *
 * Standard Web Push (VAPID): the browser's own push service delivers it, with
 * no paid account. Only Critical and High notifications are pushed.
 *
 * Sending happens after the business transaction has committed. Rows are
 * claimed with one UPDATE before sending, so two requests finishing together
 * never push the same alert twice.
 */
import webpush from "web-push";
import { prisma } from "../_shared/db";

export interface DeviceSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

interface PushPayload {
  title: string;
  body: string;
  href: string;
  tag: string;
  critical: boolean;
}

interface Target {
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Null until both keys are set; push is then simply off. */
export function pushPublicKey(): string | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  return publicKey && process.env.VAPID_PRIVATE_KEY?.trim() ? publicKey : null;
}

function vapidDetails() {
  return {
    subject: process.env.VAPID_SUBJECT?.trim() || "https://shoplavindia.com",
    publicKey: process.env.VAPID_PUBLIC_KEY!.trim(),
    privateKey: process.env.VAPID_PRIVATE_KEY!.trim(),
  };
}

export async function saveSubscription(userId: string, device: DeviceSubscription, userAgent: string | null) {
  const data = { userId, p256dh: device.keys.p256dh, auth: device.keys.auth, userAgent };
  await prisma.pushSubscription.upsert({
    where: { endpoint: device.endpoint },
    create: { endpoint: device.endpoint, ...data },
    update: data,
  });
}

export async function removeSubscription(userId: string, endpoint: string) {
  await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
}

/** Only devices belonging to people who are still administrators. */
function adminDevices(userId?: string) {
  return prisma.$queryRaw<Target[]>`
    SELECT s."userId", s."endpoint", s."p256dh", s."auth"
      FROM "push_subscriptions" s
      JOIN "users" u ON u."id" = s."userId" AND u."role" = 'ADMIN'
     WHERE (${userId ?? null}::text IS NULL OR s."userId" = ${userId ?? null})`;
}

/** Sends to one device. A subscription the push service has retired is dropped. */
async function send(target: Target, payload: PushPayload): Promise<boolean> {
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload),
      { vapidDetails: vapidDetails(), TTL: 86_400, urgency: "high", timeout: 10_000 },
    );
    return true;
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await prisma.pushSubscription.deleteMany({ where: { endpoint: target.endpoint } });
    } else {
      console.error("Push delivery failed:", status ?? error);
    }
    return false;
  }
}

/** Pushes whatever urgent has not been pushed yet. Never throws. */
export async function dispatchPendingPush(): Promise<number> {
  if (!pushPublicKey()) return 0;
  try {
    const pending = await prisma.$queryRaw<
      Array<{ id: string; title: string; body: string; href: string | null; priority: string; actorId: string | null }>
    >`
      UPDATE "notifications" SET "pushedAt" = now()
       WHERE "id" IN (
         SELECT "id" FROM "notifications"
          WHERE "pushedAt" IS NULL
            AND "priority" IN ('CRITICAL', 'HIGH')
            AND "createdAt" > (now() AT TIME ZONE 'UTC') - interval '1 day'
          ORDER BY "createdAt" LIMIT 20
          FOR UPDATE SKIP LOCKED)
      RETURNING "id", "title", "body", "href", "priority", "actorId"`;
    if (pending.length === 0) return 0;

    const devices = await adminDevices();
    const results = await Promise.all(
      pending.flatMap((n) =>
        devices
          .filter((d) => d.userId !== n.actorId)
          .map((d) =>
            send(d, { title: n.title, body: n.body, href: n.href ?? "/admin/notifications", tag: n.id, critical: n.priority === "CRITICAL" }),
          ),
      ),
    );
    return results.filter(Boolean).length;
  } catch (error) {
    console.error("Push dispatch failed:", error);
    return 0;
  }
}

/** Lets an admin confirm their devices receive alerts. Returns how many did. */
export async function sendTestPush(userId: string): Promise<number> {
  if (!pushPublicKey()) return 0;
  const devices = await adminDevices(userId);
  const results = await Promise.all(
    devices.map((d) =>
      send(d, { title: "Alerts are on", body: "New orders will appear like this.", href: "/admin/notifications", tag: "test", critical: false }),
    ),
  );
  return results.filter(Boolean).length;
}
