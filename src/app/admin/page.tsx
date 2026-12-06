import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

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

  const menu = [
    { href: "/admin/payments", title: "Payments", sub: "Approve or reject registrations, spot duplicate UTRs, generate codes", live: true },
    { href: "/admin/batches", title: "Courses", sub: "Create and edit courses: banner, description, price, seats, dates", live: true },
    { href: "/admin/makers", title: "Makers", sub: "Approve or reject maker applications", live: true },
    { href: "/admin/products", title: "Products", sub: "Review products before they go live in the marketplace", live: true },
    { href: "/admin/home", title: "Home screen", sub: "Add banners and custom icons to the Learn and Marketplace tabs", live: true },
    { href: "/admin/orders", title: "Orders", sub: "Marketplace orders: confirm, deliver or step in", live: true },
    { href: "/admin/learners", title: "Learners", sub: "Approved learners with their unique codes", live: true },
    { href: "/admin/classes", title: "Classes", sub: "Schedule days and join links", live: true },
    { href: "/admin/attendance", title: "Attendance", sub: "Paste the meeting report or tick learners; tracks the 50% rule", live: true },
    { href: "/admin/submissions", title: "Project reviews", sub: "Accept submissions or ask for changes", live: true },
    { href: "/admin/certificates", title: "Certificates", sub: "Issue to everyone eligible in one tap, open, fix names, revoke", live: true },
    { href: "/admin/templates", title: "Certificate design", sub: "Upload your certificate PNG and mark where the name goes", live: true },
  ];

  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="card">
            <p className={`text-3xl font-bold ${s.hot ? "text-evol" : ""}`}>{s.value}</p>
            <p className="mt-1 text-xs text-muted">{s.label}</p>
            {"sub" in s && s.sub && <p className="text-[11px] text-muted">{s.sub}</p>}
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted">Admin menu</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {menu.map((m) =>
            m.live ? (
              <Link key={m.title} href={m.href!} className="card transition hover:border-evol/40">
                <p className="font-semibold">{m.title} <span className="text-evol">›</span></p>
                <p className="mt-1 text-sm text-muted">{m.sub}</p>
              </Link>
            ) : (
              <div key={m.title} className="card opacity-60">
                <p className="font-semibold">{m.title} <span className="chip ml-1 bg-line text-muted">Next</span></p>
                <p className="mt-1 text-sm text-muted">{m.sub}</p>
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
}
