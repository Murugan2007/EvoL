import { createClient } from "@/lib/supabase/server";
import { BannerCard, TileCircle, type Banner, type Tile } from "@/components/HomeBlocks";
import { BannerForm, RowActions, TileForm } from "./HomeTools";

export const metadata = { title: "Home screen" };

export default async function HomeAdmin() {
  const supabase = await createClient();
  const [{ data: b }, { data: t }] = await Promise.all([
    supabase.from("home_banners").select("*").order("sort_order").order("created_at"),
    supabase.from("home_tiles").select("*").order("sort_order").order("created_at"),
  ]);
  const banners = (b ?? []) as Banner[];
  const tiles = (t ?? []) as Tile[];
  const idsOf = (placement: string) => banners.filter((x) => x.placement === placement).map((x) => x.id);

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">Control what learners and shoppers see on the Learn and Marketplace tabs. Changes show up within about 30 seconds. If you add no banners, the app shows its default ones.</p>

      {(["learn", "market"] as const).map((pl) => (
        <section key={pl} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">{pl === "learn" ? "Learn tab banners" : "Marketplace banners"}</h2>
          {idsOf(pl).length === 0 && <p className="card text-sm text-muted">None yet{pl === "market" ? " (the default banners are showing)" : ""}.</p>}
          {banners.filter((x) => x.placement === pl).map((x) => (
            <div key={x.id} className="card flex flex-wrap items-center gap-4">
              <div className="pointer-events-none w-full max-w-[300px] [&>*]:!w-full [&>*]:!max-w-none"><BannerCard b={{ ...x, link: null }} /></div>
              <div className="space-y-1">
                <p className="text-xs text-muted">{x.link ? `Opens ${x.link}` : "No link"} · {x.is_active ? "Visible" : "Hidden"}</p>
                <RowActions table="home_banners" id={x.id} ids={idsOf(pl)} active={x.is_active} imagePath={x.image_path} />
              </div>
            </div>
          ))}
        </section>
      ))}
      <BannerForm />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Learn tab icons</h2>
        {tiles.length === 0 && <p className="card text-sm text-muted">None yet. The default icons (Basics, IoT, Projects…) are showing.</p>}
        {tiles.map((x) => (
          <div key={x.id} className="card flex flex-wrap items-center gap-4">
            <TileCircle t={{ ...x, link: null }} />
            <div className="space-y-1">
              <p className="text-xs text-muted">{x.link ? `Opens ${x.link}` : "No link"} · {x.is_active ? "Visible" : "Hidden"}</p>
              <RowActions table="home_tiles" id={x.id} ids={tiles.map((y) => y.id)} active={x.is_active} imagePath={x.image_path} />
            </div>
          </div>
        ))}
      </section>
      <TileForm />
    </div>
  );
}
