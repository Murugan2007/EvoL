import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getUserId } from "@/lib/auth";
import { RegisterForm } from "./RegisterForm";

export const metadata = { title: "Register" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ batch?: string }> }) {
  const { batch: batchId } = await searchParams;
  const uid = await getUserId();
  if (!uid) redirect(`/login?next=${encodeURIComponent(batchId ? `/register?batch=${batchId}` : "/register")}`);
  const supabase = await createClient();

  const q = supabase.from("batches").select("id,name,course_title,price_inr,registration_open,is_published");
  const { data: batch } = batchId && /^[0-9a-f-]{36}$/i.test(batchId)
    ? await q.eq("id", batchId).maybeSingle()
    : await q.eq("is_published", true).eq("registration_open", true).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!batch || !batch.registration_open) {
    return <main className="mx-auto max-w-md px-5 py-10"><p>Registration isn&apos;t open right now.</p><Link href="/" className="text-evol">‹ Back</Link></main>;
  }
  if (batch.price_inr === 0) redirect(`/course/${batch.id}`); // free courses join with one tap on the course page
  const { data: existing } = await supabase.from("registrations").select("id").eq("batch_id", batch.id).maybeSingle();
  if (existing) redirect(`/course/${batch.id}`);
  const { data: seats } = await supabase.rpc("seats_left", { p_batch_id: batch.id });
  const { data: profile } = await supabase.from("profiles").select("full_name,phone,college").eq("id", uid).single();

  return (
    <main className="mx-auto max-w-md px-5 pb-16 pt-6">
      <Link href={`/course/${batch.id}`} className="text-sm text-muted">‹ Back</Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">Join {batch.course_title}</h1>
      <p className="text-sm text-muted">{batch.name} · {typeof seats === "number" ? `${Math.max(seats, 0)} seats left` : ""}</p>
      <RegisterForm
        batchId={batch.id}
        userId={uid}
        price={batch.price_inr}
        defaults={{ name: profile?.full_name ?? "", phone: profile?.phone ?? "", college: profile?.college ?? "" }}
        upiId={process.env.NEXT_PUBLIC_UPI_ID ?? ""}
      />
    </main>
  );
}
