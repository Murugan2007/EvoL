"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SECTIONS, sectionOf } from "./sections";

export type Counts = Partial<Record<"payments" | "makers" | "products" | "projects", number>>;

export function AdminNav({ counts }: { counts: Counts }) {
  const path = usePathname();
  const current = sectionOf(path);
  const sectionBadge = (key: string) => SECTIONS.find((s) => s.key === key)!.items.reduce((a, i) => a + (i.badge ? counts[i.badge] ?? 0 : 0), 0);
  return (
    <div className="space-y-2">
      <nav className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5" aria-label="Admin sections">
        <Link href="/admin" className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${path === "/admin" ? "bg-space text-white" : "border border-line bg-white text-ink"}`}>Overview</Link>
        {SECTIONS.map((s) => {
          const n = sectionBadge(s.key);
          return (
            <Link key={s.key} href={s.items[0].href} className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${current?.key === s.key ? "bg-space text-white" : "border border-line bg-white text-ink"}`}>
              {s.label}
              {n > 0 && <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-evol px-1 text-[10px] font-bold text-white">{n}</span>}
            </Link>
          );
        })}
      </nav>
      {current && current.items.length > 1 && (
        <nav className="-mx-1 flex gap-4 overflow-x-auto border-t border-line px-1 pt-2" aria-label={`${current.label} pages`}>
          {current.items.map((i) => {
            const active = path.startsWith(i.href);
            const n = i.badge ? counts[i.badge] ?? 0 : 0;
            return (
              <Link key={i.href} href={i.href} className={`whitespace-nowrap border-b-2 pb-1.5 text-sm font-semibold ${active ? "border-evol text-evol" : "border-transparent text-muted"}`}>
                {i.label}{n > 0 && <span className="ml-1 text-evol">·{n}</span>}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
