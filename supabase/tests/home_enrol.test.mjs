import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";

const db = new PGlite();
const read = (f) => fs.readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8");
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant execute on function storage.foldername(text) to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0004_profile_cert_templates.sql"));

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
check("migrations 0004 and 0006 are re-runnable", true);
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), L1 = U("11"), L2 = U("22");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','admin@x.com'),('${L1}','asha@x.com'),('${L2}','bala@x.com')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'; update public.profiles set full_name='Asha Raman' where id='${L1}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;

// banners / tiles
let r = await as(L1, "authenticated", `insert into public.home_banners (title) values ('Hack')`);
check("learner cannot add a banner", !r.ok);
r = await as(null, "anon", `insert into public.home_tiles (label) values ('x')`);
check("anon cannot add a tile", !r.ok);
r = await as(ADMIN, "authenticated", `insert into public.home_banners (title,subtitle,link,placement,sort_order) values ('Diwali offer','Kits at 20% off','/market','market',1), ('Hidden one',null,null,'learn',2)`);
check("admin adds banners", r.ok, r.err);
r = await as(ADMIN, "authenticated", `insert into public.home_banners (title,link) values ('Bad link','javascript:alert(1)')`);
check("javascript: links rejected", !r.ok);
r = await as(ADMIN, "authenticated", `insert into public.home_banners (title,bg_from) values ('Bad colour','red')`);
check("invalid colour rejected", !r.ok);
r = await as(ADMIN, "authenticated", `insert into public.home_tiles (label,emoji,link) values ('Robots','🤖','/market?c=Robots')`);
check("admin adds tile", r.ok, r.err);
await db.exec(`update public.home_banners set is_active=false where title='Hidden one'`);
r = await as(null, "anon", `select title from public.home_banners`);
check("anon sees only active banners", r.ok && r.res.rows.length === 1 && r.res.rows[0].title === "Diwali offer", JSON.stringify(r));
r = await as(ADMIN, "authenticated", `select count(*)::int n from public.home_banners`);
check("admin sees inactive too", r.res.rows[0].n === 2);
r = await as(ADMIN, "authenticated", `insert into storage.objects (bucket_id,name) values ('site-assets','a.png')`);
check("admin uploads site asset", r.ok, r.err);
r = await as(L1, "authenticated", `insert into storage.objects (bucket_id,name) values ('site-assets','b.png')`);
check("learner cannot upload site asset", !r.ok);

// enrol
r = await as(L1, "authenticated", `select public.admin_enrol_email('asha@x.com','${B}')`);
check("learner cannot enrol", !r.ok);
r = await as(ADMIN, "authenticated", `select public.admin_enrol_email('not-an-email','${B}') as s`);
check("bad email rejected", !r.ok);
r = await as(ADMIN, "authenticated", `select public.admin_enrol_email(' ASHA@x.com ','${B}') as s`);
check("existing user enrolled instantly (email case/space tolerant)", r.ok && /^enrolled EV/.test(r.res.rows[0].s), JSON.stringify(r));
const code1 = r.res?.rows[0]?.s?.split(" ")[1];
r = await as(L1, "authenticated", `select status, code, full_name from public.registrations`);
check("learner sees approved registration with a code", r.res.rows[0]?.status === "approved" && r.res.rows[0].code === code1);
r = await as(ADMIN, "authenticated", `select public.admin_enrol_email('asha@x.com','${B}') as s`);
check("enrolling twice keeps the same code", r.res.rows[0].s === `enrolled ${code1}`);
r = await as(ADMIN, "authenticated", `select public.admin_enrol_email('newbie@x.com','${B}','Newbie Kumar') as s`);
check("unknown email is queued", r.ok && r.res.rows[0].s === "waiting for first sign-in", JSON.stringify(r));
const NEW = U("33");
await db.exec(`insert into auth.users (id,email) values ('${NEW}','Newbie@X.com')`);
r = await as(L2, "authenticated", `select public.claim_enrolments() as n`);
check("someone else's sign-in doesn't claim it", r.res.rows[0].n === 0);
r = await as(NEW, "authenticated", `select public.claim_enrolments() as n`);
check("claim on first sign-in enrols (case-insensitive)", r.ok && r.res.rows[0].n === 1, JSON.stringify(r));
r = await as(NEW, "authenticated", `select full_name, status from public.registrations`);
check("claimed registration uses the given name", r.res.rows[0]?.full_name === "Newbie Kumar" && r.res.rows[0].status === "approved");
r = await as(NEW, "authenticated", `select public.claim_enrolments() as n`);
check("claim is one-time", r.res.rows[0].n === 0);
r = await as(L2, "authenticated", `select * from public.pending_enrolments`);
check("learners can't read the pending list", r.ok && r.res.rows.length === 0);

// force certificates
const reg1 = (await db.query(`select id from public.registrations where user_id='${L1}'`)).rows[0].id;
r = await as(L1, "authenticated", `select public.force_issue_certificate('${reg1}')`);
check("learner cannot force-issue", !r.ok);
r = await as(ADMIN, "authenticated", `select public.issue_certificate('${reg1}')`);
check("normal issue still blocked without attendance", !r.ok);
r = await as(ADMIN, "authenticated", `select public.force_issue_certificate('${reg1}') as id`);
check("admin override issues it", r.ok && /^EVL-/.test(r.res.rows[0].id), JSON.stringify(r));
r = await as(L1, "authenticated", `select holder_name from public.certificates`);
check("prints profile name", r.res.rows[0]?.holder_name === "Asha Raman");
r = await as(ADMIN, "authenticated", `select public.force_issue_all('${B}') as n`);
check("bulk override issues only the remaining one", r.ok && r.res.rows[0].n === 1, JSON.stringify(r));

// courses
r = await as(L1, "authenticated", `update public.batches set banner_path='x.jpg', category='Drones' where id='${B}'`);
check("learner cannot edit a course (0 rows)", r.ok && r.res.affectedRows === 0, JSON.stringify(r));
r = await as(ADMIN, "authenticated", `update public.batches set banner_path='x.jpg', category='Drones', description='Build and fly your first drone.', duration_label='6 days · live online' where id='${B}'`);
check("admin edits course banner, category, description", r.ok && r.res.affectedRows === 1, JSON.stringify(r));
r = await as(null, "anon", `select category, banner_path, is_published from public.batches where id='${B}'`);
check("anyone can read the course details", r.ok && r.res.rows[0]?.category === "Drones" && r.res.rows[0].is_published === true);
r = await as(ADMIN, "authenticated", `update public.batches set description='${"x".repeat(601)}' where id='${B}'`);
check("over-long description rejected", !r.ok);
r = await as(ADMIN, "authenticated", `insert into public.batches (name,course_title,category) values ('GenesisX','Drone Basics: GenesisX','Drones')`);
check("admin creates a second course", r.ok, r.err);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
