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
const files = ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql", "0006_home_cms_enrol.sql", "0007_courses.sql", "0008_admin_learner_edit.sql", "0009_notifications.sql", "0010_fix_enrolments.sql", "0011_request_flow.sql", "0012_course_details.sql", "0013_course_level.sql"];
for (const f of files) await db.exec(read(f));
await db.exec(read("0006_home_cms_enrol.sql")); // must be safe to run twice
await db.exec(read("0007_courses.sql"));
await db.exec(read("0011_request_flow.sql"));
await db.exec(read("0012_course_details.sql"));
await db.exec(read("0013_course_level.sql")); // re-runnable

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ASK = U("11"), MK = U("33"), MK2 = U("44"), OTHER = U("55");
await db.exec(`insert into auth.users (id,email) values ('${ASK}','ask@x.com'),('${MK}','mk@x.com'),('${MK2}','mk2@x.com'),('${OTHER}','o@x.com')`);
await db.exec(`update public.profiles set role='maker', full_name='Maker One', phone='9000000001' where id='${MK}'; update public.profiles set role='maker' where id='${MK2}'; update public.profiles set full_name='Asker', phone='9000000002' where id='${ASK}'`);
const n = async (u) => (await db.query(`select count(*)::int n from public.notifications where user_id='${u}'`)).rows[0].n;
let r = await as(ASK, "authenticated", `insert into public.requests (user_id,title,description,kind,budget_inr) values ('${ASK}','Pill box','A pill box that reminds my grandmother','invent',1500)`);
check("learner posts a request", r.ok, r.err);
check("makers are notified of it", (await n(MK)) === 1 && (await n(MK2)) === 1 && (await n(ASK)) === 0);
const RID = (await db.query(`select id from public.requests`)).rows[0].id;
r = await as(MK, "authenticated", `insert into public.offers (request_id,maker_id,message,price_inr) values ('${RID}','${MK}','I will build it with an ESP32',1200)`);
check("maker sends an offer", r.ok, r.err);
check("requester is notified", (await n(ASK)) === 1);
r = await as(ASK, "authenticated", `select maker_name, accepted from public.offers`);
check("requester sees the maker's name", r.res.rows[0]?.maker_name === "Maker One" && r.res.rows[0].accepted === false);
r = await as(OTHER, "authenticated", `select * from public.offers`);
check("strangers cannot see offers", r.res.rows.length === 0);
r = await as(MK, "authenticated", `insert into public.offers (request_id,maker_id,message,price_inr,accepted,maker_name) values ('${RID}','${MK2}','forged offer for another maker',1,true,'x')`);
check("cannot forge an offer for someone else", !r.ok);
r = await as(MK2, "authenticated", `insert into public.offers (request_id,maker_id,message,price_inr,accepted) values ('${RID}','${MK2}','Second maker offer here',900,true)`);
check("a maker cannot pre-accept their own offer", r.ok && (await db.query(`select accepted from public.offers where maker_id='${MK2}'`)).rows[0].accepted === false, r.err);
const OID = (await db.query(`select id from public.offers where maker_id='${MK}'`)).rows[0].id;
r = await as(OTHER, "authenticated", `select public.accept_offer('${OID}')`);
check("only the requester can accept", !r.ok);
r = await as(MK, "authenticated", `select public.accept_offer('${OID}')`);
check("a maker cannot accept their own offer", !r.ok);
r = await as(ASK, "authenticated", `select public.accept_offer('${OID}')`);
check("requester accepts an offer", r.ok, r.err);
r = await as(ASK, "authenticated", `select status from public.requests`);
check("request closes", r.res.rows[0].status === "closed");
r = await as(ASK, "authenticated", `select body from public.notifications where title like 'You picked%'`);
check("requester gets the maker's contact", /9000000001/.test(r.res.rows[0]?.body ?? ""));
r = await as(MK, "authenticated", `select body from public.notifications where title like '%accepted%'`);
check("maker gets the requester's contact", /9000000002/.test(r.res.rows[0]?.body ?? ""));
r = await as(ASK, "authenticated", `select public.accept_offer('${OID}')`);
check("cannot accept twice", !r.ok);
r = await as(ASK, "authenticated", `update public.requests set title='edited title here', status='closed'`);
check("owner cannot edit request text", !r.ok);
r = await as(ASK, "authenticated", `update public.requests set status='closed'`);
check("owner can still close", r.ok, r.err);

r = await as(null, "anon", `select learn_points, prizes from public.batches limit 1`);
check("course detail columns exist and are public", r.ok, r.err);
r = await as(ASK, "authenticated", `update public.batches set prizes='x'`);
check("learners cannot edit course details", !r.ok || r.res.affectedRows === 0);

await db.exec(`update public.batches set level='Advanced' where id=(select id from public.batches limit 1)`);
check("level accepts valid labels", true);
r = await db.exec(`update public.batches set level='Expert'`).then(() => true, () => false);
check("level rejects unknown labels", r === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
