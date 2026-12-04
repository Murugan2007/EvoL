"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function submitProject(formData: FormData) {
  const supabase = await createClient();
  const regId = String(formData.get("registration_id"));
  const link = String(formData.get("link") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!/^https?:\/\//i.test(link)) return;
  // RLS decides whether this learner is allowed; we just try.
  await supabase
    .from("submissions")
    .upsert({ registration_id: regId, link, note, status: "submitted" }, { onConflict: "registration_id" });
  revalidatePath("/", "layout");
}

export async function resubmitRegistration(formData: FormData) {
  const supabase = await createClient();
  await supabase.from("registrations").delete().eq("id", String(formData.get("id"))); // RLS: own + rejected only
  const b = String(formData.get("batch") ?? "");
  redirect(/^[0-9a-f-]{36}$/i.test(b) ? `/register?batch=${b}` : "/register");
}

/** One-tap join for free courses. The database checks that the course really is free, open and has seats. */
export async function joinFreeCourse(formData: FormData) {
  const supabase = await createClient();
  const batch = String(formData.get("batch") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(batch)) redirect("/");
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/course/${batch}`)}`);
  const { error } = await supabase.rpc("join_free_course", { p_batch: batch });
  revalidatePath("/", "layout");
  redirect(`/course/${batch}${error ? `?error=${encodeURIComponent(error.message)}` : ""}`);
}
