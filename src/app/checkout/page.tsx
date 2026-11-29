import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getUserId } from "@/lib/auth";
import { CheckoutForm } from "./CheckoutForm";

export const metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  if (!(await getUserId())) redirect("/login?next=/checkout");
  const profile = await getProfile();
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("phone").eq("id", profile?.id ?? "").maybeSingle();
  return <CheckoutForm defaults={{ name: profile?.full_name ?? "", phone: p?.phone ?? "" }} />;
}
