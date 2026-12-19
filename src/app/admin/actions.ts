"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";

function back(path: string, error?: string): never {
  redirect(error ? `${path}?error=${encodeURIComponent(error)}` : path);
}

// Every action re-checks admin on the server AND the database re-checks it again (is_admin()).

export async function approveRegistration(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_registration", { p_id: String(formData.get("id")) });
  revalidatePath("/admin", "layout");
  back("/admin/payments", error?.message);
}

export async function rejectRegistration(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const reason = String(formData.get("reason") ?? "").trim() || "We couldn't verify this payment. Please check the UTR and screenshot and submit again.";
  const { error } = await supabase.rpc("reject_registration", { p_id: String(formData.get("id")), p_reason: reason.slice(0, 300) });
  revalidatePath("/admin", "layout");
  back("/admin/payments", error?.message);
}

export async function createBatch(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("batches").insert({
    name: String(formData.get("name")).trim(),
    course_title: String(formData.get("course_title")).trim(),
    price_inr: Number(formData.get("price_inr")),
    seats: Number(formData.get("seats")),
    starts_on: String(formData.get("starts_on")) || null,
  });
  revalidatePath("/admin", "layout");
  back("/admin/batches", error?.message);
}

export async function updateBatch(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("batches").update({
    seats: Number(formData.get("seats")),
    price_inr: Number(formData.get("price_inr")),
    starts_on: String(formData.get("starts_on")) || null,
    project_due_on: String(formData.get("project_due_on")) || null,
    registration_open: formData.get("registration_open") === "on",
  }).eq("id", String(formData.get("id")));
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  back("/admin/batches", error?.message);
}

export async function approveMaker(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_maker", { p_id: String(formData.get("id")) });
  revalidatePath("/admin", "layout");
  back("/admin/makers", error?.message);
}

export async function rejectMaker(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const reason = String(formData.get("reason") ?? "").trim() || "We couldn't approve this application yet.";
  const { error } = await supabase.rpc("reject_maker", { p_id: String(formData.get("id")), p_reason: reason.slice(0, 300) });
  revalidatePath("/admin", "layout");
  back("/admin/makers", error?.message);
}

export async function reviewProduct(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_product", { p_id: String(formData.get("id")), p_status: String(formData.get("status")) });
  revalidatePath("/admin", "layout");
  back("/admin/products", error?.message);
}

// ── classes & attendance ───────────────────────────────────────
export async function saveClass(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const when = String(formData.get("starts_at") ?? "");
  const row = {
    batch_id: String(formData.get("batch_id")),
    day_no: Number(formData.get("day_no")),
    title: String(formData.get("title")).trim(),
    // the form sends India time; store as an exact instant
    starts_at: when ? new Date(`${when}:00+05:30`).toISOString() : null,
    join_link: String(formData.get("join_link") ?? "").trim() || null,
  };
  const { error } = await supabase.from("classes").upsert(row, { onConflict: "batch_id,day_no" });
  revalidatePath("/admin/classes");
  back("/admin/classes", error?.message);
}

export async function deleteClass(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("classes").delete().eq("id", String(formData.get("id")));
  revalidatePath("/admin/classes");
  back("/admin/classes", error?.message);
}

/** Mark attendance from checkboxes (all approved learners listed; ticked = present). */
export async function saveAttendance(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const classId = String(formData.get("class_id"));
  const all = formData.getAll("all").map(String);
  const present = new Set(formData.getAll("present").map(String));
  const rows = all.map((rid) => ({ class_id: classId, registration_id: rid, attended: present.has(rid) }));
  const { error } = await supabase.from("attendance").upsert(rows, { onConflict: "class_id,registration_id" });
  revalidatePath("/admin/attendance");
  back(`/admin/attendance?class=${classId}`, error?.message);
}

/** Paste the meeting's participant list; every learner code found (EVxxxx) is marked present. */
export async function importAttendance(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const classId = String(formData.get("class_id"));
  const text = String(formData.get("report") ?? "").toUpperCase();
  const codes = [...new Set(text.match(/\bEV[A-HJ-NP-Z2-9]{4}\b/g) ?? [])];
  if (codes.length === 0) back(`/admin/attendance?class=${classId}`, "No learner codes (like EV7K3Q) found in that text.");
  const { data: regs } = await supabase.from("registrations").select("id,code").in("code", codes).eq("status", "approved");
  const rows = (regs ?? []).map((r) => ({ class_id: classId, registration_id: r.id, attended: true }));
  const { error } = rows.length ? await supabase.from("attendance").upsert(rows, { onConflict: "class_id,registration_id" }) : { error: null };
  revalidatePath("/admin/attendance");
  back(`/admin/attendance?class=${classId}&done=${rows.length}of${codes.length}`, error?.message);
}

// ── project reviews ────────────────────────────────────────────
export async function reviewSubmission(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const status = String(formData.get("status"));
  if (!["accepted", "needs_work"].includes(status)) back("/admin/submissions", "Bad status");
  const { error } = await supabase.from("submissions").update({ status }).eq("id", String(formData.get("id")));
  revalidatePath("/admin", "layout");
  back("/admin/submissions", error?.message);
}

// ── certificates ───────────────────────────────────────────────
export async function issueCertificate(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("issue_certificate", { p_registration_id: String(formData.get("id")) });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function revokeCertificate(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_certificate", { p_cert_id: String(formData.get("cert_id")), p_reason: String(formData.get("reason") ?? "").trim() || "Revoked by admin" });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function issueAllEligible(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("issue_all_eligible", { p_batch_id: String(formData.get("batch_id")) });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function renameCertificate(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_certificate_holder", { p_cert_id: String(formData.get("cert_id")), p_name: String(formData.get("name") ?? "") });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function enrolLearners(formData: FormData) {
  await requireAdmin();
  const batch = String(formData.get("batch_id"));
  const lines = String(formData.get("emails") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 300);
  if (lines.length === 0) back("/admin/learners", "Paste at least one email.");
  const supabase = await createClient();
  let enrolled = 0, queued = 0;
  const problems: string[] = [];
  for (const line of lines) {
    const [email, ...rest] = line.split(/[,\t]/);
    const { data, error } = await supabase.rpc("admin_enrol_email", { p_email: email, p_batch: batch, p_name: rest.join(" ").trim() || null });
    if (error) problems.push(`${email.trim()}: ${error.message}`);
    else if (String(data).startsWith("enrolled")) enrolled++;
    else queued++;
  }
  revalidatePath("/admin", "layout");
  const msg = `Enrolled ${enrolled} now, ${queued} waiting for their first sign-in.` + (problems.length ? ` Problems: ${problems.slice(0, 5).join("; ")}` : "");
  redirect(`/admin/learners?done=${encodeURIComponent(msg)}`);
}

export async function forceIssueCertificate(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("force_issue_certificate", { p_registration_id: String(formData.get("id")) });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function forceIssueAll(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("force_issue_all", { p_batch_id: String(formData.get("batch_id")) });
  revalidatePath("/admin", "layout");
  back("/admin/certificates", error?.message);
}

export async function adminUpdateLearner(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { error } = await supabase.rpc("admin_update_registration", {
    p_reg: id, p_name: String(formData.get("full_name") ?? ""), p_phone: String(formData.get("phone") ?? ""), p_college: String(formData.get("college") ?? ""),
  });
  revalidatePath("/admin", "layout");
  redirect(`/admin/learners/${id}?${error ? `error=${encodeURIComponent(error.message)}` : "done=Details saved."}`);
}

export async function adminSetLearnerAttendance(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const all = formData.getAll("all").map(String);
  const present = new Set(formData.getAll("present").map(String));
  const rows = all.map((cid) => ({ class_id: cid, registration_id: id, attended: present.has(cid) }));
  const { error } = rows.length ? await supabase.from("attendance").upsert(rows, { onConflict: "class_id,registration_id" }) : { error: null };
  revalidatePath("/admin", "layout");
  redirect(`/admin/learners/${id}?${error ? `error=${encodeURIComponent(error.message)}` : "done=Attendance saved."}`);
}

export async function movePending(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_move_pending", { p_email: String(formData.get("email")), p_from: String(formData.get("from")), p_to: String(formData.get("to")) });
  revalidatePath("/admin", "layout");
  redirect(`/admin/learners?${error ? `error=${encodeURIComponent(error.message)}` : "done=Moved."}`);
}

export async function removePending(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_remove_pending", { p_email: String(formData.get("email")), p_batch: String(formData.get("from")) });
  revalidatePath("/admin", "layout");
  redirect(`/admin/learners?${error ? `error=${encodeURIComponent(error.message)}` : "done=Removed from the waiting list."}`);
}

export async function moveEnrolment(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { error } = await supabase.rpc("admin_move_enrolment", { p_reg: id, p_to: String(formData.get("to")) });
  revalidatePath("/admin", "layout");
  redirect(error ? `/admin/learners/${id}?error=${encodeURIComponent(error.message)}` : "/admin/learners?done=Moved to the new course.");
}

export async function removeEnrolment(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const id = String(formData.get("id"));
  const { error } = await supabase.rpc("admin_remove_enrolment", { p_reg: id });
  revalidatePath("/admin", "layout");
  redirect(error ? `/admin/learners/${id}?error=${encodeURIComponent(error.message)}` : "/admin/learners?done=Removed from the course.");
}

export async function setTemplateCourse(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const course = String(formData.get("batch_id") ?? "");
  const { error } = await supabase.rpc("set_template_course", { p_id: String(formData.get("id")), p_batch: course || null });
  revalidatePath("/admin", "layout");
  redirect(`/admin/templates${error ? `?error=${encodeURIComponent(error.message)}` : ""}`);
}

export async function createCoupons(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const usage = String(formData.get("usage"));
  const maxUses = usage === "once" ? 1 : usage === "multi" ? Math.max(2, Number(formData.get("max_uses")) || 2) : null;
  const { data, error } = await supabase.rpc("create_coupons", {
    p_code: String(formData.get("code") ?? ""),
    p_count: usage === "once" ? Math.max(1, Math.min(200, Number(formData.get("count")) || 1)) : 1,
    p_kind: String(formData.get("kind")),
    p_value: Number(formData.get("value")),
    p_max_uses: maxUses,
    p_batch: String(formData.get("batch_id") ?? "") || null,
    p_expires: String(formData.get("expires_on") ?? "") || null,
    p_note: String(formData.get("note") ?? ""),
  });
  revalidatePath("/admin/coupons");
  if (error) redirect(`/admin/coupons?error=${encodeURIComponent(error.code === "23505" ? "That code already exists." : error.message)}`);
  redirect(`/admin/coupons?made=${encodeURIComponent((data as string[]).join(","))}`);
}

export async function toggleCoupon(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  await supabase.from("coupons").update({ is_active: String(formData.get("active")) === "1" }).eq("id", String(formData.get("id")));
  revalidatePath("/admin/coupons");
  redirect("/admin/coupons");
}

export async function deleteCoupon(formData: FormData) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("coupons").delete().eq("id", String(formData.get("id")));
  revalidatePath("/admin/coupons");
  redirect(`/admin/coupons${error ? `?error=${encodeURIComponent("This coupon has been used, so it can’t be deleted. Turn it off instead.")}` : ""}`);
}
