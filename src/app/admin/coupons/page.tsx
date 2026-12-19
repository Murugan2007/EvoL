import { createClient } from "@/lib/supabase/server";
import { createCoupons, deleteCoupon, toggleCoupon } from "../actions";

export const metadata = { title: "Coupons" };

export default async function CouponsPage({ searchParams }: { searchParams: Promise<{ made?: string; error?: string }> }) {
  const { made, error } = await searchParams;
  const supabase = await createClient();
  const [{ data: coupons }, { data: batches }, { data: reds }] = await Promise.all([
    supabase.from("coupons").select("*").order("created_at", { ascending: false }).limit(500),
    supabase.from("batches").select("id,name,course_title").order("created_at", { ascending: false }),
    supabase.from("coupon_redemptions").select("coupon_id,registration_id,discount_inr,created_at"),
  ]);
  const regIds = (reds ?? []).map((r) => r.registration_id);
  const { data: regs } = regIds.length ? await supabase.from("registrations").select("id,full_name,status,amount_inr").in("id", regIds) : { data: [] };
  const regOf = new Map((regs ?? []).map((r) => [r.id, r]));
  const usesOf = (id: string) => (reds ?? []).filter((r) => r.coupon_id === id && regOf.get(r.registration_id)?.status !== "rejected");
  const courseName = new Map((batches ?? []).map((b) => [b.id, `${b.course_title} · ${b.name}`]));
  const madeCodes = made ? made.split(",").filter(Boolean) : [];

  return (
    <div className="space-y-6">
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{error}</p>}
      {madeCodes.length > 0 && (
        <div className="card space-y-2 border-green-300 bg-green-50">
          <p className="font-bold text-green-900">{madeCodes.length === 1 ? "Coupon created" : `${madeCodes.length} coupons created`}</p>
          <textarea readOnly rows={Math.min(madeCodes.length, 8)} className="input font-mono text-sm" defaultValue={madeCodes.join("\n")} />
          <p className="text-xs text-green-900">Select and copy these now. You can also find them in the list below.</p>
        </div>
      )}

      <form action={createCoupons} className="card grid gap-3 sm:grid-cols-2">
        <p className="font-bold sm:col-span-2">New coupon</p>
        <div><label className="label">Code <span className="font-normal text-muted">(optional)</span></label><input name="code" className="input uppercase" maxLength={16} placeholder="FOUNDER50, or leave empty" pattern="[A-Za-z0-9-]*" /></div>
        <div><label className="label">Discount</label>
          <div className="flex gap-2">
            <select name="kind" className="input w-auto"><option value="flat">₹ off</option><option value="percent">% off</option></select>
            <input name="value" type="number" min={1} required className="input" placeholder="e.g. 50" />
          </div></div>
        <div><label className="label">Who can use it</label>
          <select name="usage" className="input"><option value="once">One-time (one person per code)</option><option value="multi">Multi-use (limited number of people)</option><option value="unlimited">Multi-use (unlimited)</option></select></div>
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">One-time: how many codes</label><input name="count" type="number" min={1} max={200} defaultValue={1} className="input" /></div>
          <div><label className="label">Multi-use: max people</label><input name="max_uses" type="number" min={2} defaultValue={10} className="input" /></div>
        </div>
        <div><label className="label">Course</label>
          <select name="batch_id" className="input"><option value="">Any course</option>{(batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.course_title} · {b.name}</option>)}</select></div>
        <div><label className="label">Expires on <span className="font-normal text-muted">(optional)</span></label><input name="expires_on" type="date" className="input" /></div>
        <div className="sm:col-span-2"><label className="label">Note to yourself <span className="font-normal text-muted">(optional)</span></label><input name="note" maxLength={120} className="input" placeholder="e.g. Instagram giveaway" /></div>
        <p className="text-xs text-muted sm:col-span-2">Asking for several one-time codes makes codes like GIFT-7K2QX that you can hand out one per person. A 100% off code lets the learner join without paying. The discount is applied by the system, so nobody can change the amount.</p>
        <button className="btn sm:col-span-2">Create</button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">All coupons ({(coupons ?? []).length})</h2>
        {(coupons ?? []).length === 0 && <p className="card text-sm text-muted">No coupons yet.</p>}
        {(coupons ?? []).map((c) => {
          const uses = usesOf(c.id);
          const full = c.max_uses !== null && uses.length >= c.max_uses;
          const expired = c.expires_on && c.expires_on < new Date().toISOString().slice(0, 10);
          return (
            <div key={c.id} className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-bold tracking-wider text-evol">{c.code}</span>
                <span className="chip bg-tint text-evol">{c.kind === "percent" ? `${c.value}% off` : `₹${c.value} off`}</span>
                <span className="chip bg-line text-muted">{c.max_uses === 1 ? "one-time" : c.max_uses ? `multi-use · max ${c.max_uses}` : "unlimited"}</span>
                {!c.is_active ? <span className="chip bg-line text-muted">off</span> : full ? <span className="chip bg-amber-100 text-amber-800">used up</span> : expired ? <span className="chip bg-amber-100 text-amber-800">expired</span> : <span className="chip bg-green-100 text-green-800">live</span>}
              </div>
              <p className="text-xs text-muted">
                {c.batch_id ? courseName.get(c.batch_id) ?? "One course" : "Any course"}
                {c.expires_on ? ` · expires ${c.expires_on}` : ""}{c.note ? ` · ${c.note}` : ""} · used {uses.length}{c.max_uses ? ` of ${c.max_uses}` : ""}
              </p>
              {uses.length > 0 && (
                <ul className="rounded-xl bg-tint p-2 text-sm">
                  {uses.map((u) => { const r = regOf.get(u.registration_id); return <li key={u.registration_id}>{r?.full_name ?? "Learner"} · saved ₹{u.discount_inr}, paid ₹{r?.amount_inr ?? "?"} <span className="text-xs text-muted">({r?.status})</span></li>; })}
                </ul>
              )}
              <div className="flex gap-4 text-sm font-semibold">
                <form action={toggleCoupon}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.is_active ? "0" : "1"} /><button className="text-evol">{c.is_active ? "Turn off" : "Turn on"}</button></form>
                {uses.length === 0 && <form action={deleteCoupon}><input type="hidden" name="id" value={c.id} /><button className="text-muted">Delete</button></form>}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
