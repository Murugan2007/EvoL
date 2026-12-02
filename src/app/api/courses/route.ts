import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";

// Public list of published courses for the static About page. No personal data; cached for a minute.
const load = unstable_cache(
  async () => {
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await sb.from("batches").select("id,course_title,description,category,level,banner_path,duration_label,price_inr,registration_open").eq("is_published", true).order("created_at", { ascending: false }).limit(12);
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
