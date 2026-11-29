import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

export const ADMIN_BATCH_COOKIE = "evol_admin_batch";

/** The course the admin is currently working on (remembered in a cookie), plus all courses for the picker. */
export async function getAdminBatch(supabase: SupabaseClient) {
  const { data } = await supabase.from("batches").select("id,name,course_title,seats").order("created_at", { ascending: false });
  const batches = (data ?? []) as { id: string; name: string; course_title: string; seats: number }[];
  const sel = (await cookies()).get(ADMIN_BATCH_COOKIE)?.value;
  const batch = batches.find((b) => b.id === sel) ?? batches[0] ?? null;
  return { batches, batch };
}
