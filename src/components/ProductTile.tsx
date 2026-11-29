import Link from "next/link";
import { AddButton } from "./CartUi";
import { CATEGORY_ICON, inr, productImageUrl } from "@/lib/shop";
import type { ProductCard } from "@/lib/products";

const DAY = 86_400_000;

export function ProductTile({ p, now }: { p: ProductCard; now: number }) {
  const img = productImageUrl(p.image_path);
  const emoji = CATEGORY_ICON[p.category] ?? "✨";
  const isNew = now - new Date(p.created_at).getTime() < 7 * DAY;
  const low = p.stock > 0 && p.stock <= 3;
  return (
    <div className="relative">
      <Link href={`/market/${p.id}`} className="block" prefetch>
        <div className="relative aspect-square overflow-hidden rounded-[20px] border border-line bg-[#fde9e9]">
          {img
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={img} alt={p.title} className={`h-full w-full object-cover ${p.stock === 0 ? "grayscale" : ""}`} loading="lazy" decoding="async" />
            : <div className="flex h-full items-center justify-center text-5xl">{emoji}</div>}
          {isNew && p.stock > 0 && <span className="absolute left-2 top-2 rounded-md bg-evol px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-white">NEW</span>}
        </div>
        <p className="mt-2 line-clamp-2 min-h-[2.5em] text-[14px] font-semibold leading-tight">{p.title}</p>
        <div className="mt-1 flex items-center justify-between">
          <b className="text-[17px]">{inr(p.price_inr)}</b>
        </div>
        {low && <p className="mt-0.5 text-[11px] font-bold text-evol">Only {p.stock} left</p>}
      </Link>
      <div className="pointer-events-none absolute inset-x-0 top-0 aspect-square">
        <div className="pointer-events-auto absolute bottom-2 right-2">
          <AddButton product={{ id: p.id, title: p.title, price: p.price_inr, image: img, emoji, stock: p.stock }} />
        </div>
      </div>
    </div>
  );
}
