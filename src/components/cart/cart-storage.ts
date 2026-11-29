/**
 * Where a cart is kept in the browser: one per account, so people sharing a
 * computer or switching accounts never see each other's pieces.
 */
import type { CartItem } from "./CartProvider";

/** The single cart every account on a browser used to share. */
const SHARED_KEY = "lavishindia_cart_v1";
const GUEST = "guest";
const keyFor = (owner: string) => `lavishindia_cart_v2:${owner}`;

export interface Cart {
  /** Null until we know who is signed in. */
  owner: string | null;
  items: CartItem[];
}

export const guestOr = (userId: string | undefined) => userId ?? GUEST;

function read(key: string): CartItem[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const sameLine = (a: CartItem, b: CartItem) =>
  a.id === b.id && (a.variantId ?? null) === (b.variantId ?? null);

/** `extra` added to `base`; a piece in both keeps the larger quantity. */
function merge(base: CartItem[], extra: CartItem[]): CartItem[] {
  const result = [...base];
  for (const item of extra) {
    const at = result.findIndex((x) => sameLine(x, item));
    if (at < 0) result.push(item);
    else result[at] = { ...result[at], qty: Math.max(result[at].qty, item.qty) };
  }
  return result;
}

/**
 * The cart to show once `owner` is the person using the browser. Changes
 * nothing in storage, so it is safe to run twice.
 */
export function cartFor(owner: string, previous: Cart): Cart {
  if (previous.owner === owner) return previous;
  // Signing out, or a signed-out visit: never another person's pieces. The old
  // shared cart could only be filled while signed in, so it is not a guest's.
  if (owner === GUEST) return { owner, items: read(keyFor(GUEST)) };
  // Signing in brings along what was added in the moment before the sign-in
  // took effect, and adopts the old shared cart the first time.
  const arriving = previous.owner === GUEST ? previous.items : read(keyFor(GUEST));
  return { owner, items: merge(merge(read(keyFor(owner)), read(SHARED_KEY)), arriving) };
}

export function saveCart({ owner, items }: Cart): void {
  if (!owner) return;
  try {
    window.localStorage.setItem(keyFor(owner), JSON.stringify(items));
    window.localStorage.removeItem(SHARED_KEY);
    // Once an account has taken the guest pieces, they are no longer a guest's.
    if (owner !== GUEST) window.localStorage.removeItem(keyFor(GUEST));
  } catch {
    // Storage can be full or blocked; the cart then lasts for this visit.
  }
}
