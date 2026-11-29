"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = { id: string; title: string; price: number; image: string | null; emoji: string; stock: number; qty: number };
type Product = Omit<CartItem, "qty">;

type Ctx = {
  items: CartItem[];
  count: number;
  total: number;
  qtyOf: (id: string) => number;
  add: (p: Product) => void;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
};

const CartContext = createContext<Ctx | null>(null);
const KEY = "evol_cart_v1";
export const MAX_PER_ITEM = 10;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from localStorage after mount (avoids SSR mismatch)
      if (raw) setItems((JSON.parse(raw) as CartItem[]).filter((i) => i?.id && i.qty > 0).slice(0, 20));
    } catch { /* private mode: cart just lives in memory */ }
  }, []);

  const persist = useCallback((next: CartItem[]) => {
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  }, []);

  const add = useCallback((p: Product) => setItems((cur) => {
    const found = cur.find((i) => i.id === p.id);
    const cap = Math.min(MAX_PER_ITEM, p.stock);
    if (found) return persist(cur.map((i) => (i.id === p.id ? { ...i, ...p, qty: Math.min(cap, i.qty + 1) } : i)));
    if (cap < 1) return cur;
    return persist([...cur, { ...p, qty: 1 }]);
  }), [persist]);

  const setQty = useCallback((id: string, qty: number) => setItems((cur) =>
    persist(cur.flatMap((i) => (i.id !== id ? [i] : qty <= 0 ? [] : [{ ...i, qty: Math.min(qty, MAX_PER_ITEM, i.stock) }])))), [persist]);

  const clear = useCallback(() => setItems(persist([])), [persist]);

  const value = useMemo<Ctx>(() => ({
    items,
    count: items.reduce((s, i) => s + i.qty, 0),
    total: items.reduce((s, i) => s + i.qty * i.price, 0),
    qtyOf: (id) => items.find((i) => i.id === id)?.qty ?? 0,
    add, setQty, clear,
  }), [items, add, setQty, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const c = useContext(CartContext);
  if (!c) throw new Error("useCart must be used inside CartProvider");
  return c;
}
