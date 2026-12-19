import Link from "next/link";
import { Icon } from "./Icons";

export type Banner = { id: string; title: string; subtitle: string | null; cta_label: string | null; link: string | null; image_path: string | null; bg_from: string; bg_to: string; sort_order: number; is_active: boolean; placement: string };
export type Tile = { id: string; label: string; link: string | null; icon_key: string | null; emoji: string | null; image_path: string | null; sort_order: number; is_active: boolean };

export const siteAssetUrl = (path: string | null | undefined) =>
  path ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-assets/${path}` : null;

const siteHost = (() => { try { return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://evolindia.vercel.app").host; } catch { return "evolindia.vercel.app"; } })();
const OWN_HOSTS = new Set([siteHost, "evolindia.vercel.app", "localhost:3000"]);

/** A link to one of our own pages, even when it was typed as a full https:// address, is an in-app link.
 *  Opening it with target=_blank would launch a second copy of the installed app (the red splash screen). */
function ownPath(l: string): string | null {
  if (l.startsWith("/")) return l;
  try { const u = new URL(l); return OWN_HOSTS.has(u.host) ? u.pathname + u.search + u.hash : null; } catch { return null; }
}
const isExternal = (l: string) => /^https:\/\//.test(l) && ownPath(l) === null;

function Wrap({ href, className, style, children }: { href: string | null; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  if (!href) return <div className={className} style={style}>{children}</div>;
  return isExternal(href)
    ? <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>{children}</a>
    : (() => {
        const path = ownPath(href) ?? href;
        // /about is a static page outside the React app: a normal navigation is right
        return path === "/about" || path.endsWith(".html")
          ? <a href={path} className={className} style={style}>{children}</a>
          : <Link href={path} className={className} style={style}>{children}</Link>;
      })();
}

export function BannerCard({ b }: { b: Banner }) {
  const img = siteAssetUrl(b.image_path);
  return (
    <Wrap href={b.link} className="relative block w-[82%] max-w-[330px] shrink-0 snap-start overflow-hidden rounded-[22px] p-5 text-white"
      style={{ background: img ? `linear-gradient(90deg, rgba(0,0,0,.62), rgba(0,0,0,.12)), url(${img}) center/cover` : `linear-gradient(135deg, ${b.bg_from}, ${b.bg_to})`, minHeight: 142 }}>
      <p className="text-[22px] font-extrabold leading-tight">{b.title}</p>
      {b.subtitle && <p className="mt-1 max-w-[80%] text-sm text-white/90">{b.subtitle}</p>}
      {b.cta_label && <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-bold text-evol">{b.cta_label} ›</span>}
    </Wrap>
  );
}

export function BannerRow({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null;
  return (
    <section className="scroll-row mt-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1" aria-label="Highlights">
      {banners.map((b) => <BannerCard key={b.id} b={b} />)}
    </section>
  );
}

export function TileCircle({ t }: { t: Tile }) {
  const img = siteAssetUrl(t.image_path);
  return (
    <Wrap href={t.link} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
      <span className="flex h-[62px] w-[62px] items-center justify-center overflow-hidden rounded-full bg-[#fde9e9] text-2xl text-evol">
        {img
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={img} alt="" className="h-full w-full object-cover" loading="lazy" />
          : t.emoji ? <span>{t.emoji}</span> : <Icon name={t.icon_key ?? "bolt"} className="h-6 w-6" />}
      </span>
      <span className="line-clamp-2 text-center text-[11px] font-medium leading-tight text-ink">{t.label}</span>
    </Wrap>
  );
}

export function TileRow({ tiles }: { tiles: Tile[] }) {
  if (tiles.length === 0) return null;
  return (
    <nav className="scroll-row mt-4 flex gap-3 overflow-x-auto px-5 pb-1 pt-1" aria-label="Quick links">
      {tiles.map((t) => <TileCircle key={t.id} t={t} />)}
    </nav>
  );
}
