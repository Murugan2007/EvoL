"use client";

import Link from "next/link";
import { useCart } from "@/lib/cart";
import { inr } from "@/lib/shop";
import { AddButton } from "@/components/CartUi";

export default function CartPage() {
  const { items, total, count, clear } = useCart();
  return (
    <main className="mx-auto min-h-dvh max-w-md bg-[#faf7f7] pb-32">
      <header className="sticky top-0 z-20 flex items-center gap-3 bg-white/95 px-4 py-3 backdrop-blur">
        <Link href="/market" className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-xl" aria-label="Back">‹</Link>
        <h1 className="text-xl font-extrabold">Your cart</h1>
        {count > 0 && <button onClick={clear} className="ml-auto text-sm font-semibold text-muted">Clear</button>}
      </header>

      {items.length === 0 ? (
        <section className="px-6 pt-20 text-center">
          <p className="text-6xl">🛒</p>
          <p className="mt-3 text-lg font-bold">Your cart is empty</p>
          <p className="mt-1 text-sm text-muted">Gadgets and kits from student makers are waiting.</p>
          <Link href="/market" className="btn mt-5">Browse the market</Link>
        </section>
      ) : (
        <>
          <ul className="mt-3 space-y-2 px-4">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3">
                <Link href={`/market/${i.id}`} className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#fde9e9]">
                  {i.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={i.image} alt="" className="h-full w-full object-cover" />
                    : <span className="flex h-full items-center justify-center text-3xl">{i.emoji}</span>}
                </Link>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[14px] font-semibold leading-tight">{i.title}</p>
                  <p className="mt-1 font-bold">{inr(i.price)}</p>
                </div>
                <AddButton product={{ id: i.id, title: i.title, price: i.price, image: i.image, emoji: i.emoji, stock: i.stock }} />
              </li>
            ))}
          </ul>

          <section className="mx-4 mt-4 rounded-2xl border border-line bg-white p-4 text-sm">
            <div className="flex justify-between"><span className="text-muted">Items ({count})</span><b>{inr(total)}</b></div>
            <div className="mt-1.5 flex justify-between"><span className="text-muted">Pay now</span><b>₹0</b></div>
            <div className="mt-2 border-t border-line pt-2 text-xs leading-snug text-muted">You pay the maker directly (UPI) after they confirm your order and hand it over. Prices and stock are re-checked when you place the order.</div>
          </section>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-4 pb-[calc(16px+env(safe-area-inset-bottom))] backdrop-blur">
            <Link href="/checkout" className="btn mx-auto flex h-14 max-w-md justify-between text-base">
              <span>{inr(total)}</span><span>Place order ›</span>
            </Link>
          </div>
        </>
      )}
    </main>
  );
}
