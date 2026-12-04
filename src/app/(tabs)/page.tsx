import Link from "next/link";
import { Bell } from "@/components/Bell";
import { Logo } from "@/components/Logo";
import { Icon } from "@/components/Icons";
import { CourseCard, type CourseCardData } from "@/components/CourseCard";
import { LEVELS } from "@/components/CourseCard";
import { BannerRow, TileRow, type Banner, type Tile } from "@/components/HomeBlocks";
import { courseKey, groupByCourse } from "@/lib/courses";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { avatarUrl } from "@/lib/certificate";
import { getBanners, getTiles } from "@/lib/products";

const topics = [
  { label: "Basics", icon: "bolt" }, { label: "IoT", icon: "chip" }, { label: "Projects", icon: "tool" },
  { label: "Certificates", icon: "award", href: "/verify" }, { label: "Shop", icon: "bag", href: "/market" },
];
const COLS = "id,name,course_title,description,category,level,banner_path,duration_label,price_inr,registration_open,is_published";
// If a newer migration has not been run yet, fall back so courses still show.
const COLS_BASE = "id,name,course_title,description,category,banner_path,duration_label,price_inr,registration_open,is_published";

export default async function LearnPage({ searchParams }: { searchParams: Promise<{ cat?: string; level?: string }> }) {
  const { cat = "", level = "" } = await searchParams;
  const supabase = await createClient();
  const [profile, banners, customTiles, firstTry] = await Promise.all([
    getProfile(),
    getBanners("learn"),
    getTiles(),
    supabase.from("batches").select(COLS).eq("is_published", true).order("created_at", { ascending: false }),
  ]);
  const batches = firstTry.error
    ? (await supabase.from("batches").select(COLS_BASE).eq("is_published", true).order("created_at", { ascending: false })).data
    : firstTry.data;

  let regs: { batch_id: string; status: "pending" | "approved" | "rejected" }[] = [];
  if (profile) {
    regs = ((await supabase.from("registrations").select("batch_id,status").eq("user_id", profile.id)).data ?? []) as typeof regs;
    if (regs.length === 0) {
      // Admin may have enrolled this email before they ever signed in: claim it now.
      const { data: claimed } = await supabase.rpc("claim_enrolments");
      if (typeof claimed === "number" && claimed > 0) {
        regs = ((await supabase.from("registrations").select("batch_id,status").eq("user_id", profile.id)).data ?? []) as typeof regs;
      }
    }
  }
  const statusOf = new Map(regs.map((r) => [r.batch_id, r.status]));
  const all = (batches ?? []) as CourseCardData[];
  // a hidden course the learner is already in should still be reachable
  const mine = all.filter((b) => statusOf.has(b.id));
  // One card per course: batches of the same course are grouped, and a course you are already in is not offered again.
  const myKeys = new Set(mine.map((b) => courseKey(b.course_title)));
  const exploreAll: CourseCardData[] = groupByCourse(all.filter((b) => !statusOf.has(b.id) && !myKeys.has(courseKey(b.course_title)))).map((g) => {
    const open = g.find((b) => b.registration_open) ?? g[0];
    return { ...open, banner_path: open.banner_path ?? g.find((b) => b.banner_path)?.banner_path ?? null, batch_count: g.length };
  });
  const cats = [...new Set(exploreAll.map((b) => b.category).filter(Boolean))] as string[];
  const levels = LEVELS.filter((l) => exploreAll.some((b) => b.level === l));
  const explore = exploreAll.filter((b) => (!cat || b.category === cat) && (!level || b.level === level));
  const qs = (c: string, l: string) => { const p = new URLSearchParams(); if (c) p.set("cat", c); if (l) p.set("level", l); const t = p.toString(); return t ? `/?${t}` : "/"; };
  const seatsLeft = new Map(
    await Promise.all(explore.map(async (b) => [b.id, (await supabase.rpc("seats_left", { p_batch_id: b.id })).data as number | null] as const)),
  );
  const first = profile?.full_name?.split(" ")[0];
  const photo = avatarUrl(profile?.avatar_path);
  const hasApproved = regs.some((r) => r.status === "approved");

  return (
    <>
      <header className="flex items-start justify-between gap-3 px-5 pt-6">
        <div className="flex items-start gap-3">
          {photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <Link href="/profile"><img src={photo} alt="Your profile" className="h-[38px] w-[38px] rounded-full object-cover" /></Link>
            : <Logo size={38} />}
          <div>
            <h1 className="text-[26px] font-bold leading-none tracking-tight">{first ? `Hi, ${first}` : "Learn"}</h1>
            <p className="mt-1 text-xs leading-snug text-muted">Live online courses by Evol</p>
          </div>
        </div>
        {!profile ? <Link href="/login" className="mt-1 text-sm font-semibold text-evol">Sign in</Link>
          
          : <div className="flex items-center gap-2">{profile.role === "admin" && <Link href="/admin" className="chip bg-space text-white">Admin ›</Link>}<Bell /></div>}
      </header>

      <BannerRow banners={banners as Banner[]} />

      {customTiles.length > 0
        ? <TileRow tiles={customTiles as Tile[]} />
        : (
          <nav className="scroll-row mt-4 flex gap-3 overflow-x-auto px-5 pb-1 pt-1">
            {topics.map((t) => {
              const body = (<><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fde3e3] text-evol"><Icon name={t.icon} className="h-6 w-6" /></span><span className="text-xs font-medium">{t.label}</span></>);
              return t.href
                ? <Link key={t.label} href={t.href} className="flex shrink-0 flex-col items-center gap-1.5">{body}</Link>
                : <span key={t.label} className="flex shrink-0 flex-col items-center gap-1.5">{body}</span>;
            })}
          </nav>
        )}

      <section className="space-y-6 px-5 pt-5">
        {mine.length > 0 && (
          <div>
            <h2 className="mb-2.5 text-lg font-extrabold tracking-tight">My courses</h2>
            <div className="space-y-3">{mine.map((c) => <CourseCard key={c.id} c={c} status={statusOf.get(c.id)} />)}</div>
          </div>
        )}

        {hasApproved && (
          <Link href="/cheatsheet" className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-sm">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-tint text-evol"><Icon name="doc" className="h-5 w-5" /></span>
            <span className="flex-1"><b className="block leading-tight">Placement cheat sheet</b><span className="text-xs text-muted">Formulas, protocols and interview questions · save as PDF</span></span>
            <Icon name="chevron" className="h-4 w-4 text-muted" />
          </Link>
        )}

        <div>
          <h2 className="mb-2.5 text-lg font-extrabold tracking-tight">{mine.length > 0 ? "Explore more courses" : "Courses"}</h2>
          {cats.length > 1 && (
            <div className="scroll-row mb-3 flex gap-2 overflow-x-auto">
              {["", ...cats].map((k) => (
                <Link key={k || "all"} href={qs(k, level)} replace scroll={false} className={`chip shrink-0 px-4 py-1.5 text-sm ${k === cat ? "bg-evol text-white" : "border border-line bg-white"}`}>{k || "All"}</Link>
              ))}
            </div>
          )}
          {levels.length > 1 && (
            <div className="scroll-row -mt-1 mb-3 flex gap-2 overflow-x-auto">
              {["", ...levels].map((k) => (
                <Link key={k || "any"} href={qs(cat, k)} replace scroll={false} className={`chip shrink-0 px-3.5 py-1 text-xs ${k === level ? "bg-space text-white" : "border border-line bg-white text-muted"}`}>{k || "Any level"}</Link>
              ))}
            </div>
          )}
          <div className="space-y-3">
            {explore.map((c) => <CourseCard key={c.id} c={{ ...c, seats_left: seatsLeft.get(c.id) }} />)}
            {explore.length === 0 && (
              <p className="card text-sm text-muted">{mine.length > 0 ? "You’re in every course we have right now. More are coming." : "No course is open right now. Check back soon."}</p>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
