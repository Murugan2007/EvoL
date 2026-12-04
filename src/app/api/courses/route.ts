import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";

// Public list of published courses for the static About page. No personal data; cached for a minute.
const load = unstable_cache(
  async () => {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const q = (cols: string) => sb.from("batches").select(cols).eq("is_published", true).order("created_at", { ascending: false }).limit(12);
    let res = await q("id,course_title,description,category,level,banner_path,duration_label,price_inr,registration_open");
    if (res.error) res = await q("id,course_title,description,category,banner_path,duration_label,price_inr,registration_open"); // migration 0013 not run yet
    const rows = (res.data ?? []) as unknown as { course_title: string; banner_path: string | null; registration_open: boolean }[];
    // one entry per course: batches of the same course are merged
    const groups = new Map<string, typeof rows>();
    for (const r of rows) { const k = r.course_title.trim().toLowerCase(); groups.set(k, [...(groups.get(k) ?? []), r]); }
    const data = [...groups.values()].map((g) => ({ ...(g.find((b) => b.registration_open) ?? g[0]), banner_path: (g.find((b) => b.banner_path) ?? g[0]).banner_path, batch_count: g.length }));
    return (data ?? []).map((c) => ({ ...c, banner_url: c.banner_path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-assets/${c.banner_path}` : null }));
  },
  ["about-courses"],
  { revalidate: 60 },
);

export async function GET() {
  try {
    return Response.json(await load(), { headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } });
  } catch {
    return Response.json([]);
  }
}
