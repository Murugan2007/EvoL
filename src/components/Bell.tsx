import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Icon } from "@/components/Icons";

export async function Bell() {
  const supabase = await createClient();
  const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  const n = count ?? 0;
  return (
    <Link href="/notifications" aria-label={n ? `${n} unread notifications` : "Notifications"} className="relative mt-0.5 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-ink">
      <Icon name="bell" className="h-5 w-5" />
      {n > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-evol px-1 text-[10px] font-bold text-white">{n > 9 ? "9+" : n}</span>}
    </Link>
  );
}
