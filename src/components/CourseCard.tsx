import Link from "next/link";
import { siteAssetUrl } from "./HomeBlocks";

export const CATEGORY_EMOJI: Record<string, string> = { Drones: "🚁", Electronics: "⚡", Robotics: "🤖", IoT: "📡", Embedded: "🧠", Programming: "💻", Other: "🎓" };

export type CourseCardData = {
  id: string; course_title: string; name: string; category: string; level?: string | null; description: string | null; banner_path: string | null;
  duration_label: string | null; price_inr: number; registration_open: boolean; seats_left?: number | null; batch_count?: number;
};

export function CourseCard({ c, status }: { c: CourseCardData; status?: "approved" | "pending" | "rejected" | null }) {
  const img = siteAssetUrl(c.banner_path);
  const label = status === "approved" ? "Open course ›" : status === "pending" ? "Under review" : status === "rejected" ? "Needs a fix ›" : c.registration_open ? ((c.batch_count ?? 1) > 1 ? `${c.batch_count} batches ›` : c.price_inr === 0 ? "Join free" : `Join · ₹${c.price_inr}`) : "Registration closed";
  const tone = status === "approved" ? "bg-evol text-white" : status === "pending" ? "bg-amber-100 text-amber-800" : c.registration_open || status === "rejected" ? "bg-evol text-white" : "bg-line text-muted";
  return (
    <Link href={`/course/${c.id}`} className="block overflow-hidden rounded-[22px] border border-line bg-white shadow-sm transition active:scale-[.99]">
      <div className="relative h-36 bg-gradient-to-br from-[#7a1519] to-[#d91f26]" style={img ? { background: `url(${img}) center/cover` } : undefined}>
        {!img && <span className="absolute inset-0 flex items-center justify-center text-6xl opacity-90">{CATEGORY_EMOJI[c.category] ?? "🎓"}</span>}
        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-evol">{c.category}</span>
          {c.level && <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-bold text-white">{c.level}</span>}
        </div>
        {typeof c.seats_left === "number" && c.seats_left > 0 && c.seats_left <= 20 && !status && <span className="absolute right-3 top-3 rounded-full bg-evol px-2.5 py-1 text-[11px] font-bold text-white">{c.seats_left} seats left</span>}
      </div>
      <div className="space-y-1 p-4">
        <h3 className="text-[17px] font-extrabold leading-tight">{c.course_title}</h3>
        {c.description && <p className="line-clamp-2 text-sm text-muted">{c.description}</p>}
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-muted">{(c.batch_count ?? 1) > 1 ? `${c.batch_count} batches · ${c.duration_label ?? "live online"}` : (c.duration_label ?? c.name)}</span>
          <span className={`rounded-full px-3.5 py-1.5 text-sm font-bold ${tone}`}>{label}</span>
        </div>
      </div>
    </Link>
  );
}

export const LEVELS = ["Foundation", "Basics", "Intermediate", "Advanced"] as const;
