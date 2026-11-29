"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { cartFor, guestOr, saveCart, type Cart } from "./cart-storage";

export type CartItem = {
  id: string;
  name: string;
  price: number; // in currency unit (₹)
  image?: string | null;
  variantId?: string | null;
  /** Human-readable variant description (e.g. "Multi Color - Gold") shown in cart/checkout UI instead of the raw variant id. */
  variantLabel?: string | null;
  qty: number;
};

type CartState = {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "qty"> & { qty?: number }) => void;
  removeItem: (id: string, variantId?: string | null) => void;
  updateQty: (id: string, qty: number, variantId?: string | null) => void;
  clear: () => void;
  totalCount: number;
  totalPrice: number;
};

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const owner = status === "loading" ? null : guestOr(session?.user?.id);
  const [cart, setCart] = useState<Cart>({ owner: null, items: [] });
  const { items } = cart;
  const setItems = (change: (prev: CartItem[]) => CartItem[]) =>
    setCart((prev) => ({ ...prev, items: change(prev.items) }));

  // Switch carts whenever the person signed in changes.
  useEffect(() => {
    if (owner) setCart((prev) => cartFor(owner, prev));
  }, [owner]);

  useEffect(() => saveCart(cart), [cart]);

  const addItem: CartState["addItem"] = (item) => {
    setItems((prev) => {
      const keyMatch = (x: CartItem) =>
        x.id === item.id && (x.variantId ?? null) === (item.variantId ?? null);
      const existing = prev.findIndex(keyMatch);
      if (existing >= 0) {
        const copy = [...prev];
        copy[existing] = {
          ...copy[existing],
          qty: copy[existing].qty + (item.qty ?? 1),
        };
        return copy;
      }
      return [...prev, { ...item, qty: item.qty ?? 1 }];
    });
  };

  const removeItem: CartState["removeItem"] = (id, variantId = null) => {
    setItems((prev) =>
      prev.filter(
        (x) => !(x.id === id && (x.variantId ?? null) === (variantId ?? null))
      )
    );
  };

  const updateQty: CartState["updateQty"] = (id, qty, variantId = null) => {
    setItems((prev) =>
      prev
        .map((x) =>
          x.id === id && (x.variantId ?? null) === (variantId ?? null)
            ? { ...x, qty }
            : x
        )
        .filter((x) => x.qty > 0)
    );
  };

  const clear = () => setItems(() => []);

  const { totalCount, totalPrice } = useMemo(() => {
    const count = items.reduce((sum, x) => sum + x.qty, 0);
    const price = items.reduce((sum, x) => sum + x.qty * x.price, 0);
    return { totalCount: count, totalPrice: price };
  }, [items]);

  const value: CartState = {
    items,
    addItem,
    removeItem,
    updateQty,
    clear,
    totalCount,
    totalPrice,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartContext() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCartContext must be used within CartProvider");
  return ctx;
}
