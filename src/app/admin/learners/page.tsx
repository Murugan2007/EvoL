import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { enrolLearners, movePending, removePending } from "../actions";

export default async function LearnersPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string; q?: string }> }) {
  const { error, done, q = "" } = await searchParams;
  const supabase = await createClient();
  const [{ data: batches }, { data: pending }] = await Promise.all([
    supabase.from("batches").select("id,name").order("created_at", { ascending: false }),
    supabase.from("pending_enrolments").select("email,full_name,batch_id").order("created_at"),
  ]);
  const { data } = await supabase
    .from("registrations")
    .select("id,user_id,code,full_name,phone,college,decided_at,batch_id")
    .eq("status", "approved")
    .order("decided_at", { ascending: true })
    .limit(5000);

  const courseName = new Map((batches ?? []).map((b) => [b.id, b.name]));
  // one row per person; their courses listed inside
  type Reg = NonNullable<typeof data>[number];
  const people = new Map<string, Reg[]>();
  for (const r of data ?? []) people.set(r.user_id, [...(people.get(r.user_id) ?? []), r]);
  const needle = q.trim().toLowerCase();
  const rows = [...people.values()].filter((regs) => !needle || regs.some((r) => [r.full_name, r.code, r.phone, r.college ?? ""].join(" ").toLowerCase().includes(needle)));

  return (
    <div className="space-y-4">
      {done && <p className="rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900" role="status">{done}</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{error}</p>}
      <form action={enrolLearners} className="card space-y-3">
        <p className="font-bold">Add existing learners to a course</p>
        <p className="text-sm text-muted">For people who already paid or attended outside the app (like your founding batch). Paste one email per line, optionally followed by a comma and their name. If they have signed in before they’re enrolled immediately and get a code; if not, they’re enrolled the moment they first sign in with that email.</p>
        <select name="batch_id" className="input" required>{(batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <textarea name="emails" required rows={5} className="input font-mono text-sm" placeholder={"asha@gmail.com, Asha Raman\nbala@gmail.com"} />
        <button className="btn btn-sm">Enrol them</button>
      </form>
      {(pending ?? []).length > 0 && (
        <details className="card text-sm" open><summary className="cursor-pointer font-semibold">{pending!.length} waiting for first sign-in</summary>
          <ul className="mt-2 space-y-2">
            {pending!.map((p) => (
              <li key={p.email + p.batch_id}>
                <form action={movePending} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="email" value={p.email} />
                  <input type="hidden" name="from" value={p.batch_id} />
                  <span className="min-w-0 flex-1 basis-full break-all sm:basis-auto">{p.email}{p.full_name ? ` · ${p.full_name}` : ""}</span>
                  <select name="to" defaultValue={p.batch_id} className="input w-auto py-1 text-xs">{(batches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                  <button className="btn btn-sm">Move</button>
                  <button formAction={removePending} className="text-xs font-semibold text-evol">Remove</button>
                </form>
              </li>
            ))}
          </ul></details>
      )}
      <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search name, code, phone or college" className="input flex-1" /><button className="btn btn-sm">Search</button></form>
      <p className="text-sm text-muted">{people.size} learners · {(data ?? []).length} course enrolments. Ask them to rename themselves to <b className="text-ink">CODE - FirstName</b> when joining.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">College</th><th className="p-3">Courses (code)</th></tr>
          </thead>
          <tbody>
            {rows.map((regs) => (
              <tr key={regs[0].user_id} className="border-b border-line align-top last:border-0">
                <td className="p-3 font-medium">{regs[0].full_name}</td>
                <td className="p-3">{regs[0].phone === "0000000000" ? <span className="text-muted">not added</span> : regs[0].phone}</td>
                <td className="p-3 text-muted">{regs.find((r) => r.college)?.college ?? "—"}</td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1.5">
                    {regs.map((r) => (
                      <Link key={r.id} href={`/admin/learners/${r.id}`} className="rounded-full border border-line bg-white px-2.5 py-1 text-xs font-semibold hover:border-evol">
                        {courseName.get(r.batch_id)} · <span className="font-mono tracking-wider text-evol">{r.code}</span> ›
                      </Link>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={4} className="p-4 text-muted">{needle ? "No learner matches that search." : "No approved learners yet."}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
