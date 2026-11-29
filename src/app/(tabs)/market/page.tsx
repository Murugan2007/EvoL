import Link from "next/link";
import { Icon } from "@/components/Icons";
import { CartIcon } from "@/components/CartUi";
import { ProductTile } from "@/components/ProductTile";
import { CATEGORIES, CATEGORY_ICON } from "@/lib/shop";
import { getBanners, getLiveProducts } from "@/lib/products";
import { BannerRow, type Banner } from "@/components/HomeBlocks";

export const metadata = { title: "Marketplace" };

const banners = [
  { t: "Built by students.", s: "Every maker is checked by Evol before they can sell.", href: "/become-a-maker", cta: "Sell yours", icon: "chip", bg: "from-[#7a1519] to-[#d91f26]" },
  { t: "Can’t find it?", s: "Describe it and makers will quote you a price.", href: "/request", cta: "Make a request", icon: "question", bg: "from-[#0a0406] to-[#7a1519]" },
  { t: "Learn it. Build it.", s: "Join the ₹99 electronics & IoT batch.", href: "/", cta: "See the course", icon: "brain", bg: "from-[#d91f26] to-[#ff6a4a]" },
];

export default async function MarketPage({ searchParams }: { searchParams: Promise<{ q?: string; c?: string }> }) {
  const { q = "", c = "" } = await searchParams;
  const [products, custom] = await Promise.all([getLiveProducts(q.slice(0, 60), CATEGORIES.includes(c as never) ? c : ""), getBanners("market")]);
  const now = new Date().getTime();
  const filtered = Boolean(q || c);
  const fresh = filtered ? [] : products.slice(0, 8);

  return (
    <>
      <header className="sticky top-0 z-20 -mb-px bg-white px-5 pb-3 pt-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-extrabold leading-none tracking-tight">Evol <span className="text-evol">Market</span></h1>
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-muted"><Icon name="bolt" className="h-3.5 w-3.5 text-evol" />Gadgets &amp; kits from student makers</p>
          </div>
          <CartIcon />
        </div>
        <form className="relative mt-3">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder={'Search "sensor kit", "robot", "keychain"'} className="input rounded-2xl bg-[#f6f1f1] py-3 pl-11" enterKeyHint="search" />
          {c && <input type="hidden" name="c" value={c} />}
        </form>
      </header>

      {!filtered && custom.length > 0 && <BannerRow banners={custom as Banner[]} />}
      {!filtered && custom.length === 0 && (
        <section className="scroll-row mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-1">
          {banners.map((b) => (
            <Link key={b.t} href={b.href} className={`relative w-[82%] max-w-[330px] shrink-0 snap-start overflow-hidden rounded-[22px] bg-gradient-to-br ${b.bg} p-5 text-white`}>
              <p className="text-[22px] font-extrabold leading-tight">{b.t}</p>
              <p className="mt-1 max-w-[80%] text-sm text-white/85">{b.s}</p>
              <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-bold text-evol">{b.cta} ›</span>
              <Icon name={b.icon} className="absolute -right-3 -top-3 h-28 w-28 text-white/15" />
            </Link>
          ))}
        </section>
      )}

      <nav className="scroll-row mt-2 flex gap-3 overflow-x-auto px-5 pb-1 pt-3" aria-label="Categories">
        <Link href="/market" className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
          <span className={`flex h-[62px] w-[62px] items-center justify-center rounded-full text-2xl ${!c ? "bg-evol text-white ring-2 ring-evol ring-offset-2" : "bg-[#fde9e9]"}`}>🛍️</span>
          <span className={`text-center text-[11px] leading-tight ${!c ? "font-bold text-evol" : "font-medium"}`}>All</span>
        </Link>
        {CATEGORIES.map((k) => (
          <Link key={k} href={`/market?c=${encodeURIComponent(k)}`} className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
            <span className={`flex h-[62px] w-[62px] items-center justify-center rounded-full text-2xl ${c === k ? "bg-evol ring-2 ring-evol ring-offset-2" : "bg-[#fde9e9]"}`}>{CATEGORY_ICON[k]}</span>
            <span className={`text-center text-[11px] leading-tight ${c === k ? "font-bold text-evol" : "font-medium"}`}>{k}</span>
          </Link>
        ))}
      </nav>

      {products.length === 0 ? (
        <section className="px-5 pt-6">
          <div className="card text-center text-sm text-muted">
            <p className="text-4xl">🛠️</p>
            <p className="mt-2 font-semibold text-ink">{filtered ? "Nothing matches that" : "Shelves are being stocked"}</p>
            <p>{filtered ? "Try another word, or ask makers to build it for you." : "Makers are joining now. Want to sell your builds?"}</p>
            <div className="mt-3 flex justify-center gap-2">
              {filtered && <Link href="/request" className="btn btn-sm">Request it</Link>}
              <Link href="/become-a-maker" className={filtered ? "btn-ghost btn-sm" : "btn btn-sm"}>Become a maker</Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          {fresh.length > 0 && (
            <section className="pt-5">
              <h2 className="px-5 text-lg font-extrabold">Fresh drops <span className="text-evol">⚡</span></h2>
              <div className="scroll-row mt-2.5 flex gap-3 overflow-x-auto px-5 pb-1">
                {fresh.map((p) => <div key={p.id} className="w-[142px] shrink-0"><ProductTile p={p} now={now} /></div>)}
              </div>
            </section>
          )}
          <section className="px-5 pt-5">
            <h2 className="text-lg font-extrabold">{q ? `Results for “${q}”` : c ? c : "All products"} <span className="text-sm font-medium text-muted">· {products.length}</span></h2>
            <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-5">
              {products.map((p) => <li key={p.id}><ProductTile p={p} now={now} /></li>)}
            </ul>
            <p className="mt-6 text-center text-xs text-muted">Pay the maker only after they confirm your order.</p>
          </section>
        </>
      )}
    </>
  );
}
