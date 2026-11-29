import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUserId } from "@/lib/auth";
import { inr } from "@/lib/shop";
import { setItemStatus } from "@/app/orders-actions";

export const metadata = { title: "My orders" };

export const statusTone: Record<string, string> = {
  placed: "bg-amber-100 text-amber-800", confirmed: "bg-blue-100 text-blue-800",
  delivered: "bg-green-100 text-green-800", cancelled: "bg-line text-muted",
};
export const statusLabel: Record<string, string> = { placed: "Waiting for maker", confirmed: "Confirmed", delivered: "Delivered", cancelled: "Cancelled" };

type Item = { id: string; order_id: string; title: string; price_inr: number; qty: number; status: string };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ placed?: string; error?: string }> }) {
  const { placed, error } = await searchParams;
  const uid = await getUserId();
  if (!uid) redirect("/login?next=/orders");
  const supabase = await createClient();
  const { data: orders } = await supabase.from("orders").select("id,total_inr,created_at,address").eq("buyer_id", uid).order("created_at", { ascending: false }).limit(30);
  const { data: items } = (orders ?? []).length
    ? await supabase.from("order_items").select("id,order_id,title,price_inr,qty,status").in("order_id", orders!.map((o) => o.id))
    : { data: [] as Item[] };
  const mine = new Map<string, Item[]>();
  (items ?? []).forEach((i) => mine.set(i.order_id, [...(mine.get(i.order_id) ?? []), i]));

  return (
    <>
      <header className="px-5 pt-6">
        <Link href="/more" className="text-sm font-semibold text-evol">‹ More</Link>
        <h1 className="mt-1 text-[28px] font-bold leading-none tracking-tight">My orders</h1>
      </header>
      <section className="space-y-3 px-5 pt-4">
        {placed && <div className="rounded-2xl bg-green-50 p-4 text-sm text-green-900"><p className="font-bold">🎉 Order placed!</p><p>The maker will confirm and contact you. You pay them when you receive it.</p></div>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{error}</p>}
        {(orders ?? []).length === 0 && (
          <div className="card text-center text-sm text-muted"><p className="text-4xl">📦</p><p className="mt-2 font-semibold text-ink">No orders yet</p><Link href="/market" className="btn btn-sm mt-3">Browse the market</Link></div>
        )}
        {(orders ?? []).map((o) => (
          <div key={o.id} className="card">
            <div className="flex items-center justify-between text-xs text-muted">
              <span>{new Date(o.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })} · #{o.id.slice(0, 6).toUpperCase()}</span>
              <b className="text-sm text-ink">{inr(o.total_inr)}</b>
            </div>
            <ul className="mt-2 divide-y divide-line">
              {(mine.get(o.id) ?? []).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0"><p className="truncate font-semibold">{i.qty} × {i.title}</p><span className={`chip mt-0.5 ${statusTone[i.status]}`}>{statusLabel[i.status]}</span></div>
                  {i.status === "placed" && (
                    <form action={setItemStatus}><input type="hidden" name="item" value={i.id} /><input type="hidden" name="status" value="cancelled" /><button className="btn-ghost btn-sm text-evol">Cancel</button></form>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-xs text-muted">Meet at: {o.address}</p>
          </div>
        ))}
      </section>
    </>
  );
}
