import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { enrolLearners, movePending, removePending } from "../actions";

export default async function LearnersPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const { error, done } = await searchParams;
  const supabase = await createClient();
  const [{ data: batches }, { data: pending }] = await Promise.all([
    supabase.from("batches").select("id,name").order("created_at", { ascending: false }),
    supabase.from("pending_enrolments").select("email,full_name,batch_id").order("created_at"),
  ]);
  const { data } = await supabase
    .from("registrations")
    .select("id,code,full_name,phone,college,utr,decided_at,batch_id")
    .eq("status", "approved")
    .order("decided_at", { ascending: true });

  const courseName = new Map((batches ?? []).map((b) => [b.id, b.name]));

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
      <p className="text-sm text-muted">{data?.length ?? 0} approved learners. Ask them to rename themselves to <b className="text-ink">CODE - FirstName</b> when joining.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-line text-xs uppercase tracking-wider text-muted">
            <tr><th className="p-3">Code</th><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">College</th><th className="p-3">Course</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="p-3 font-mono font-bold tracking-widest text-evol">{r.code}</td>
                <td className="p-3 font-medium">{r.full_name}</td>
                <td className="p-3">{r.phone}</td>
                <td className="p-3 text-muted">{r.college ?? "—"}</td>
                <td className="p-3 text-xs text-muted">{courseName.get(r.batch_id)}</td>
                <td className="p-3"><Link href={`/admin/learners/${r.id}`} className="font-semibold text-evol">Edit ›</Link></td>
              </tr>
            ))}
            {(data ?? []).length === 0 && <tr><td colSpan={6} className="p-4 text-muted">No approved learners yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
