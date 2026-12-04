"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_BATCH_COOKIE } from "@/lib/admin";

export async function setAdminBatch(id: string) {
  await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  (await cookies()).set(ADMIN_BATCH_COOKIE, id, { path: "/admin", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 90 });
  revalidatePath("/admin", "layout");
}

/** One tap: copy a batch (details + class titles, no dates) as the next batch of the same course, and close registration on the old one. */
export async function startNextBatch(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { data: src } = await supabase.from("batches").select("*").eq("id", id).maybeSingle();
  if (!src) redirect("/admin/batches");
  const { data: same } = await supabase.from("batches").select("name,course_title");
  const key = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
  const siblings = (same ?? []).filter((b) => key(b.course_title) === key(src.course_title));
  let n = siblings.length + 1;
  const used = new Set(siblings.map((b) => b.name.trim().toLowerCase()));
  while (used.has(`batch ${n}`)) n++;
  const row: Record<string, unknown> = { ...src, name: `Batch ${n}`, banner_path: null, starts_on: null, project_due_on: null, registration_open: true, is_published: true };
  delete row.id; delete row.created_at;
  const { data: created, error } = await supabase.from("batches").insert(row).select("id").single();
  if (error || !created) redirect(`/admin/batches?error=${encodeURIComponent(error?.message ?? "Couldn't create the batch")}`);
  const { data: classes } = await supabase.from("classes").select("day_no,title").eq("batch_id", id);
  if (classes?.length) await supabase.from("classes").insert(classes.map((c) => ({ batch_id: created.id, day_no: c.day_no, title: c.title })));
  await supabase.from("batches").update({ registration_open: false }).eq("id", id);
  revalidatePath("/", "layout");
  redirect(`/admin/batches?new=${created.id}`);
}
