"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { siteAssetUrl } from "@/components/HomeBlocks";

export type CourseRow = {
  id?: string; name: string; course_title: string; description: string | null; category: string; duration_label: string | null;
  price_inr: number; seats: number; starts_on: string | null; project_due_on: string | null; registration_open: boolean; is_published: boolean; banner_path: string | null; level?: string | null; resource_title?: string | null; resource_path?: string | null;
  learn_points?: string | null; includes?: string | null; prizes?: string | null; who_for?: string | null; requirements?: string | null;
};
export const BLANK: CourseRow = { name: "", course_title: "", description: "", category: "Electronics", duration_label: "6 days · live online", price_inr: 99, seats: 100, starts_on: null, project_due_on: null, registration_open: true, is_published: true, banner_path: null, learn_points: "", includes: "", prizes: "", who_for: "", requirements: "" };
export const CATEGORIES = ["Electronics", "Drones", "Robotics", "IoT", "Embedded", "Programming", "Other"];

async function shrinkBanner(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1200 / bmp.width);
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("x"))), "image/jpeg", 0.85));
}

export function CourseForm({ course }: { course: CourseRow }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const isNew = !course.id;
  const banner = siteAssetUrl(course.banner_path);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMsg(null); setBusy(true);
    const f = new FormData(e.currentTarget);
    const sb = createClient();
    try {
      let banner_path = course.banner_path;
      const file = f.get("banner") as File;
      if (file?.size) {
        const blob = await shrinkBanner(file);
        const path = `${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from("site-assets").upload(path, blob, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        if (banner_path) await sb.storage.from("site-assets").remove([banner_path]);
        banner_path = path;
      } else if (f.get("remove_banner") === "on" && banner_path) {
        await sb.storage.from("site-assets").remove([banner_path]); banner_path = null;
      }
      // Course resource (e.g. placement cheat sheet): an uploaded PDF, or the built-in electronics sheet, or nothing.
      let resource_path = course.resource_path ?? null;
      const pdf = f.get("resource_file") as File;
      if (pdf?.size) {
        if (pdf.type !== "application/pdf") throw new Error("The resource must be a PDF file.");
        if (pdf.size > 10 * 1024 * 1024) throw new Error("The PDF is over 10 MB. Please compress it.");
        const path = `${crypto.randomUUID()}.pdf`;
        const up = await sb.storage.from("course-files").upload(path, pdf, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        resource_path = path; // the old file is kept: other batches of this course may still use it
      } else if (f.get("resource_builtin") === "on") resource_path = "builtin";
      else if (f.get("remove_resource") === "on" || resource_path === "builtin") resource_path = null;
      const row = {
        name: String(f.get("name")).trim(), course_title: String(f.get("course_title")).trim(),
        description: String(f.get("description") ?? "").trim() || null, category: String(f.get("category")), level: String(f.get("level") ?? "") || null,
        duration_label: String(f.get("duration_label") ?? "").trim() || null,
        price_inr: Number(f.get("price_inr")), seats: Number(f.get("seats")),
        starts_on: String(f.get("starts_on") ?? "") || null, project_due_on: String(f.get("project_due_on") ?? "") || null,
        resource_path, resource_title: String(f.get("resource_title") ?? "").trim() || null,
        registration_open: f.get("registration_open") === "on", is_published: f.get("is_published") === "on", banner_path,
        learn_points: String(f.get("learn_points") ?? "").trim() || null, includes: String(f.get("includes") ?? "").trim() || null,
        prizes: String(f.get("prizes") ?? "").trim() || null, who_for: String(f.get("who_for") ?? "").trim() || null, requirements: String(f.get("requirements") ?? "").trim() || null,
      };
      const { error } = isNew ? await sb.from("batches").insert(row) : await sb.from("batches").update(row).eq("id", course.id!);
      if (error) throw error;
      setMsg({ ok: true, text: isNew ? "Course created ✓" : "Saved ✓" });
      if (isNew) ref.current?.reset();
      router.refresh();
    } catch (x) { setMsg({ ok: false, text: "Couldn't save: " + (x as Error).message }); }
    setBusy(false);
  }

  return (
    <form ref={ref} onSubmit={submit} className="card grid gap-3 sm:grid-cols-2">
      {banner && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={banner} alt="" className="h-32 w-full rounded-xl object-cover sm:col-span-2" />
      )}
      <div><label className="label">Course title (what learners see)</label><input className="input" name="course_title" required minLength={3} maxLength={80} defaultValue={course.course_title} placeholder="GenesisX: Build and fly your first drone" /></div>
      <div><label className="label">Batch name</label><input className="input" name="name" required maxLength={60} defaultValue={course.name} placeholder="Batch 1" /></div>
      <div className="sm:col-span-2"><label className="label">Description</label><textarea className="input" name="description" rows={3} maxLength={600} defaultValue={course.description ?? ""} placeholder="What will they learn and build?" /></div>
      <div className="sm:col-span-2"><label className="label">What you’ll learn <span className="font-normal text-muted">(one point per line)</span></label><textarea className="input" name="learn_points" rows={5} maxLength={1500} defaultValue={course.learn_points ?? ""} placeholder={"Read a circuit diagram\nBuild an LED + sensor project\nProgram a microcontroller"} /></div>
      <div className="sm:col-span-2"><label className="label">What you receive <span className="font-normal text-muted">(one per line; leave empty for the Evol defaults)</span></label><textarea className="input" name="includes" rows={4} maxLength={1500} defaultValue={course.includes ?? ""} placeholder={"Live classes with recordings\nCertificate of completion from Evol\nPlacement cheat sheet"} /></div>
      <div className="sm:col-span-2"><label className="label">Prizes &amp; rewards <span className="font-normal text-muted">(one per line)</span></label><textarea className="input" name="prizes" rows={3} maxLength={1500} defaultValue={course.prizes ?? ""} placeholder={"Best project wins a free component kit\nTop 3 projects featured on Evol"} /></div>
      <div className="sm:col-span-2"><label className="label">Who it’s for</label><textarea className="input" name="who_for" rows={2} maxLength={600} defaultValue={course.who_for ?? ""} placeholder="First-years and beginners. No prior experience needed." /></div>
      <div className="sm:col-span-2"><label className="label">What you need <span className="font-normal text-muted">(one per line)</span></label><textarea className="input" name="requirements" rows={3} maxLength={800} defaultValue={course.requirements ?? ""} placeholder={"A phone or laptop with internet\nNo components needed for the first 3 days"} /></div>
      <div><label className="label">Category</label><select className="input" name="category" defaultValue={course.category}>{[...new Set([...CATEGORIES, course.category])].map((c) => <option key={c}>{c}</option>)}</select></div>
      <div><label className="label">Level</label><select className="input" name="level" defaultValue={course.level ?? ""}><option value="">No label</option>{["Foundation", "Basics", "Intermediate", "Advanced"].map((l) => <option key={l}>{l}</option>)}</select></div>
      <div><label className="label">Duration label</label><input className="input" name="duration_label" maxLength={60} defaultValue={course.duration_label ?? ""} placeholder="6 days · live online" /></div>
      <div><label className="label">Price (₹) <span className="font-normal text-muted">· 0 = free, joins with one tap</span></label><input className="input" type="number" name="price_inr" min={0} defaultValue={course.price_inr} required /></div>
      <div><label className="label">Seats</label><input className="input" type="number" name="seats" min={1} defaultValue={course.seats} required /></div>
      <div><label className="label">Starts</label><input className="input" type="date" name="starts_on" defaultValue={course.starts_on ?? ""} /></div>
      <div><label className="label">Project due</label><input className="input" type="date" name="project_due_on" defaultValue={course.project_due_on ?? ""} /></div>
      <div className="sm:col-span-2">
        <label className="label">Banner image <span className="text-muted">(wide photo works best, about 2:1)</span></label>
        <input name="banner" type="file" accept="image/*" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-tint file:px-3 file:py-1.5 file:font-semibold file:text-evol" />
        {course.banner_path && <label className="mt-1.5 flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="remove_banner" className="h-4 w-4 accent-[#d91f26]" /> Remove the current banner</label>}
      </div>
            <div className="sm:col-span-2 space-y-2 rounded-xl border border-line p-3">
        <p className="label">Downloadable resource <span className="font-normal text-muted">· only learners of this course see it</span></p>
        <input className="input" name="resource_title" maxLength={80} defaultValue={course.resource_title ?? ""} placeholder="Title, e.g. Drone placement cheat sheet" />
        <input name="resource_file" type="file" accept="application/pdf" className="input file:mr-3 file:rounded-lg file:border-0 file:bg-tint file:px-3 file:py-1.5 file:font-semibold file:text-evol" />
        {course.resource_path && course.resource_path !== "builtin" && <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="remove_resource" className="h-4 w-4 accent-[#d91f26]" /> Remove the current PDF (one is uploaded now)</label>}
        <label className="flex items-center gap-2 text-sm text-muted"><input type="checkbox" name="resource_builtin" defaultChecked={course.resource_path === "builtin"} className="h-4 w-4 accent-[#d91f26]" /> Use Evol’s built-in electronics &amp; IoT cheat sheet instead</label>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="registration_open" defaultChecked={course.registration_open} className="h-4 w-4 accent-[#d91f26]" /> Registration open</label>
      <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="is_published" defaultChecked={course.is_published} className="h-4 w-4 accent-[#d91f26]" /> Visible in the app</label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button className="btn btn-sm" disabled={busy}>{busy ? "Saving…" : isNew ? "Create course" : "Save changes"}</button>
        {msg && <span className={`text-sm font-medium ${msg.ok ? "text-green-700" : "text-evol"}`} role="status">{msg.text}</span>}
      </div>
    </form>
  );
}
