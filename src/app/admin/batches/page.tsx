import { createClient } from "@/lib/supabase/server";
import { BLANK, CourseForm, type CourseRow } from "./CourseForm";

export const metadata = { title: "Courses" };

export default async function BatchesPage() {
  const supabase = await createClient();
  const [{ data: batches }, { data: regs }] = await Promise.all([
    supabase.from("batches").select("*").order("created_at", { ascending: false }),
    supabase.from("registrations").select("batch_id,status"),
  ]);
  const taken = (id: string) => (regs ?? []).filter((r) => r.batch_id === id && r.status === "approved").length;

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted">Each course appears on the Learn tab with its banner. To run a new course (like a drone course), create it below, then add its classes under <b>Classes</b>. Use the course picker on the Classes, Attendance and Certificates pages to switch between courses.</p>
      <section className="space-y-4">
        {(batches ?? []).map((b) => (
          <details key={b.id} className="group rounded-[22px] border border-line bg-white shadow-sm" open={(batches ?? []).length === 1}>
            <summary className="flex cursor-pointer items-center justify-between gap-3 p-4">
              <span><b className="block">{b.course_title}</b><span className="text-sm text-muted">{b.name} · {b.category} · {taken(b.id)} of {b.seats} seats{b.is_published ? "" : " · Hidden"}</span></span>
              <span className="text-sm font-semibold text-evol group-open:hidden">Edit</span>
            </summary>
            <div className="p-4 pt-0"><CourseForm key={b.id + b.banner_path} course={b as CourseRow} /></div>
          </details>
        ))}
      </section>
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-widest text-muted">New course</h2>
        <CourseForm course={BLANK} />
      </section>
    </div>
  );
}
