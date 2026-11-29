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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_admin_learner_edit.sql", "0009_notifications.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0009_notifications.sql")); // re-runnable

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), L1 = U("11"), MK = U("33");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','admin@x.com'),('${L1}','asha@x.com'),('${MK}','mk@x.com')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;
const count = async (u) => (await db.query(`select count(*)::int n from public.notifications where user_id='${u}'`)).rows[0].n;
await as(ADMIN, "authenticated", `select public.admin_enrol_email('asha@x.com','${B}','Asha')`);
check("enrolment notifies the learner", (await count(L1)) === 1);
await db.exec(`insert into public.classes (batch_id,day_no,title) values ('${B}',1,'Intro')`);
check("new class notifies enrolled learners", (await count(L1)) === 2);
await db.exec(`insert into public.products (maker_id,title,price_inr,stock,category,status) values ('${MK}','Kit',100,5,'Gadgets','live')`).catch(()=>{});
await db.exec(`insert into public.orders (buyer_id,buyer_name,phone,address,total_inr) values ('${L1}','Asha','9999999999','12 Main Street',100)`);
const oid = (await db.query(`select id from public.orders`)).rows[0].id;
await db.exec(`insert into public.order_items (order_id,maker_id,title,price_inr,qty) values ('${oid}','${MK}','Kit',100,1)`);
check("new order notifies the maker", (await count(MK)) === 1);
await db.exec(`update public.order_items set status='confirmed'`);
check("status change notifies the buyer", (await count(L1)) === 3);
const regId = (await db.query(`select id from public.registrations where user_id='${L1}'`)).rows[0].id;
await as(ADMIN, "authenticated", `select public.force_issue_certificate('${regId}')`);
check("certificate notifies the learner", (await count(L1)) === 4);
let r = await as(L1, "authenticated", `select count(*)::int n from public.notifications`);
check("learner reads own notifications", r.res.rows[0].n === 4);
r = await as(MK, "authenticated", `select count(*)::int n from public.notifications`);
check("others cannot read them", r.res.rows[0].n === 1);
r = await as(L1, "authenticated", `insert into public.notifications (user_id,title) values ('${L1}','fake')`);
check("no direct inserts", !r.ok);
r = await as(L1, "authenticated", `update public.notifications set title='x'`);
check("cannot edit content", !r.ok);
await as(L1, "authenticated", `select public.mark_notifications_read()`);
r = await as(L1, "authenticated", `select count(*)::int n from public.notifications where read_at is null`);
check("mark all read works", r.res.rows[0].n === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
