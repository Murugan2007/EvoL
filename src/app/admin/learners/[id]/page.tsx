import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminSetLearnerAttendance, adminUpdateLearner, moveEnrolment, removeEnrolment } from "../../actions";

export default async function EditLearner({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; done?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: reg } = await supabase.from("registrations").select("id,batch_id,code,full_name,phone,college,status,admin_enrolled").eq("id", id).maybeSingle();
  if (!reg) notFound();
  const [{ data: allBatches }, { data: batch }, { data: classes }, { data: att }] = await Promise.all([
    supabase.from("batches").select("id,name").order("created_at", { ascending: false }),
    supabase.from("batches").select("course_title,name").eq("id", reg.batch_id).maybeSingle(),
    supabase.from("classes").select("id,day_no,title,starts_at").eq("batch_id", reg.batch_id).order("day_no"),
    supabase.from("attendance").select("class_id,attended").eq("registration_id", id),
  ]);
  const mine = new Map((att ?? []).map((a) => [a.class_id, a]));
  const present = [...mine.values()].filter((a) => a.attended).length;

  return (
    <div className="space-y-4">
      <Link href="/admin/learners" className="text-sm font-semibold text-evol">‹ All learners</Link>
      <div>
        <h2 className="text-lg font-extrabold">{reg.full_name} <span className="font-mono text-evol">{reg.code}</span></h2>
        <p className="text-sm text-muted">{batch?.course_title ?? batch?.name}{reg.admin_enrolled ? " · added by you" : ""}</p>
      </div>
      {sp.done && <p className="rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900" role="status">{sp.done}</p>}
      {sp.error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{sp.error}</p>}

      <form action={adminUpdateLearner} className="card space-y-2">
        <p className="font-bold">Details</p>
        <input type="hidden" name="id" value={reg.id} />
        <label className="block text-xs font-semibold text-muted">Full name<input className="input mt-1" name="full_name" required minLength={2} maxLength={80} defaultValue={reg.full_name} /></label>
        <label className="block text-xs font-semibold text-muted">Phone<input className="input mt-1" name="phone" type="tel" required defaultValue={reg.phone} /></label>
        <label className="block text-xs font-semibold text-muted">College<input className="input mt-1" name="college" maxLength={120} defaultValue={reg.college ?? ""} /></label>
        <button className="btn btn-sm">Save details</button>
      </form>

      <form action={adminSetLearnerAttendance} className="card space-y-2">
        <p className="font-bold">Attendance <span className="font-normal text-muted">· {present}/{classes?.length ?? 0} classes</span></p>
        <input type="hidden" name="id" value={reg.id} />
        <ul className="space-y-1">
          {(classes ?? []).map((c) => {
            const a = mine.get(c.id);
            return (
              <li key={c.id}>
                <input type="hidden" name="all" value={c.id} />
                <label className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-tint">
                  <input type="checkbox" name="present" value={c.id} defaultChecked={!!a?.attended} className="h-4 w-4 accent-[#d91f26]" />
                  <span className="text-sm"><b>Day {c.day_no}</b> · {c.title}</span>
                </label>
              </li>
            );
          })}
          {(classes ?? []).length === 0 && <li className="text-sm text-muted">No classes scheduled for this course yet.</li>}
        </ul>
        <button className="btn btn-sm">Save attendance</button>
      </form>

      {reg.admin_enrolled && (
        <div className="card space-y-3">
          <p className="font-bold">Wrong course?</p>
          <form action={moveEnrolment} className="flex gap-2">
            <input type="hidden" name="id" value={reg.id} />
            <select name="to" defaultValue={reg.batch_id} className="input flex-1">{(allBatches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
            <button className="btn btn-sm">Move</button>
          </form>
          <p className="text-xs text-muted">Moving clears their attendance (classes differ per course). Learners with a certificate must have it revoked first.</p>
          <form action={removeEnrolment}><input type="hidden" name="id" value={reg.id} /><button className="text-sm font-semibold text-evol">Remove from this course</button></form>
        </div>
      )}
    </div>
  );
}
