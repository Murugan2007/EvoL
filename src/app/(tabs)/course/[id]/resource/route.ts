import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Sends an enrolled learner to a short-lived link for the course's PDF. The storage policy decides who may read it.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const home = new URL("/", req.url);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.redirect(home);
  const supabase = await createClient();
  const { data: batch } = await supabase.from("batches").select("resource_path").eq("id", id).maybeSingle();
  if (!batch?.resource_path || batch.resource_path === "builtin") return NextResponse.redirect(new URL(`/course/${id}`, req.url));
  const { data } = await supabase.storage.from("course-files").createSignedUrl(batch.resource_path, 300);
  return NextResponse.redirect(data?.signedUrl ?? new URL(`/course/${id}`, req.url));
}
