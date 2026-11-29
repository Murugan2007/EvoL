import Link from "next/link";
import { notFound } from "next/navigation";
import { getLiveProduct } from "@/lib/products";
import { CATEGORY_ICON, inr, productImageUrl } from "@/lib/shop";
import { AddButton, CartIcon } from "@/components/CartUi";
import { Icon } from "@/components/Icons";
import { ViewCartLink } from "./ViewCartLink";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = /^[0-9a-f-]{36}$/i.test(id) ? await getLiveProduct(id) : null;
  return { title: p?.title ?? "Product" };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await getLiveProduct(id);
  if (!p) notFound();
  const img = productImageUrl(p.image_path);
  const emoji = CATEGORY_ICON[p.category] ?? "✨";
  const low = p.stock > 0 && p.stock <= 3;

  return (
    <main className="mx-auto max-w-md pb-32">
      <div className="relative aspect-square bg-[#fde9e9]">
        {img
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={img} alt={p.title} className="h-full w-full object-cover" decoding="async" />
          : <div className="flex h-full items-center justify-center text-8xl">{emoji}</div>}
        <Link href="/market" className="absolute left-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl shadow" aria-label="Back">‹</Link>
        <div className="absolute right-4 top-4"><CartIcon /></div>
      </div>
      <div className="-mt-5 space-y-3 rounded-t-[28px] bg-white px-5 pt-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-tint text-evol">{p.category}</span>
          {low && <span className="chip bg-red-100 text-evol">Only {p.stock} left</span>}
          {p.stock === 0 && <span className="chip bg-line text-muted">Sold out</span>}
        </div>
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight">{p.title}</h1>
        <p className="text-sm text-muted">Made by <b className="text-ink">{p.maker_name ?? "an Evol maker"}</b> <span className="ml-1 inline-flex items-center gap-0.5 text-xs font-semibold text-green-700"><Icon name="check" className="h-3 w-3" />Verified maker</span></p>
        <p className="whitespace-pre-line leading-relaxed text-[15px]">{p.description}</p>
        <div className="rounded-2xl bg-tint p-4 text-sm leading-snug">
          <p className="font-bold">How buying works</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
            <li>Add to cart and place the order. No payment yet.</li>
            <li>The maker confirms and contacts you to hand it over.</li>
            <li>Pay the maker (UPI) when you get it. Any problem? Tell Evol.</li>
          </ol>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-4 pb-[calc(16px+env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <p className="text-2xl font-extrabold">{inr(p.price_inr)}</p>
          <div className="ml-auto flex items-center gap-2">
            <AddButton big product={{ id: p.id, title: p.title, price: p.price_inr, image: img, emoji, stock: p.stock }} />
            <ViewCartLink />
          </div>
        </div>
      </div>
    </main>
  );
}
