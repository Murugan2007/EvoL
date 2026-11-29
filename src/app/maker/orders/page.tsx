import { createClient } from "@/lib/supabase/server";
import { requireMaker } from "@/lib/auth";
import { SellerOrders, type SellerItem, type SellerOrder } from "@/components/SellerOrders";

export const metadata = { title: "Orders" };

export default async function MakerOrders({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const me = await requireMaker();
  const supabase = await createClient();
  const { data: items } = await supabase.from("order_items").select("id,order_id,title,price_inr,qty,status,maker_id").eq("maker_id", me.id).order("id", { ascending: false }).limit(200);
  const ids = [...new Set((items ?? []).map((i) => i.order_id))];
  const { data: orders } = ids.length
    ? await supabase.from("orders").select("id,buyer_name,phone,address,note,created_at").in("id", ids).order("created_at", { ascending: false })
    : { data: [] };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Orders</h1>
      <p className="text-sm text-muted">Confirm an order, call the buyer to arrange the hand-over, collect the UPI payment when they receive it, then mark it delivered.</p>
      <SellerOrders items={(items ?? []) as SellerItem[]} orders={(orders ?? []) as SellerOrder[]} back="/maker/orders" error={error} />
    </div>
  );
}
