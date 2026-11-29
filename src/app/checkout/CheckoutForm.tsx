"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useCart } from "@/lib/cart";
import { inr } from "@/lib/shop";

export function CheckoutForm({ defaults }: { defaults: { name: string; phone: string } }) {
  const router = useRouter();
  const { items, total, clear } = useCart();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setErr("");
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { data, error } = await createClient().rpc("place_order", {
      p_items: items.map((i) => ({ id: i.id, qty: i.qty })),
      p_name: String(f.get("name")),
      p_phone: String(f.get("phone")),
      p_address: String(f.get("address")),
      p_note: String(f.get("note") ?? ""),
    });
    if (error) {
      setBusy(false);
      const m = error.message;
      return setErr(/violates check constraint/.test(m) ? "Please check your name (2+ letters), phone (10 digits) and where to meet." : m);
    }
    clear();
    router.replace(`/orders?placed=${data}`);
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-md px-6 pt-24 text-center">
        <p className="text-5xl">🛒</p><p className="mt-3 font-bold">Your cart is empty</p>
        <Link href="/market" className="btn mt-4">Browse the market</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-[#faf7f7] pb-36">
      <header className="flex items-center gap-3 bg-white px-4 py-3">
        <Link href="/cart" className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-xl" aria-label="Back">‹</Link>
        <h1 className="text-xl font-extrabold">Place order</h1>
      </header>

      <form id="checkout" onSubmit={onSubmit} className="space-y-4 px-4 pt-4">
        <section className="rounded-2xl border border-line bg-white p-4">
          <p className="font-bold">Your items</p>
          <ul className="mt-2 space-y-1 text-sm">
            {items.map((i) => <li key={i.id} className="flex justify-between gap-3"><span className="min-w-0 truncate">{i.qty} × {i.title}</span><b>{inr(i.qty * i.price)}</b></li>)}
          </ul>
          <div className="mt-2 flex justify-between border-t border-line pt-2 font-bold"><span>Total</span><span>{inr(total)}</span></div>
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
          <p className="font-bold">Who should the maker contact?</p>
          <div><label className="label" htmlFor="name">Your name</label><input id="name" name="name" className="input" defaultValue={defaults.name} required minLength={2} maxLength={80} autoComplete="name" /></div>
          <div><label className="label" htmlFor="phone">Phone / WhatsApp</label><input id="phone" name="phone" type="tel" inputMode="tel" className="input" defaultValue={defaults.phone} required pattern="[0-9+ \-]{10,15}" placeholder="98765 43210" autoComplete="tel" /></div>
          <div><label className="label" htmlFor="address">Where can you collect it?</label><input id="address" name="address" className="input" required minLength={5} maxLength={300} placeholder="e.g. RIT campus, Block C canteen" /></div>
          <div><label className="label" htmlFor="note">Note for the maker <span className="text-muted">(optional)</span></label><input id="note" name="note" className="input" maxLength={300} /></div>
          <p className="text-xs leading-snug text-muted">Your name, phone and meeting place are shared only with the makers whose items are in this order, and with Evol.</p>
        </section>

        <section className="rounded-2xl bg-tint p-4 text-sm leading-snug">
          <p className="font-bold">No payment now</p>
          <p className="text-muted">The maker confirms, arranges the hand-over, and you pay them by UPI when you receive it.</p>
        </section>
        {err && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{err}</p>}
      </form>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-4 pb-[calc(16px+env(safe-area-inset-bottom))] backdrop-blur">
        <button form="checkout" className="btn mx-auto flex h-14 w-full max-w-md justify-between text-base" disabled={busy}>
          <span>{inr(total)}</span><span>{busy ? "Placing…" : "Place order ›"}</span>
        </button>
      </div>
    </main>
  );
}
