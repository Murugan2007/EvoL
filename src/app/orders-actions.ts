"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserId } from "@/lib/auth";

/** Buyer cancel / maker confirm+deliver+cancel / admin. The database decides who may do what. */
export async function setItemStatus(formData: FormData) {
  if (!(await getUserId())) redirect("/login");
  const back = String(formData.get("back") ?? "/orders");
  const safeBack = ["/orders", "/maker/orders", "/admin/orders"].includes(back) ? back : "/orders";
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_item_status", { p_item: String(formData.get("item")), p_status: String(formData.get("status")) });
  revalidatePath("/orders");
  revalidatePath("/maker/orders");
  revalidatePath("/admin/orders");
  revalidatePath("/market");
  redirect(error ? `${safeBack}?error=${encodeURIComponent(error.message)}` : safeBack);
}
