import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icons";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { joinFreeCourse, resubmitRegistration, submitProject } from "@/app/actions";
import { courseKey } from "@/lib/courses";
import { ShareButton } from "@/components/ShareButton";
import { siteAssetUrl } from "@/components/HomeBlocks";
import { CATEGORY_EMOJI } from "@/components/CourseCard";

const lines = (t: string | null | undefined) => (t ?? "").split(/\r?\n/).map((l) => l.replace(/^[-•*]\s*/, "").trim()).filter(Boolean).slice(0, 12);
const DEFAULT_INCLUDES = ["Live online classes by Evol", "Certificate of completion from Evol, verifiable with a QR code", "Placement cheat sheet (electronics & IoT)", "Feedback on your mini project"];

function About({ batch, seats, approved }: { batch: { learn_points: string | null; includes: string | null; prizes: string | null; who_for: string | null; requirements: string | null; starts_on: string | null; duration_label: string | null; price_inr: number; seats: number }; seats: number | null; approved: boolean }) {
  const learn = lines(batch.learn_points), inc = lines(batch.includes), prizes = lines(batch.prizes), need = lines(batch.requirements);
  const receive = inc.length ? inc : DEFAULT_INCLUDES;
  const facts: [string, string][] = [
    ["Duration", batch.duration_label ?? "Live online"],
    ["Starts", batch.starts_on ? new Date(batch.starts_on).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "Soon"],
    ["Fee", batch.price_inr === 0 ? "Free" : `₹${batch.price_inr}`],
    ["Seats", typeof seats === "number" ? `${Math.max(seats, 0)} left` : `${batch.seats}`],
  ];
  const body = (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-2">
        {facts.map(([k, v]) => <div key={k} className="rounded-2xl border border-line bg-white p-2.5 text-center"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{k}</p><p className="mt-0.5 text-[13px] font-extrabold leading-tight">{v}</p></div>)}
      </div>
      {learn.length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-bold tracking-tight">What you’ll learn</h3>
          <ul className="space-y-2 rounded-[22px] border border-line bg-white p-4 shadow-sm">
            {learn.map((l) => <li key={l} className="flex items-start gap-2.5 text-[15px] leading-snug"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-tint text-xs font-bold text-evol">✓</span>{l}</li>)}
          </ul>
        </div>
      )}
      <div>
        <h3 className="mb-2 text-lg font-bold tracking-tight">What you receive</h3>
        <div className="grid gap-2">
          {receive.map((l, i) => <div key={l} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tint text-lg">{["🎥", "🎓", "📄", "🛠️", "⭐", "🤝"][i % 6]}</span><p className="text-sm font-medium leading-snug">{l}</p></div>)}
        </div>
      </div>
      {prizes.length > 0 && (
        <div className="rounded-[22px] bg-gradient-to-br from-[#7a1519] to-[#d91f26] p-4 text-white">
          <h3 className="text-lg font-bold">🏆 Prizes &amp; rewards</h3>
          <ul className="mt-2 space-y-1.5 text-sm">{prizes.map((l) => <li key={l} className="flex gap-2"><span>•</span>{l}</li>)}</ul>
        </div>
      )}
      {batch.who_for && <div><h3 className="mb-1 text-lg font-bold tracking-tight">Who it’s for</h3><p className="text-[15px] leading-relaxed">{batch.who_for}</p></div>}
      {need.length > 0 && (
        <div><h3 className="mb-2 text-lg font-bold tracking-tight">What you need</h3>
          <ul className="space-y-1.5 text-[15px]">{need.map((l) => <li key={l} className="flex gap-2"><span className="text-evol">›</span>{l}</li>)}</ul></div>
      )}
    </div>
  );
  return approved
    ? <details className="rounded-2xl border border-line bg-white p-3"><summary className="cursor-pointer font-semibold">About this course</summary><div className="mt-3">{body}</div></details>
    : body;
}

export default async function CoursePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error: joinError } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const [profile, firstBatch] = await Promise.all([
    getProfile(),
    supabase.from("batches").select("id,name,course_title,description,category,level,banner_path,duration_label,price_inr,seats,starts_on,project_due_on,registration_open,is_published,learn_points,includes,prizes,who_for,requirements,resource_title,resource_path")
      .eq("id", id).maybeSingle(),
  ]);
  type Extra = { resource_title?: string | null; resource_path?: string | null; level?: string | null; learn_points?: string | null; includes?: string | null; prizes?: string | null; who_for?: string | null; requirements?: string | null };
  // If migrations 0012/0013 haven't been run yet, fall back to the basic columns so the page still opens.
  const batch = (firstBatch.error
    ? (await supabase.from("batches").select("id,name,course_title,description,category,banner_path,duration_label,price_inr,seats,starts_on,project_due_on,registration_open,is_published").eq("id", id).maybeSingle()).data
    : firstBatch.data) as ((typeof firstBatch)["data"] & Extra) | null;

  if (!batch || (!batch.is_published && profile?.role !== "admin")) notFound();

  // Other batches of this same course (same title), shown as a picker.
  const { data: sameTitle } = await supabase.from("batches").select("id,name,course_title,starts_on,price_inr,registration_open,banner_path").eq("is_published", true).order("created_at", { ascending: true });
  const siblings = (sameTitle ?? []).filter((b) => courseKey(b.course_title) === courseKey(batch.course_title));
  const siblingSeats = new Map(await Promise.all(siblings.map(async (b) => [b.id, (await supabase.rpc("seats_left", { p_batch_id: b.id })).data as number | null] as const)));
  const heroBanner = batch.banner_path ?? siblings.find((b) => b.banner_path)?.banner_path ?? null;
  const { data: myRegs } = profile ? await supabase.from("registrations").select("batch_id").eq("user_id", profile.id) : { data: [] };
  const myBatchIds = new Set((myRegs ?? []).map((r) => r.batch_id));
  const regQuery = () => supabase.from("registrations").select("*").eq("user_id", profile!.id).eq("batch_id", batch!.id).maybeSingle();
  const [{ data: seats }, first_reg] = await Promise.all([
    batch ? supabase.rpc("seats_left", { p_batch_id: batch.id }) : Promise.resolve({ data: null }),
    profile && batch ? regQuery() : Promise.resolve({ data: null }),
  ]);
  let reg = first_reg.data;
  if (profile && batch && !reg) {
    // Admin may have enrolled this email before they ever signed in: claim it now.
    const { data: claimed } = await supabase.rpc("claim_enrolments");
    if (typeof claimed === "number" && claimed > 0) reg = (await regQuery()).data;
  }

  const approved = reg?.status === "approved";
  const [{ data: classes }, { data: attendance }, { data: submission }, { data: cert }] = approved
    ? await Promise.all([
        supabase.from("classes").select("id,day_no,title,starts_at,join_link").eq("batch_id", batch!.id).order("day_no"),
        supabase.from("attendance").select("class_id,attended").eq("registration_id", reg!.id),
        supabase.from("submissions").select("link,status,note").eq("registration_id", reg!.id).maybeSingle(),
        supabase.from("certificates").select("cert_id,revoked").eq("registration_id", reg!.id).maybeSingle(),
      ])
    : [{ data: null }, { data: null }, { data: null }, { data: null }];

  const total = classes?.length ?? 6;
  const present = (attendance ?? []).filter((a) => a.attended).length;
  const first = (reg?.full_name ?? profile?.full_name)?.split(" ")[0];
  const now = new Date().getTime();
  const next = (classes ?? []).find((c) => !c.starts_at || new Date(c.starts_at).getTime() > now - 2 * 3600e3) ?? classes?.[classes.length - 1];

  const needed = Math.ceil(total / 2);
  const attPct = Math.min(100, Math.round((present / Math.max(needed, 1)) * 100));
  const when = (iso: string | null) => {
    if (!iso) return null;
    const ms = new Date(iso).getTime() - now;
    if (ms < -2 * 3600e3) return "Ended";
    if (ms <= 0) return "Live now";
    const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
    if (h < 1) return `Starts in ${m} min`;
    if (h < 24) return `Starts in ${h}h ${m}m`;
    return `Starts in ${Math.floor(h / 24)} day${h >= 48 ? "s" : ""}`;
  };
  const nextWhen = when(next?.starts_at ?? null);
  
  const tile = "flex min-h-[72px] flex-col justify-between rounded-2xl bg-white p-3 text-left text-[13px] font-semibold leading-tight text-ink";

  return (
    <>
      <div className="relative h-44 bg-gradient-to-br from-[#7a1519] to-[#d91f26]" style={siteAssetUrl(heroBanner) ? { background: `url(${siteAssetUrl(heroBanner)}) center/cover` } : undefined}>
        {!heroBanner && <span className="absolute inset-0 flex items-center justify-center text-7xl opacity-90">{CATEGORY_EMOJI[batch.category] ?? "🎓"}</span>}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
        <Link href="/" className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl shadow" aria-label="Back">‹</Link>
        {batch.level && <span className="absolute left-16 top-[22px] rounded-full bg-black/65 px-3 py-1.5 text-xs font-bold text-white">{batch.level}</span>}
        {!approved && <div className="absolute right-4 top-4"><ShareButton title={batch.course_title} path={`/course/${batch.id}`} free={batch.price_inr === 0} /></div>}
        {approved && <div className="absolute right-4 top-4 rounded-2xl bg-white px-3 py-1.5 text-right shadow"><p className="text-[10px] text-muted">Your code</p><p className="font-mono text-sm font-bold tracking-wider text-evol">{reg.code}</p></div>}
        <div className="absolute inset-x-5 bottom-4 text-white">
          <span className="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-evol">{batch.category}</span>
          <h1 className="mt-1.5 text-[24px] font-extrabold leading-tight">{batch.course_title}</h1>
        </div>
      </div>
      {batch.description && <p className="mx-5 mt-4 text-[15px] leading-relaxed">{batch.description}</p>}

      {siblings.length > 1 && (
        <section className="mt-4">
          <h2 className="mx-5 mb-2 text-lg font-bold tracking-tight">Choose your batch</h2>
          <div className="scroll-row flex gap-2.5 overflow-x-auto px-5">
            {siblings.map((b) => {
              const left = siblingSeats.get(b.id);
              const here = b.id === batch.id;
              return (
                <Link key={b.id} href={`/course/${b.id}`} replace scroll={false} aria-current={here ? "page" : undefined}
                  className={`w-40 shrink-0 rounded-2xl border p-3 ${here ? "border-evol bg-tint" : "border-line bg-white"}`}>
                  <p className="font-extrabold leading-tight">{b.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{b.starts_on ? `Starts ${new Date(b.starts_on).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "Dates soon"}</p>
                  <p className="mt-1.5 text-sm font-bold">{b.price_inr === 0 ? "Free" : `₹${b.price_inr}`}</p>
                  <p className={`text-[11px] font-semibold ${!b.registration_open || left === 0 ? "text-muted" : "text-evol"}`}>
                    {myBatchIds.has(b.id) ? "✓ You’re in" : !b.registration_open ? "Closed" : left === 0 ? "Full" : typeof left === "number" ? `${left} seats left` : "Open"}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {batch && (
        <section className="mx-5 mt-4 rounded-[26px] bg-maroon p-4 text-white shadow-[0_10px_30px_-12px_rgba(122,21,25,.6)]">
          <h2 className="text-lg font-bold leading-tight">{approved ? `Your ${batch.name}` : batch.name}</h2>
          <p className="text-xs text-white/70">
            {batch.duration_label ?? "Live online"} · {batch.seats} seats{!approved && typeof seats === "number" ? ` · ${Math.max(seats, 0)} left` : ""}
          </p>
          {approved ? (
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <a href={next?.join_link ?? "#classes"} {...(next?.join_link ? { target: "_blank", rel: "noopener noreferrer" } : {})} className={tile}>Today&apos;s class<Icon name="play" className="h-5 w-5 self-end text-evol" /></a>
              {batch.resource_path && <a href={batch.resource_path === "builtin" ? "/cheatsheet" : `/course/${batch.id}/resource`} className={tile}>{batch.resource_title ?? "Course resource"}<span className="flex items-center justify-between text-[10px] font-medium text-muted">Open &amp; save PDF<Icon name="doc" className="h-5 w-5 text-evol" /></span></a>}
              <a href="#project" className={tile}>Mini project<Icon name="flag" className="h-5 w-5 self-end text-evol" /></a>
              <a href="#certificate" className={tile}>Certificate<Icon name="award" className="h-5 w-5 self-end text-evol" /></a>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm">{batch.price_inr === 0 ? <b className="text-2xl">Free</b> : <><b className="text-2xl">₹{batch.price_inr}</b> <span className="text-white/60">course fee</span></>}</p>
              {batch.registration_open && !reg && (batch.price_inr === 0
                ? <form action={joinFreeCourse}><input type="hidden" name="batch" value={batch.id} /><button className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-evol">Join free</button></form>
                : <Link href={`/register?batch=${batch.id}`} className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-evol">Register</Link>)}
            </div>
          )}
        </section>
      )}

      <section className="space-y-4 px-5 pt-5">
        <About batch={batch} seats={typeof seats === "number" ? seats : null} approved={approved} />

        {approved && (
          <div className="rounded-[22px] border border-line bg-white p-4 shadow-sm">
            <p className="font-bold">Your path to the certificate</p>
            <ol className="mt-3 space-y-3 text-sm">
              <li className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${present >= needed && total > 0 ? "bg-green-600 text-white" : "bg-tint text-evol"}`}>{present >= needed && total > 0 ? "✓" : "1"}</span>
                <div className="flex-1"><p className="font-semibold">Attend {needed} of {total} classes <span className="font-normal text-muted">· {present} done</span></p>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-evol transition-all" style={{ width: `${attPct}%` }} /></div></div>
              </li>
              <li className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${submission?.status === "accepted" ? "bg-green-600 text-white" : "bg-tint text-evol"}`}>{submission?.status === "accepted" ? "✓" : "2"}</span>
                <div><p className="font-semibold">Mini project accepted</p><p className="text-xs text-muted">{submission ? `Status: ${submission.status.replace("_", " ")}` : "Not submitted yet"}</p></div>
              </li>
              <li className="flex items-start gap-3">
                <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${cert && !cert.revoked ? "bg-green-600 text-white" : "bg-tint text-evol"}`}>{cert && !cert.revoked ? "✓" : "3"}</span>
                <div><p className="font-semibold">Get your certificate</p><p className="text-xs text-muted">{cert && !cert.revoked ? "Ready below" : "Appears here when 1 and 2 are done"}</p></div>
              </li>
            </ol>
          </div>
        )}

        {approved && next && (
          <div>
            <h3 className="mb-2 text-lg font-bold tracking-tight">{first}, continue learning</h3>
            <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-evol text-xl font-bold text-white">{next.day_no}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold leading-tight">Day {next.day_no} · {next.title}</p>
                <p className="truncate text-xs text-muted">{nextWhen ? <b className={nextWhen === "Live now" ? "text-evol" : "text-ink"}>{nextWhen}</b> : null}{nextWhen ? " · " : ""}Join as {reg.code} - {first}</p>
              </div>
              {next.join_link && <a href={next.join_link} target="_blank" rel="noopener noreferrer" className="btn btn-sm">Join</a>}
            </div>
          </div>
        )}

        {joinError && <p className="rounded-xl bg-red-50 p-3 text-sm font-medium text-evol" role="alert">{joinError}</p>}
        {!reg && batch?.registration_open && (batch.price_inr === 0
          ? <form action={joinFreeCourse}><input type="hidden" name="batch" value={batch.id} /><button className="btn w-full">Join free</button></form>
          : <Link href={`/register?batch=${batch.id}`} className="btn w-full">Register for ₹{batch.price_inr}</Link>)}

        {reg?.status === "pending" && (
          <div className="card"><span className="chip bg-amber-100 text-amber-800">Under review</span>
            <p className="mt-2 text-sm text-muted">We&apos;re checking your payment (UTR <b className="text-ink">{reg.utr}</b>). Your code will appear here once approved.</p></div>
        )}
        {reg?.status === "rejected" && (
          <div className="card"><span className="chip bg-red-100 text-evol">Needs a fix</span>
            <p className="mt-2 text-sm">{reg.reject_reason || "We couldn't verify this payment."}</p>
            <form action={resubmitRegistration} className="mt-3"><input type="hidden" name="id" value={reg.id} /><input type="hidden" name="batch" value={batch.id} /><button className="btn btn-sm">Submit again</button></form></div>
        )}

        {approved && (
          <>
            <div id="classes" className="scroll-mt-4">
              <div className="mb-2 flex items-baseline justify-between">
                <h3 className="text-lg font-bold tracking-tight">Classes</h3>
                <span className="text-xs text-muted">Attended {present}/{total} · need {Math.ceil(total / 2)}</span>
              </div>
              <ul className="space-y-2">
                {(classes ?? []).length === 0 && <li className="card text-sm text-muted">Schedule will appear here soon.</li>}
                {(classes ?? []).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3">
                    <div>
                      <p className="text-xs font-semibold text-evol">Day {c.day_no}{(attendance ?? []).some((a) => a.class_id === c.id && a.attended) && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-[10px] font-bold text-green-800">✓ Attended</span>}</p>
                      <p className="font-medium leading-tight">{c.title}</p>
                      {c.starts_at && <p className="text-xs text-muted">{new Date(c.starts_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p>}
                    </div>
                    {c.join_link && <a href={c.join_link} target="_blank" rel="noopener noreferrer" className="btn btn-sm">Join</a>}
                  </li>
                ))}
              </ul>
            </div>

            <div id="project" className="card scroll-mt-4">
              <h3 className="font-bold">Mini project</h3>
              {batch?.project_due_on && <p className="text-xs text-muted">Due {batch.project_due_on}</p>}
              {submission && <p className="mt-2 text-sm">Status: <b>{submission.status.replace("_", " ")}</b></p>}
              {submission?.status !== "accepted" && (
                <form action={submitProject} className="mt-3 space-y-2">
                  <input type="hidden" name="registration_id" value={reg.id} />
                  <input className="input" name="link" type="url" required placeholder="Link to your project (GitHub, Drive, video…)" defaultValue={submission?.link} />
                  <input className="input" name="note" maxLength={500} placeholder="Anything we should know? (optional)" defaultValue={submission?.note ?? ""} />
                  <button className="btn btn-sm">{submission ? "Update submission" : "Submit project"}</button>
                </form>
              )}
            </div>

            <div id="certificate" className="card scroll-mt-4">
              {cert ? (
                <>
                  <p className="font-bold">🎓 Your certificate is ready</p>
                  <p className="mt-1 font-mono text-sm">{cert.cert_id}</p>
                  <Link href={`/verify/${cert.cert_id}`} className="mt-2 inline-block text-sm font-semibold text-evol">View / share verification page ›</Link>
                  <Link href={`/certificate/${cert.cert_id}`} className="btn btn-sm mt-3 w-full">Download certificate (PDF)</Link>
                </>
              ) : (
                <><p className="font-bold">Certificate</p><p className="mt-1 text-sm text-muted">Attend at least 50% of classes and get your mini project accepted. Your certificate appears here.</p></>
              )}
            </div>
          </>
        )}

                {batch && !batch.registration_open && !reg && <p className="card text-sm text-muted">Registration for this batch is closed.</p>}
      </section>
    </>
  );
}
