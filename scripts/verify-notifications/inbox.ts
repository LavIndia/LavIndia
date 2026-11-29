/**
 * Recording notifications, and what each administrator then sees and does:
 * dedupe, the savepoint, per-person read state, filters, search and paging.
 */
import { prisma } from "../../src/lib/prisma";
import {
  applyAction,
  bellFeed,
  listNotifications,
  PAGE_SIZE,
  publish,
  type ListInput,
  type NewNotification,
} from "../../src/modules/notifications";
import { dispatchPendingPush } from "../../src/modules/notifications/push";
import { check } from "../verify-helpers";
import { ADMIN_A, ADMIN_B, TAG } from "./fixtures";

const note = (key: string, extra: Partial<NewNotification> = {}): NewNotification => ({
  type: "verify.event",
  category: "ORDERS",
  priority: "NORMAL",
  title: `Verify ${key}`,
  body: "A test event",
  reference: `${TAG}-${key}`,
  dedupeKey: `${TAG}:${key}`,
  ...extra,
});

const countKeys = (prefix: string) =>
  prisma.notification.count({ where: { dedupeKey: { startsWith: `${TAG}:${prefix}` } } });

/** Runs `work` with console.error captured; returns how many lines it logged. */
async function quietly(work: () => Promise<unknown>): Promise<number> {
  const original = console.error;
  let logged = 0;
  console.error = () => void logged++;
  try {
    await work();
  } finally {
    console.error = original;
  }
  return logged;
}

export async function publishing(): Promise<void> {
  console.log("Publishing: one event, one row");
  await publish(prisma, note("dup"));
  await publish(prisma, note("dup", { title: "Second telling" }));
  check("a repeat is skipped", await countKeys("dup"), 1);
  check("the first telling is kept", (await prisma.notification.findUnique({ where: { dedupeKey: `${TAG}:dup` } }))?.title, "Verify dup");
  await publish(prisma, [note("batch1"), note("batch1"), note("batch2"), note("dup")]);
  check("a batch with repeats stores each once", [await countKeys("batch"), await countKeys("dup")], [2, 1]);
  await Promise.all(Array.from({ length: 5 }, () => publish(prisma, note("race"))));
  check("five at once store one", await countKeys("race"), 1);
  await publish(prisma, []);
  check("an empty list is accepted", true, true);

  console.log("Publishing inside a transaction");
  // Postgres refuses a NUL byte, so this insert fails in the database itself.
  const bad = note("bad", { title: "broken \u0000 title" });
  let committed = false;
  const logged = await quietly(() =>
    prisma.$transaction(async (tx) => {
      await publish(tx, note("tx-before"));
      await publish(tx, bad);
      await tx.$queryRaw`SELECT 1`;
      await publish(tx, note("tx-after"));
      committed = true;
    }),
  );
  check("the failed insert is logged", logged, 1);
  check("the transaction carries on and commits", [committed, await countKeys("tx-before"), await countKeys("tx-after")], [true, 1, 1]);
  check("only the bad one is missing", await countKeys("bad"), 0);
  let threw = false;
  await quietly(() => publish(prisma, bad).catch(() => (threw = true)));
  check("a failure outside a transaction does not throw", threw, false);
  await prisma
    .$transaction(async (tx) => {
      await publish(tx, note("rolled"));
      throw new Error("roll back");
    })
    .catch(() => undefined);
  check("a rolled-back event leaves no alert", await countKeys("rolled"), 0);

  console.log("Push with no keys configured");
  const saved = process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  check("nothing is sent", await dispatchPendingPush(), 0);
  if (saved !== undefined) process.env.VAPID_PUBLIC_KEY = saved;
}

const page = (userId: string, search: string, extra: Partial<ListInput> = {}) =>
  listNotifications(userId, { view: "all", page: 1, search, ...extra });
const refs = (items: { reference: string | null }[]) => items.map((i) => i.reference?.slice(TAG.length + 1)).sort();

export async function readState(): Promise<void> {
  console.log("Read state is each administrator's own");
  const before = { a: await bellFeed(ADMIN_A), b: await bellFeed(ADMIN_B) };
  await publish(prisma, [
    note("rs-own", { actorId: ADMIN_A }),
    note("rs-one", { priority: "CRITICAL" }),
    note("rs-two"),
    note("rs-three", { actorId: ADMIN_B }),
  ]);
  const id = async (key: string) =>
    (await prisma.notification.findUniqueOrThrow({ where: { dedupeKey: `${TAG}:${key}` } })).id;
  const [own, one, two, three] = [await id("rs-own"), await id("rs-one"), await id("rs-two"), await id("rs-three")];
  const unread = async (user: string) => refs((await page(user, `${TAG}-rs-`, { view: "unread" })).items);
  const all = async (user: string) => refs((await page(user, `${TAG}-rs-`)).items);

  const after = { a: await bellFeed(ADMIN_A), b: await bellFeed(ADMIN_B) };
  check("own action is not unread to its author", await unread(ADMIN_A), ["rs-one", "rs-three", "rs-two"]);
  check("the other admin's own likewise", await unread(ADMIN_B), ["rs-one", "rs-own", "rs-two"]);
  check("bell counts only unread", [after.a.unread - before.a.unread, after.b.unread - before.b.unread], [3, 3]);
  check("bell counts critical unread", after.a.criticalUnread - before.a.criticalUnread, 1);
  check("bell shows the newest, read flag included", [after.a.latest.length <= 8, after.a.latest.find((n) => n.id === own)?.read, after.a.latest.find((n) => n.id === one)?.read], [true, true, false]);

  check("mark read touches one", await applyAction(ADMIN_A, "read", [one]), 1);
  check("read for A", await unread(ADMIN_A), ["rs-three", "rs-two"]);
  check("still unread for B", await unread(ADMIN_B), ["rs-one", "rs-own", "rs-two"]);
  check("bell critical drops for A only", [(await bellFeed(ADMIN_A)).criticalUnread - before.a.criticalUnread, (await bellFeed(ADMIN_B)).criticalUnread - before.b.criticalUnread], [0, 1]);
  await applyAction(ADMIN_A, "unread", [one, own]);
  check("mark unread works, on own actions too", await unread(ADMIN_A), ["rs-one", "rs-own", "rs-three", "rs-two"]);
  await applyAction(ADMIN_A, "read", [own]);

  await applyAction(ADMIN_A, "delete", [two]);
  check("deleted for A", await all(ADMIN_A), ["rs-one", "rs-own", "rs-three"]);
  check("kept for B", await all(ADMIN_B), ["rs-one", "rs-own", "rs-three", "rs-two"]);
  await applyAction(ADMIN_A, "unread", [two]);
  await applyAction(ADMIN_A, "read", [two]);
  check("a later action does not bring it back", await all(ADMIN_A), ["rs-one", "rs-own", "rs-three"]);
  check("no ids, nothing done", [await applyAction(ADMIN_A, "read"), await applyAction(ADMIN_A, "delete", []), await applyAction(ADMIN_A, "unread", [])], [0, 0, 0]);
  check("an unknown id changes nothing", await applyAction(ADMIN_A, "read", [`${TAG}-nope`]), 0);

  await applyAction(ADMIN_A, "readAll");
  check("read all clears A's unread", [(await bellFeed(ADMIN_A)).unread, await unread(ADMIN_A)], [0, []]);
  check("read all leaves B alone", await unread(ADMIN_B), ["rs-one", "rs-own", "rs-two"]);
  check("read all does not revive a deleted one", await all(ADMIN_A), ["rs-one", "rs-own", "rs-three"]);

  await applyAction(ADMIN_A, "unread", [one]);
  await applyAction(ADMIN_A, "clearRead");
  check("clear read removes only what is read", await all(ADMIN_A), ["rs-one"]);
  check("clear read leaves B's list", await all(ADMIN_B), ["rs-one", "rs-own", "rs-three", "rs-two"]);
  // B has no receipt for rs-three: read only because B caused it.
  await applyAction(ADMIN_B, "clearRead");
  check("clear read includes own untouched actions", await all(ADMIN_B), ["rs-one", "rs-own", "rs-two"]);
  await applyAction(ADMIN_B, "delete", [one, own]);
  check("several deleted at once", [await all(ADMIN_B), await all(ADMIN_A)], [["rs-two"], ["rs-one"]]);
}

export async function listing(): Promise<void> {
  console.log("Filters and search");
  await publish(prisma, [
    note("f-pct", { title: `${TAG} 50% off`, category: "OFFERS", priority: "HIGH" }),
    note("f-plain", { title: `${TAG} 500 off`, category: "OFFERS" }),
    note("f-und", { title: `${TAG} a_b`, category: "INVENTORY", priority: "HIGH" }),
    note("f-axb", { title: `${TAG} axb`, category: "INVENTORY" }),
    note("f-slash", { title: `${TAG} c\\d`, body: `${TAG} Body Words` }),
  ]);
  const found = async (search: string, extra: Partial<ListInput> = {}) => refs((await page(ADMIN_A, search, extra)).items);
  check("% is matched as typed", await found(`${TAG} 50%`), ["f-pct"]);
  check("_ is matched as typed", await found(`${TAG} a_b`), ["f-und"]);
  check("a backslash is matched as typed", await found(`${TAG} c\\d`), ["f-slash"]);
  check("a lone % does not match everything", await found(`${TAG}%`), []);
  check("search ignores case, reads the body", await found(`${TAG} body words`.toUpperCase()), ["f-slash"]);
  check("search reads the reference", await found(`${TAG}-f-axb`), ["f-axb"]);
  check("quotes are only text", await found(`${TAG}' OR '1'='1`), []);
  check("category filter", await found(`${TAG}-f-`, { category: "OFFERS" }), ["f-pct", "f-plain"]);
  check("priority filter", await found(`${TAG}-f-`, { priority: "HIGH" }), ["f-pct", "f-und"]);
  check("category and priority together", await found(`${TAG}-f-`, { category: "INVENTORY", priority: "HIGH" }), ["f-und"]);
  const pct = await prisma.notification.findUniqueOrThrow({ where: { dedupeKey: `${TAG}:f-pct` } });
  await applyAction(ADMIN_A, "read", [pct.id]);
  check("read view", await found(`${TAG}-f-`, { view: "read" }), ["f-pct"]);
  check("unread view", await found(`${TAG}-f-`, { view: "unread" }), ["f-axb", "f-plain", "f-slash", "f-und"]);
  const counted = await page(ADMIN_A, `${TAG}-f-`, { view: "read" });
  const unfiltered = await listNotifications(ADMIN_A, { view: "all", page: 1 });
  check("totals ignore the filter, matching obeys it", [counted.matching, counted.total, counted.unread], [1, unfiltered.total, unfiltered.unread]);
  check("unread count agrees with the bell", unfiltered.unread, (await bellFeed(ADMIN_A)).unread);

  console.log("Paging");
  const many = PAGE_SIZE * 2 + 5;
  await publish(prisma, Array.from({ length: many }, (_, i) => note(`pg-${String(i).padStart(2, "0")}`)));
  const pages = await Promise.all([1, 2, 3, 4].map((n) => page(ADMIN_A, `${TAG}-pg-`, { page: n })));
  check("page sizes", pages.map((p) => p.items.length), [PAGE_SIZE, PAGE_SIZE, 5, 0]);
  check("matching on every page, past the end too", pages.map((p) => p.matching), [many, many, many, many]);
  const seen = pages.flatMap((p) => p.items);
  check("no row twice, none missed", new Set(seen.map((i) => i.id)).size, many);
  const ordered = [...seen].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || (a.id < b.id ? 1 : -1));
  check("newest first, stable", seen.map((i) => i.id), ordered.map((i) => i.id));
}
