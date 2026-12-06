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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_admin_learner_edit.sql", "0009_notifications.sql", "0010_fix_enrolments.sql", "0011_request_flow.sql", "0012_course_details.sql", "0013_course_level.sql", "0014_template_per_course_free.sql", "0015_course_resources.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0011_request_flow.sql"));
await db.exec(read("0012_course_details.sql"));
await db.exec(read("0013_course_level.sql"));
await db.exec(read("0014_template_per_course_free.sql"));
await db.exec(read("0015_course_resources.sql")); // re-runnable

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), L1 = U("11"), L2 = U("22");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','admin@x.com'),('${L1}','asha@x.com'),('${L2}','bala@x.com')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'; update public.profiles set full_name='Asha Raman' where id='${L1}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;
await db.exec(`insert into public.batches (name,course_title,category,price_inr,seats) values ('Free Drone Intro','Drone Intro','Drones',0,2)`);
const F = (await db.query(`select id from public.batches where name='Free Drone Intro'`)).rows[0].id;

// free courses
let r = await as(L1, "authenticated", `select public.join_free_course('${B}')`);
check("cannot join a paid course for free", !r.ok);
r = await as(null, "anon", `select public.join_free_course('${F}')`);
check("anon cannot join", !r.ok);
r = await as(L1, "authenticated", `select public.join_free_course('${F}') as code`);
check("learner joins a free course", r.ok && /^EV/.test(r.res.rows[0].code), r.err);
r = await as(L1, "authenticated", `select public.join_free_course('${F}') as code`);
check("joining twice is harmless", r.ok);
r = await as(L1, "authenticated", `select status, admin_enrolled from public.registrations where batch_id='${F}'`);
check("registration is approved, not marked admin-added", r.res.rows.length === 1 && r.res.rows[0].status === "approved" && r.res.rows[0].admin_enrolled === false);
await as(L2, "authenticated", `select public.join_free_course('${F}')`);
await db.exec(`insert into auth.users (id,email) values ('${U("33")}','c@x.com')`);
r = await as(U("33"), "authenticated", `select public.join_free_course('${F}')`);
check("free course respects seat limit", !r.ok);
await db.exec(`update public.batches set registration_open=false where id='${F}'; delete from public.registrations where user_id='${L2}'`);
r = await as(L2, "authenticated", `select public.join_free_course('${F}')`);
check("closed free course cannot be joined", !r.ok);

// templates per course
await db.exec(`insert into public.certificate_templates (name,image_path) values ('Default','a.png'),('Drone','b.png'),('Other default','c.png')`);
const tid = async (n) => (await db.query(`select id from public.certificate_templates where name='${n}'`)).rows[0].id;
r = await as(ADMIN, "authenticated", `select public.activate_certificate_template('${await tid("Default")}')`);
check("admin activates the default template", r.ok, r.err);
r = await as(ADMIN, "authenticated", `select public.set_template_course('${await tid("Drone")}','${F}')`);
check("admin assigns a template to a course", r.ok, r.err);
r = await as(ADMIN, "authenticated", `select public.activate_certificate_template('${await tid("Drone")}')`);
check("course template can be active alongside the default", r.ok, r.err);
check("two active templates (default + course)", (await db.query(`select count(*)::int n from public.certificate_templates where is_active`)).rows[0].n === 2);
r = await as(ADMIN, "authenticated", `select public.activate_certificate_template('${await tid("Other default")}')`);
check("a new default replaces only the old default", r.ok && (await db.query(`select name from public.certificate_templates where is_active order by name`)).rows.map((x) => x.name).join() === "Drone,Other default");
r = await as(L1, "authenticated", `select public.set_template_course('${await tid("Drone")}', null)`);
check("learner cannot assign templates", !r.ok);
r = await as(ADMIN, "authenticated", `select public.set_template_course('${await tid("Drone")}','${B}')`);
check("moving a template makes it inactive until activated", r.ok && (await db.query(`select is_active from public.certificate_templates where name='Drone'`)).rows[0].is_active === false);

await db.exec(`insert into storage.objects (bucket_id,name) values ('course-files','sheet.pdf')`);
await db.exec(`update public.batches set resource_path='sheet.pdf', resource_title='Cheat sheet' where id='${F}'`);
await db.exec(`update public.batches set registration_open=true where id='${F}'`);
r = await as(L1, "authenticated", `select name from storage.objects where bucket_id='course-files'`);
check("enrolled learner can read the course file", r.ok && r.res.rows.length === 1, r.err);
r = await as(U("33"), "authenticated", `select name from storage.objects where bucket_id='course-files'`);
check("non-enrolled user cannot read it", r.ok && r.res.rows.length === 0);
r = await as(null, "anon", `select name from storage.objects where bucket_id='course-files'`);
check("anonymous cannot read it", !r.ok || r.res.rows.length === 0);
r = await as(L1, "authenticated", `insert into storage.objects (bucket_id,name) values ('course-files','x.pdf')`);
check("learners cannot upload course files", !r.ok);
r = await as(ADMIN, "authenticated", `insert into storage.objects (bucket_id,name) values ('course-files','y.pdf')`);
check("admin can upload course files", r.ok, r.err);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
