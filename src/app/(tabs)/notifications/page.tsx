import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const ago = (d: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};

export default async function Notifications() {
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(50);
  const items = data ?? [];
  if (items.some((n) => !n.read_at)) await supabase.rpc("mark_notifications_read");
  return (
    <section className="space-y-3 px-5 pt-6">
      <h1 className="text-[26px] font-bold tracking-tight">Notifications</h1>
      {items.length === 0 && <p className="card text-sm text-muted">Nothing yet. Order updates, new classes and certificates will show up here.</p>}
      <ul className="space-y-2">
        {items.map((n) => {
          const inner = (
            <>
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold leading-snug">{!n.read_at && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-evol" />}{n.title}</p>
                <span className="shrink-0 text-xs text-muted">{ago(n.created_at)}</span>
              </div>
              {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
            </>
          );
          return <li key={n.id}>{n.link ? <Link href={n.link} className="card block">{inner}</Link> : <div className="card">{inner}</div>}</li>;
        })}
      </ul>
    </section>
  );
}
