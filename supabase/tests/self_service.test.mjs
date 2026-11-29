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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_self_service.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0008_self_service.sql")); // re-runnable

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
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;
await db.exec(`insert into public.classes (batch_id,day_no,title,starts_at) values ('${B}',1,'Past',now()-interval '1 day'),('${B}',2,'Future',now()+interval '2 days')`);
const C1 = (await db.query(`select id from public.classes where day_no=1`)).rows[0].id;
const C2 = (await db.query(`select id from public.classes where day_no=2`)).rows[0].id;
await as(ADMIN, "authenticated", `select public.admin_enrol_email('asha@x.com','${B}','Asha')`);
await db.exec(`insert into public.registrations (user_id,batch_id,full_name,phone,utr,payer_upi_name,screenshot_path,declaration_ok,status,code) values ('${L2}','${B}','Bala Paid','9999999999','UTR1234567890','Bala','p/x',true,'approved','EVPAID')`);
const reg1 = (await db.query(`select id, admin_enrolled from public.registrations where user_id='${L1}'`)).rows[0];
check("admin-enrolled registration is flagged", reg1.admin_enrolled === true);
check("paid registration is not flagged", (await db.query(`select admin_enrolled from public.registrations where user_id='${L2}'`)).rows[0].admin_enrolled === false);

let r = await as(L1, "authenticated", `select public.mark_my_attendance('${C1}', true)`);
check("founding learner marks a past class", r.ok, r.err);
r = await as(L1, "authenticated", `select attended, self_marked from public.attendance`);
check("it is recorded as self-marked", r.res.rows.length === 1 && r.res.rows[0].self_marked === true);
r = await as(L1, "authenticated", `select public.mark_my_attendance('${C2}', true)`);
check("cannot mark a future class", !r.ok);
r = await as(L2, "authenticated", `select public.mark_my_attendance('${C1}', true)`);
check("paid learner cannot self-mark", !r.ok);
r = await as(null, "anon", `select public.mark_my_attendance('${C1}', true)`);
check("anon cannot self-mark", !r.ok);
r = await as(L1, "authenticated", `select public.mark_my_attendance('${C1}', false)`);
r = await as(L1, "authenticated", `select * from public.attendance`);
check("learner can undo their own tick", r.res.rows.length === 0);
await db.exec(`insert into public.attendance (class_id,registration_id,attended,self_marked) values ('${C1}','${reg1.id}',true,false)`);
await as(L1, "authenticated", `select public.mark_my_attendance('${C1}', false)`);
r = await as(L1, "authenticated", `select * from public.attendance`);
check("cannot undo an admin tick", r.res.rows.length === 1);
r = await as(L1, "authenticated", `insert into public.attendance (class_id,registration_id) values ('${C2}','${reg1.id}')`);
check("direct attendance writes still blocked", !r.ok || r.res.affectedRows === 0);

r = await as(L1, "authenticated", `select public.update_my_registration('${reg1.id}','Asha Raman','98765 43210','RIT Chennai')`);
check("learner edits own details", r.ok, r.err);
r = await as(L1, "authenticated", `select full_name, phone, college, status, code from public.registrations where id='${reg1.id}'`);
check("details saved, status and code untouched", r.res.rows[0].full_name === "Asha Raman" && r.res.rows[0].college === "RIT Chennai" && r.res.rows[0].status === "approved" && /^EV/.test(r.res.rows[0].code));
r = await as(L2, "authenticated", `select public.update_my_registration('${reg1.id}','Hacker','9999999999',null)`);
check("cannot edit someone else's registration", !r.ok);
r = await as(L1, "authenticated", `select public.update_my_registration('${reg1.id}','A','1',null)`);
check("bad name/phone rejected", !r.ok);
r = await as(L1, "authenticated", `update public.registrations set status='pending' where id='${reg1.id}'`);
check("status still not directly editable", !r.ok || r.res.affectedRows === 0);

r = await as(ADMIN, "authenticated", `select public.admin_update_registration('${reg1.id}','Asha R','90000 00000','')`);
check("admin edits a learner's details", r.ok, r.err);
r = await as(L1, "authenticated", `select public.admin_update_registration('${reg1.id}','Me','9000000000',null)`);
check("learner cannot use the admin edit", !r.ok);
r = await as(ADMIN, "authenticated", `insert into public.attendance (class_id,registration_id,attended) values ('${C2}','${reg1.id}',true) on conflict (class_id,registration_id) do update set attended=true`);
check("admin can set attendance for any class", r.ok, r.err);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
