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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_admin_learner_edit.sql", "0009_notifications.sql", "0010_fix_enrolments.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0008_admin_learner_edit.sql"));
await db.exec(read("0010_fix_enrolments.sql")); // re-runnable

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), L1 = U("11");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','admin@x.com'),('${L1}','asha@x.com')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;
await db.exec(`insert into public.batches (name,course_title,category) values ('GenesisX','Drone Basics','Drones')`);
const B2 = (await db.query(`select id from public.batches where name='GenesisX'`)).rows[0].id;
let r = await as(ADMIN, "authenticated", `select public.admin_enrol_email('later@x.com','${B}','Later')`);
r = await as(ADMIN, "authenticated", `select public.admin_move_pending('later@x.com','${B}','${B2}')`);
check("admin moves a waiting-list entry", r.ok, r.err);
check("it is now in the other course", (await db.query(`select 1 from public.pending_enrolments where email='later@x.com' and batch_id='${B2}'`)).rows.length === 1);
r = await as(L1, "authenticated", `select public.admin_move_pending('later@x.com','${B2}','${B}')`);
check("learner cannot move entries", !r.ok);
r = await as(ADMIN, "authenticated", `select public.admin_remove_pending('later@x.com','${B2}')`);
check("admin removes a waiting-list entry", r.ok && (await db.query(`select 1 from public.pending_enrolments`)).rows.length === 0);
await as(ADMIN, "authenticated", `select public.admin_enrol_email('asha@x.com','${B}','Asha')`);
const reg = (await db.query(`select id from public.registrations where user_id='${L1}'`)).rows[0].id;
r = await as(ADMIN, "authenticated", `select public.admin_move_enrolment('${reg}','${B2}')`);
check("admin moves an enrolled learner", r.ok && (await db.query(`select batch_id from public.registrations where id='${reg}'`)).rows[0].batch_id === B2, r.err);
r = await as(L1, "authenticated", `select public.admin_remove_enrolment('${reg}')`);
check("learner cannot remove enrolment", !r.ok);
r = await as(ADMIN, "authenticated", `select public.admin_remove_enrolment('${reg}')`);
check("admin removes a wrong enrolment", r.ok && (await db.query(`select 1 from public.registrations`)).rows.length === 0, r.err);
await db.exec(`insert into public.registrations (user_id,batch_id,full_name,phone,utr,payer_upi_name,screenshot_path,declaration_ok,status,code) values ('${L1}','${B}','Paid One','9999999999','UTR1234567890','Paid','p/x',true,'approved','EVPAID')`);
const paid = (await db.query(`select id from public.registrations`)).rows[0].id;
r = await as(ADMIN, "authenticated", `select public.admin_remove_enrolment('${paid}')`);
check("paying learners are protected from this tool", !r.ok);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
