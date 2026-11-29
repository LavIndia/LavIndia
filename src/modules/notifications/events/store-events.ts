/**
 * The wording, priority and link of customer, review, product, stock and offer
 * notifications.
 */
import type { NewNotification } from "../types";

const search = (path: string, term: string) => `${path}?search=${encodeURIComponent(term)}`;

export interface StockRef {
  movementId: string;
  label: string;
  sku: string | null;
  available: number;
}

function stock(s: StockRef, kind: "low" | "out" | "back"): NewNotification {
  const titles = { low: "Low stock", out: "Out of stock", back: "Back in stock" };
  return {
    type: `inventory.${kind}`,
    category: "INVENTORY",
    priority: kind === "back" ? "NORMAL" : "HIGH",
    title: titles[kind],
    body: [s.label, s.sku, `${s.available} available`].filter(Boolean).join(" · "),
    reference: s.sku ?? s.label,
    href: search("/admin/inventory/stock", s.sku ?? s.label),
    dedupeKey: `inventory.${kind}:${s.movementId}`,
  };
}

function product(
  kind: "created" | "updated" | "removed",
  p: { id: string; name: string; note?: string },
  actorId: string | null | undefined,
  key: string,
): NewNotification {
  const titles = { created: "Product added", updated: "Product updated", removed: "Product removed" };
  return {
    type: `product.${kind}`,
    category: "PRODUCTS",
    priority: "NORMAL",
    title: titles[kind],
    body: [p.name, p.note].filter(Boolean).join(" · "),
    reference: p.name,
    href: kind === "removed" ? "/admin/products" : `/admin/products/${p.id}/edit`,
    actorId,
    dedupeKey: key,
  };
}

export const storeEvents = {
  customerRegistered: (c: { id: string; name: string | null; contact: string | null }): NewNotification => ({
    type: "customer.registered",
    category: "CUSTOMERS",
    priority: "NORMAL",
    title: "New customer",
    body: [c.name, c.contact].filter(Boolean).join(" · ") || "A new account was created",
    reference: c.name ?? c.contact,
    href: c.contact || c.name ? `/admin/customers?q=${encodeURIComponent((c.contact || c.name)!)}` : "/admin/customers",
    actorId: c.id,
    dedupeKey: `customer.registered:${c.id}`,
  }),

  review: (r: { id: string; rating: number; comment: string; productName: string; productSlug: string; customerName: string | null }): NewNotification => {
    const negative = r.rating <= 2;
    return {
      type: negative ? "review.negative" : "review.submitted",
      category: "REVIEWS",
      priority: negative ? "HIGH" : "NORMAL",
      title: negative ? "Negative review" : "New review",
      body: [`${r.rating}★ ${r.productName}`, r.customerName, r.comment.slice(0, 160)].filter(Boolean).join(" · "),
      reference: r.productName,
      href: `/product/${r.productSlug}`,
      dedupeKey: `review:${r.id}:${r.rating}`,
    };
  },

  lowStock: (s: StockRef) => stock(s, "low"),
  outOfStock: (s: StockRef) => stock(s, "out"),
  backInStock: (s: StockRef) => stock(s, "back"),

  productCreated: (p: { id: string; name: string }, actorId: string) =>
    product("created", p, actorId, `product.created:${p.id}`),

  /** At most one per product per hour, however many times it is saved. */
  productUpdated: (p: { id: string; name: string; note?: string }, actorId: string) =>
    product("updated", p, actorId, `product.updated:${p.id}:${p.note ?? ""}:${Math.floor(Date.now() / 3_600_000)}`),

  productRemoved: (p: { id: string; name: string }, actorId: string) =>
    product("removed", p, actorId, `product.removed:${p.id}`),

  /** One summary for a whole file, not one alert per row. */
  productsImported: (count: number, actorId: string): NewNotification => ({
    type: "product.imported",
    category: "PRODUCTS",
    priority: "NORMAL",
    title: "Products imported",
    body: `${count} product${count === 1 ? "" : "s"} added by bulk upload`,
    href: "/admin/products",
    actorId,
    dedupeKey: `product.imported:${actorId}:${Date.now()}`,
  }),

  offerCreated: (o: { id: string; name: string }, actorId: string): NewNotification => ({
    type: "offer.created",
    category: "OFFERS",
    priority: "NORMAL",
    title: "Offer created",
    body: o.name,
    reference: o.name,
    href: `/admin/promotions/${o.id}`,
    actorId,
    dedupeKey: `offer.created:${o.id}`,
  }),

  offerLimitReached: (o: { id: string; name: string; limit: "uses" | "budget" }): NewNotification => ({
    type: "offer.limit_reached",
    category: "OFFERS",
    priority: "HIGH",
    title: "Offer has run out",
    body: `${o.name} has reached its ${o.limit === "uses" ? "usage limit" : "budget"}`,
    reference: o.name,
    href: `/admin/promotions/${o.id}`,
    dedupeKey: `offer.limit:${o.id}:${o.limit}`,
  }),
};
