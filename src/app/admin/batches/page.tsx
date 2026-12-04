import Link from "next/link";
import { courseKey, groupByCourse } from "@/lib/courses";
import { startNextBatch } from "../course-actions";
import { createClient } from "@/lib/supabase/server";
import { BLANK, CourseForm, type CourseRow } from "./CourseForm";

export const metadata = { title: "Courses" };

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ from?: string; new?: string; error?: string }> }) {
  const { from, new: justMade, error } = await searchParams;
  const supabase = await createClient();
  const [{ data: batches }, { data: regs }] = await Promise.all([
    supabase.from("batches").select("*").order("created_at", { ascending: false }),
    supabase.from("registrations").select("batch_id,status"),
  ]);
  const copyFrom = from ? (batches ?? []).find((b) => b.id === from) : undefined;
  const taken = (id: string) => (regs ?? []).filter((r) => r.batch_id === id && r.status === "approved").length;

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">Each course appears on the Learn tab with its banner. To run another <b>batch</b> of a course, tap <b>+ Add batch</b> on it (same course title, new batch name): learners then see one course with a batch picker. To run a different course, create it below. Add classes under <b>Classes</b>. Use the course picker on the Classes, Attendance and Certificates pages to switch between courses.</p>
      {justMade && <p className="rounded-xl bg-green-50 p-3 text-sm font-medium text-green-900" role="status">Next batch created and open for registration; registration on the previous batch is now closed. Set its start date below, then add class dates under Classes.</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{error}</p>}
      <section className="space-y-6">
        {groupByCourse(batches ?? []).map((g) => (
          <div key={courseKey(g[0].course_title)} className="space-y-2">
            <div className="flex items-center justify-between gap-3 px-1">
              <h2 className="font-extrabold">{g[0].course_title} <span className="text-sm font-medium text-muted">· {g.length} batch{g.length > 1 ? "es" : ""}</span></h2>
              <div className="flex shrink-0 items-center gap-3">
                <form action={startNextBatch}><input type="hidden" name="id" value={g[0].id} /><button className="btn btn-sm" title="Copies this course (details and class titles) as the next batch and closes registration on the previous one">Next batch ▸</button></form>
                <Link href={`/admin/batches?from=${g[0].id}#new`} className="text-sm font-semibold text-evol">+ Custom</Link>
              </div>
            </div>
            {g.map((b) => (
              <details key={b.id} className="group rounded-[22px] border border-line bg-white shadow-sm" open={(batches ?? []).length === 1 || b.id === justMade}>
                <summary className="flex cursor-pointer items-center justify-between gap-3 p-4">
                  <span><b className="block">{b.name}</b><span className="text-sm text-muted">{b.category} · {b.price_inr === 0 ? "Free" : `₹${b.price_inr}`} · {taken(b.id)} of {b.seats} seats{b.is_published ? "" : " · Hidden"}</span></span>
                  <span className="text-sm font-semibold text-evol group-open:hidden">Edit</span>
                </summary>
                <div className="p-4 pt-0"><CourseForm key={b.id + b.banner_path} course={b as CourseRow} /></div>
              </details>
            ))}
          </div>
        ))}
      </section>
      <section id="new" className="scroll-mt-4">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted">{copyFrom ? `New batch of ${copyFrom.course_title}` : "New course"}</h2>
        <CourseForm key={copyFrom?.id ?? "blank"} course={copyFrom ? ({ ...copyFrom, id: undefined, name: "", banner_path: null, starts_on: null, project_due_on: null } as CourseRow) : BLANK} />
      </section>
    </div>
  );
}
