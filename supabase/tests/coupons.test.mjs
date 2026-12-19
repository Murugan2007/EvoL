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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_admin_learner_edit.sql", "0009_notifications.sql", "0010_fix_enrolments.sql", "0011_request_flow.sql", "0012_course_details.sql", "0013_course_level.sql", "0014_template_per_course_free.sql", "0015_course_resources.sql", "0016_coupons.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0011_request_flow.sql"));
await db.exec(read("0012_course_details.sql"));
await db.exec(read("0013_course_level.sql"));
await db.exec(read("0014_template_per_course_free.sql"));
await db.exec(read("0015_course_resources.sql"));
await db.exec(read("0016_coupons.sql")); // re-runnable

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), L1 = U("11"), L2 = U("22"), L3 = U("33");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','admin@x.com'),('${L1}','a@x.com'),('${L2}','b@x.com'),('${L3}','c@x.com')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'`);
const B = (await db.query(`select id from public.batches limit 1`)).rows[0].id;
await db.exec(`update public.batches set price_inr=99 where id='${B}'`);
await db.exec(`insert into public.batches (name,course_title,category,price_inr,seats) values ('Drone Batch','Drone Intro','Drones',500,50)`);
const D = (await db.query(`select id from public.batches where name='Drone Batch'`)).rows[0].id;
const reg = (u, b, coupon, extra = "") => as(u, "authenticated", `insert into public.registrations (user_id,batch_id,full_name,phone,utr,payer_upi_name,screenshot_path,declaration_ok${coupon ? ",coupon_code" : ""}${extra ? ",amount_inr" : ""}) values ('${u}','${b}','Learner Name','9999999999','UTR${Math.random().toString(36).slice(2, 12).toUpperCase()}','Payer','${u}/p.png',true${coupon ? `,'${coupon}'` : ""}${extra ? `,${extra}` : ""})`);

let r = await as(L1, "authenticated", `select public.create_coupons('ONCE', 1, 'flat', 50, 1, null, null, null)`);
check("learner cannot create coupons", !r.ok);
r = await as(ADMIN, "authenticated", `select public.create_coupons('once', 1, 'flat', 50, 1, null, null, 'for Asha')`);
check("admin creates a one-time coupon", r.ok, r.err);
r = await as(ADMIN, "authenticated", `select public.create_coupons('TEN', 1, 'percent', 10, 2, null, null, null)`);
r = await as(L1, "authenticated", `select * from public.coupons`);
check("learners cannot list coupon codes", r.res.rows.length === 0);

r = await as(L1, "authenticated", `select public.check_coupon('ONCE', '${B}') as c`);
check("valid flat coupon is worth ₹50 off", r.ok && r.res.rows[0].c.ok && r.res.rows[0].c.discount === 50 && r.res.rows[0].c.final === 49, r.err);
r = await as(L1, "authenticated", `select public.check_coupon('nope', '${B}') as c`);
check("unknown code is refused", r.ok && r.res.rows[0].c.ok === false);
r = await reg(L1, B, "ONCE");
check("learner registers with the coupon", r.ok, r.err);
r = await as(ADMIN, "authenticated", `select amount_inr, discount_inr, coupon_code from public.registrations`);
check("registration records amount ₹49, discount ₹50", r.res.rows[0].amount_inr === 49 && r.res.rows[0].discount_inr === 50 && r.res.rows[0].coupon_code === "ONCE");
r = await as(L2, "authenticated", `select public.check_coupon('ONCE', '${B}') as c`);
check("one-time coupon cannot be used by a second person", r.res.rows[0].c.ok === false);
r = await reg(L2, B, "ONCE");
check("registering with a used one-time coupon fails", !r.ok);

r = await reg(L2, B, null, 1);
check("registering without coupon works", r.ok, r.err);
r = await as(ADMIN, "authenticated", `select amount_inr from public.registrations where user_id='${L2}'`);
check("client cannot choose the amount (stamped as full price ₹99)", r.res.rows[0].amount_inr === 99);

// a rejected registration frees its one-time coupon
await db.exec(`update public.registrations set status='rejected' where user_id='${L1}'`);
r = await as(L3, "authenticated", `select public.check_coupon('ONCE', '${B}') as c`);
check("rejected registration frees the coupon", r.res.rows[0].c.ok === true);

// multi-use percent, max 2, once per person
r = await as(L3, "authenticated", `select public.check_coupon('TEN', '${D}') as c`);
check("10% of ₹500 = ₹50 off", r.res.rows[0].c.discount === 50 && r.res.rows[0].c.final === 450);
r = await reg(L3, D, "TEN");
check("first use of multi-use code", r.ok, r.err);
r = await as(L3, "authenticated", `select public.check_coupon('TEN', '${B}') as c`);
check("same person cannot reuse a code", r.res.rows[0].c.ok === false);
r = await reg(L2, D, "TEN"); r = await reg(L1, D, "TEN");
check("multi-use code stops after max uses", !r.ok);

// restrictions
await as(ADMIN, "authenticated", `select public.create_coupons('DRONEONLY', 1, 'percent', 100, null, '${D}', null, null)`);
r = await as(L1, "authenticated", `select public.check_coupon('DRONEONLY', '${B}') as c`);
check("course-specific coupon rejected on another course", r.res.rows[0].c.ok === false);
await as(ADMIN, "authenticated", `select public.create_coupons('OLD', 1, 'flat', 10, null, null, '2020-01-01', null)`);
r = await as(L1, "authenticated", `select public.check_coupon('OLD', '${B}') as c`);
check("expired coupon rejected", r.res.rows[0].c.ok === false);
await db.exec(`update public.coupons set is_active=false where code='TEN'`);
r = await as(L1, "authenticated", `select public.check_coupon('TEN', '${B}') as c`);
check("deactivated coupon rejected", r.res.rows[0].c.ok === false);

// 100% coupon joins without paying
r = await as(L1, "authenticated", `select public.join_free_course('${D}', 'DRONEONLY') as code`);
check("100% coupon joins the course instantly", r.ok && /^EV/.test(r.res.rows[0].code), r.err);
r = await as(L1, "authenticated", `select amount_inr, status from public.registrations where batch_id='${D}' and user_id='${L1}'`);
check("…approved with ₹0 due", r.res.rows[0].amount_inr === 0 && r.res.rows[0].status === "approved");
r = await as(L3, "authenticated", `select public.join_free_course('${B}', null)`);
check("paid course without a covering code cannot be joined free", !r.ok);
r = await as(L3, "authenticated", `select public.join_free_course('${B}', 'ONCE')`);
check("a ₹50 code does not cover a ₹99 fee", !r.ok);

// bulk one-time codes
r = await as(ADMIN, "authenticated", `select public.create_coupons('GIFT', 5, 'percent', 100, 1, null, null, 'giveaway') as codes`);
check("admin makes 5 one-time codes at once", r.ok && r.res.rows[0].codes.length === 5 && new Set(r.res.rows[0].codes).size === 5 && /^GIFT-/.test(r.res.rows[0].codes[0]), r.err);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
