import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SECTIONS } from "./sections";

export default async function AdminHome() {
  const supabase = await createClient();
  const count = async (table: string, col?: string, val?: string) => {
    let q = supabase.from(table).select("*", { count: "exact", head: true });
    if (col && val) q = q.eq(col, val);
    return (await q).count ?? 0;
  };
  const [pending, approved, toReview, certs, makerApps, productsPending] = await Promise.all([
    count("registrations", "status", "pending"),
    count("registrations", "status", "approved"),
    count("submissions", "status", "submitted"),
    count("certificates"),
    count("maker_applications", "status", "pending"),
    count("products", "status", "pending"),
  ]);
  // distinct people: someone in two courses is still one learner
  const { data: approvedRows } = await supabase.from("registrations").select("user_id").eq("status", "approved").limit(10000);
  const learners = new Set((approvedRows ?? []).map((r) => r.user_id)).size;

  const stats = [
    { label: "Payments to review", value: pending, hot: pending > 0 },
    { label: "Learners", value: learners, sub: approved !== learners ? `${approved} course enrolments` : undefined },
    { label: "Projects to review", value: toReview },
    { label: "Certificates issued", value: certs },
    { label: "Maker applications", value: makerApps, hot: makerApps > 0 },
    { label: "Products to review", value: productsPending, hot: productsPending > 0 },
  ];

  const attention = [
    { href: "/admin/payments", label: "payments to review", n: pending },
    { href: "/admin/submissions", label: "projects to review", n: toReview },
    { href: "/admin/makers", label: "maker applications", n: makerApps },
    { href: "/admin/products", label: "products to review", n: productsPending },
  ].filter((a) => a.n > 0);

  return (
    <div className="space-y-6">
      {attention.length > 0 ? (
        <section className="flex flex-wrap gap-2" aria-label="Needs attention">
          {attention.map((a) => (
            <Link key={a.href} href={a.href} className="rounded-full bg-evol px-4 py-2 text-sm font-bold text-white"><span className="mr-1.5 rounded-full bg-white/25 px-2 py-0.5">{a.n}</span>{a.label} ›</Link>
          ))}
        </section>
      ) : <p className="rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900">All caught up. Nothing is waiting for review.</p>}

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[stats[1], stats[3], stats[0], stats[2]].map((s) => (
          <div key={s.label} className="card">
            <p className={`text-3xl font-bold ${s.hot ? "text-evol" : ""}`}>{s.value}</p>
            <p className="mt-1 text-xs text-muted">{s.label}</p>
            {"sub" in s && s.sub && <p className="text-[11px] text-muted">{s.sub}</p>}
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        {SECTIONS.map((sec) => (
          <div key={sec.key} className="card p-0">
            <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-extrabold"><span aria-hidden>{sec.emoji}</span>{sec.label}</h2>
            <ul className="divide-y divide-line">
              {sec.items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-tint">
                    <span><b className="block text-[15px]">{i.label}</b><span className="text-xs text-muted">{i.sub}</span></span>
                    <span className="text-evol">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
