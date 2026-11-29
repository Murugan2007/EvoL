import { setItemStatus } from "@/app/orders-actions";
import { inr } from "@/lib/shop";

export type SellerItem = { id: string; order_id: string; title: string; price_inr: number; qty: number; status: string; maker_id: string };
export type SellerOrder = { id: string; buyer_name: string; phone: string; address: string; note: string | null; created_at: string };

const tone: Record<string, string> = { placed: "bg-amber-100 text-amber-800", confirmed: "bg-blue-100 text-blue-800", delivered: "bg-green-100 text-green-800", cancelled: "bg-line text-muted" };
const label: Record<string, string> = { placed: "New", confirmed: "Confirmed", delivered: "Delivered", cancelled: "Cancelled" };

function Act({ item, status, back, children, ghost }: { item: string; status: string; back: string; children: React.ReactNode; ghost?: boolean }) {
  return (
    <form action={setItemStatus}>
      <input type="hidden" name="item" value={item} /><input type="hidden" name="status" value={status} /><input type="hidden" name="back" value={back} />
      <button className={`${ghost ? "btn-ghost text-evol" : "btn"} btn-sm`}>{children}</button>
    </form>
  );
}

export function SellerOrders({ items, orders, back, error, showMaker }: { items: SellerItem[]; orders: SellerOrder[]; back: string; error?: string; showMaker?: Map<string, string> }) {
  const byOrder = new Map<string, SellerItem[]>();
  items.forEach((i) => byOrder.set(i.order_id, [...(byOrder.get(i.order_id) ?? []), i]));
  const list = orders.filter((o) => byOrder.has(o.id));
  return (
    <div className="space-y-3">
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{error}</p>}
      {list.length === 0 && <p className="card text-sm text-muted">No orders yet. They’ll show up here the moment someone buys.</p>}
      {list.map((o) => (
        <div key={o.id} className="card space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted">
            <span>{new Date(o.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · #{o.id.slice(0, 6).toUpperCase()}</span>
          </div>
          <div className="rounded-xl bg-[#faf7f7] p-3 text-sm">
            <p className="font-bold">{o.buyer_name}</p>
            <a href={`tel:${o.phone.replace(/[^0-9+]/g, "")}`} className="font-semibold text-evol">{o.phone}</a>
            <p className="text-muted">Meet at: {o.address}</p>
            {o.note && <p className="text-muted">Note: {o.note}</p>}
          </div>
          <ul className="divide-y divide-line">
            {byOrder.get(o.id)!.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="font-semibold">{i.qty} × {i.title} <span className="text-muted">· {inr(i.price_inr * i.qty)}</span></p>
                  <span className={`chip ${tone[i.status]}`}>{label[i.status]}</span>
                  {showMaker?.get(i.maker_id) && <span className="ml-2 text-xs text-muted">Maker: {showMaker.get(i.maker_id)}</span>}
                </div>
                <div className="flex gap-2">
                  {i.status === "placed" && <Act item={i.id} status="confirmed" back={back}>Confirm</Act>}
                  {i.status === "confirmed" && <Act item={i.id} status="delivered" back={back}>Mark delivered</Act>}
                  {(i.status === "placed" || i.status === "confirmed") && <Act item={i.id} status="cancelled" back={back} ghost>Cancel</Act>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
