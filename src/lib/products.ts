import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";

// Public marketplace data doesn't depend on who is looking, so it is fetched WITHOUT cookies and cached
// for 30 s. That makes the Marketplace tab open instantly instead of waiting on the database each time.
// (Checkout always re-checks price and stock in the database, so a slightly stale list is safe.)
const anon = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

export type ProductCard = { id: string; title: string; price_inr: number; category: string; image_path: string | null; stock: number; created_at: string };

export const getLiveProducts = unstable_cache(
  async (q: string, c: string): Promise<ProductCard[]> => {
    let query = anon().from("products").select("id,title,price_inr,category,image_path,stock,created_at").eq("status", "live").order("created_at", { ascending: false }).limit(60);
    if (c) query = query.eq("category", c);
    if (q) query = query.ilike("title", `%${q.replace(/[%,_]/g, " ").slice(0, 60)}%`);
    const { data } = await query;
    return (data ?? []) as ProductCard[];
  },
  ["live-products"],
  { revalidate: 30 },
);

export const getLiveProduct = unstable_cache(
  async (id: string) => {
    const sb = anon();
    const { data: p } = await sb.from("products").select("*").eq("id", id).eq("status", "live").maybeSingle();
    if (!p) return null;
    const { data: maker } = await sb.rpc("maker_name", { p_id: p.maker_id });
    return { ...p, maker_name: (maker as string | null) ?? null };
  },
  ["live-product"],
  { revalidate: 30 },
);

// Home-screen banners and icon tiles (admin editable). Public, cached 30 s like the product list.
const BANNER_COLS = "id,placement,title,subtitle,cta_label,link,image_path,bg_from,bg_to,sort_order,is_active";
const TILE_COLS = "id,label,link,icon_key,emoji,image_path,sort_order,is_active";
export const getBanners = unstable_cache(
  async (placement: string) => {
    const { data } = await anon().from("home_banners").select(BANNER_COLS).eq("placement", placement).eq("is_active", true).order("sort_order").order("created_at");
    return data ?? [];
  },
  ["home-banners"],
  { revalidate: 30 },
);
export const getTiles = unstable_cache(
  async () => {
    const { data } = await anon().from("home_tiles").select(TILE_COLS).eq("is_active", true).order("sort_order").order("created_at");
    return data ?? [];
  },
  ["home-tiles"],
  { revalidate: 30 },
);
