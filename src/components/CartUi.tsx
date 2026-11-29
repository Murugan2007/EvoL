"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MAX_PER_ITEM, useCart, type CartItem } from "@/lib/cart";
import { inr } from "@/lib/shop";
import { Icon } from "./Icons";

type Product = Omit<CartItem, "qty">;

/** ADD button that turns into a − 1 + stepper, like a quick-commerce app. */
export function AddButton({ product, big }: { product: Product; big?: boolean }) {
  const { qtyOf, add, setQty } = useCart();
  const qty = qtyOf(product.id);
  const size = big ? "h-12 text-lg" : "h-9 text-[15px]";
  if (product.stock <= 0) return <span className={`inline-flex items-center rounded-lg bg-line px-3 text-sm font-bold text-muted ${big ? "h-12" : "h-9"}`}>Sold out</span>;
  if (qty === 0) {
    return (
      <button type="button" onClick={(e) => { e.preventDefault(); add(product); }}
        className={`${size} min-w-[72px] rounded-lg border border-evol bg-white px-4 font-extrabold tracking-wide text-evol shadow-sm transition active:scale-95 active:bg-tint`}>
        ADD
      </button>
    );
  }
  const maxed = qty >= Math.min(MAX_PER_ITEM, product.stock);
  return (
    <div className={`${size} inline-flex min-w-[88px] items-center justify-between overflow-hidden rounded-lg bg-evol font-extrabold text-white shadow-sm`} onClick={(e) => e.preventDefault()}>
      <button type="button" aria-label="Remove one" className="h-full px-3 transition active:bg-black/20" onClick={() => setQty(product.id, qty - 1)}>−</button>
      <span className="min-w-5 text-center tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" aria-label="Add one more" disabled={maxed} className="h-full px-3 transition active:bg-black/20 disabled:opacity-40" onClick={() => add(product)}>+</button>
    </div>
  );
}

/** Floating "N items · ₹X  View cart" bar above the bottom navigation. */
export function CartBar() {
  const { count, total, items } = useCart();
  const path = usePathname();
  if (count === 0 || !(path === "/market" || path.startsWith("/market"))) return null;
  return (
    <Link href="/cart" className="fixed inset-x-0 bottom-[76px] z-30 mx-auto flex w-[calc(100%-24px)] max-w-md items-center justify-between rounded-2xl bg-evol px-4 py-3 text-white shadow-[0_8px_24px_rgba(217,31,38,.4)] transition active:scale-[.99] pb-[calc(12px)]" aria-label="View cart">
      <span className="flex items-center gap-3">
        <span className="flex -space-x-2">
          {items.slice(0, 3).map((i) => (
            <span key={i.id} className="h-9 w-9 overflow-hidden rounded-full border-2 border-evol bg-white">
              {i.image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={i.image} alt="" className="h-full w-full object-cover" />
                : <span className="flex h-full items-center justify-center text-base">{i.emoji}</span>}
            </span>
          ))}
        </span>
        <span className="leading-tight"><b className="block text-[15px]">{count} item{count > 1 ? "s" : ""}</b><span className="text-sm text-white/85">{inr(total)}</span></span>
      </span>
      <span className="flex items-center gap-1 font-bold">View cart <Icon name="chevron" className="h-4 w-4" /></span>
    </Link>
  );
}

/** Header cart icon with a count badge. */
export function CartIcon() {
  const { count } = useCart();
  return (
    <Link href="/cart" className="relative flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white shadow-sm" aria-label={`Cart, ${count} items`}>
      <Icon name="bag" className="h-5 w-5" />
      {count > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-evol px-1 text-[11px] font-bold text-white">{count}</span>}
    </Link>
  );
}
