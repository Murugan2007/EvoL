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

/** Founding-batch learners (added by Evol) tick or untick a class they attended. The database enforces who may do this. */
export async function markMyAttendance(formData: FormData) {
  const supabase = await createClient();
  const classId = String(formData.get("class_id"));
  const attended = String(formData.get("attended")) === "1";
  const batch = String(formData.get("batch") ?? "");
  const { error } = await supabase.rpc("mark_my_attendance", { p_class: classId, p_attended: attended });
  revalidatePath("/", "layout");
  if (error) redirect(`/course/${batch}?error=${encodeURIComponent(error.message)}#classes`);
}

export async function updateMyDetails(formData: FormData) {
  const supabase = await createClient();
  const batch = String(formData.get("batch") ?? "");
  const { error } = await supabase.rpc("update_my_registration", {
    p_reg: String(formData.get("registration_id")),
    p_name: String(formData.get("full_name") ?? ""),
    p_phone: String(formData.get("phone") ?? ""),
    p_college: String(formData.get("college") ?? ""),
  });
  revalidatePath("/", "layout");
  redirect(`/course/${batch}?${error ? `error=${encodeURIComponent(error.message)}` : "saved=1"}#details`);
}
