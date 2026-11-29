import { createClient } from "@/lib/supabase/server";
import { SellerOrders, type SellerItem, type SellerOrder } from "@/components/SellerOrders";

export const metadata = { title: "Orders" };

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const [{ data: items }, { data: orders }, { data: makers }] = await Promise.all([
    supabase.from("order_items").select("id,order_id,title,price_inr,qty,status,maker_id").order("id", { ascending: false }).limit(300),
    supabase.from("orders").select("id,buyer_name,phone,address,note,created_at").order("created_at", { ascending: false }).limit(100),
    supabase.from("maker_applications").select("user_id,display_name").eq("status", "approved"),
  ]);
  const names = new Map((makers ?? []).map((m) => [m.user_id, m.display_name]));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Every marketplace order. You can step in on any item (confirm, deliver or cancel) if a maker is unresponsive.</p>
      <SellerOrders items={(items ?? []) as SellerItem[]} orders={(orders ?? []) as SellerOrder[]} back="/admin/orders" error={error} showMaker={names} />
    </div>
  );
}
