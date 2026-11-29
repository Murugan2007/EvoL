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
for (const f of ["0001_init.sql", "0002_makers_market.sql", "0003_request_kind.sql", "0004_profile_cert_templates.sql", "0005_orders.sql"]) await db.exec(read(f));

let pass = 0, fail = 0;
const as = async (uid, role, q) => {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return { ok: true, res: await db.query(q) }; } catch (e) { return { ok: false, err: e.message }; }
  finally { await db.exec(`reset role;`); }
};
const check = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${n} ${c ? "" : x}`); };
const U = (c) => `00000000-0000-0000-0000-0000000000${c}`;
const ADMIN = U("aa"), M1 = U("b1"), M2 = U("b2"), BUY = U("c1"), BUY2 = U("c2");
await db.exec(`insert into auth.users (id,email) values ('${ADMIN}','a@x'),('${M1}','m1@x'),('${M2}','m2@x'),('${BUY}','b@x'),('${BUY2}','b2@x')`);
await db.exec(`update public.profiles set role='admin' where id='${ADMIN}'; update public.profiles set role='maker' where id in ('${M1}','${M2}')`);
await db.exec(`
  insert into public.products (id,maker_id,title,description,price_inr,stock,status) values
   ('${U("e1")}','${M1}','LED Kit','A kit with LEDs and resistors',150,5,'live'),
   ('${U("e2")}','${M2}','Servo Toy','A tiny servo toy to play with',300,2,'live'),
   ('${U("e3")}','${M1}','Hidden Thing','Not approved yet so not live',999,9,'pending')`);

const order = (u, items, name = "Asha R", phone = "9876543210", addr = "RIT Hostel B, Room 12", note = "null") =>
  as(u, "authenticated", `select public.place_order('${JSON.stringify(items)}'::jsonb,'${name}','${phone}','${addr}',${note}) as id`);

let r = await order(null, [{ id: U("e1"), qty: 1 }]);
check("anon cannot order", !r.ok);
r = await as(null, "anon", `select public.place_order('[]'::jsonb,'A B','9876543210','somewhere','x')`);
check("anon cannot call place_order directly", !r.ok);
r = await order(BUY, []);
check("empty cart rejected", !r.ok);
r = await order(BUY, [{ id: U("e3"), qty: 1 }]);
check("cannot order a product that is not live", !r.ok);
r = await order(BUY, [{ id: U("e1"), qty: 99 }]);
check("cannot order more than stock (qty is capped at 10, stock is 5)", !r.ok);
r = await order(M1, [{ id: U("e1"), qty: 1 }]);
check("maker cannot buy their own product", !r.ok);
r = await order(BUY, [{ id: U("e1"), qty: 1 }], "A", "9876543210");
check("1-letter name rejected", !r.ok);
r = await order(BUY, [{ id: U("e1"), qty: 1 }], "Asha R", "abc");
check("bad phone rejected", !r.ok);
let s = (await db.query(`select stock from public.products where id='${U("e1")}'`)).rows[0].stock;
check("failed orders leave stock untouched", s === 5, s);

r = await order(BUY, [{ id: U("e1"), qty: 2 }, { id: U("e2"), qty: 1 }, { id: U("e1"), qty: 1 }]);
check("valid mixed-maker order succeeds", r.ok, r.err);
const oid = r.res?.rows[0]?.id;
const tot = (await db.query(`select total_inr from public.orders where id='${oid}'`)).rows[0].total_inr;
check("total computed from DB prices (3x150 + 300 = 750), duplicates merged", tot === 750, tot);
s = (await db.query(`select id, stock from public.products order by id`)).rows;
check("stock decremented (5→2, 2→1)", s.find((x) => x.id === U("e1")).stock === 2 && s.find((x) => x.id === U("e2")).stock === 1, JSON.stringify(s));

r = await as(BUY, "authenticated", `select count(*)::int n from public.order_items`);
check("buyer sees own 2 line items", r.res.rows[0].n === 2);
r = await as(BUY2, "authenticated", `select (select count(*) from public.orders)::int o, (select count(*) from public.order_items)::int i`);
check("another buyer sees nothing", r.res.rows[0].o === 0 && r.res.rows[0].i === 0);
r = await as(M1, "authenticated", `select (select count(*) from public.orders)::int o, (select count(*) from public.order_items)::int i`);
check("maker 1 sees the order and only their own line", r.res.rows[0].o === 1 && r.res.rows[0].i === 1, JSON.stringify(r.res?.rows));
r = await as(BUY, "authenticated", `update public.order_items set price_inr = 1`);
check("buyer cannot edit prices", !r.ok);
r = await as(BUY, "authenticated", `insert into public.orders (buyer_id,buyer_name,phone,address,total_inr) values ('${BUY}','X Y','9876543210','abcde',0)`);
check("no direct inserts into orders", !r.ok);

const item = async (m) => (await db.query(`select id from public.order_items where maker_id='${m}'`)).rows[0].id;
const i1 = await item(M1), i2 = await item(M2);
r = await as(M2, "authenticated", `select public.set_order_item_status('${i1}','confirmed')`);
check("maker 2 cannot touch maker 1's item", !r.ok);
r = await as(BUY2, "authenticated", `select public.set_order_item_status('${i1}','cancelled')`);
check("stranger cannot cancel", !r.ok);
r = await as(M1, "authenticated", `select public.set_order_item_status('${i1}','delivered')`);
check("cannot deliver before confirming", !r.ok);
r = await as(M1, "authenticated", `select public.set_order_item_status('${i1}','confirmed')`);
check("maker confirms", r.ok, r.err);
r = await as(BUY, "authenticated", `select public.set_order_item_status('${i1}','cancelled')`);
check("buyer cannot cancel after confirmation", !r.ok);
r = await as(M1, "authenticated", `select public.set_order_item_status('${i1}','delivered')`);
check("maker delivers", r.ok, r.err);
r = await as(M1, "authenticated", `select public.set_order_item_status('${i1}','cancelled')`);
check("delivered is final", !r.ok);
r = await as(BUY, "authenticated", `select public.set_order_item_status('${i2}','cancelled')`);
check("buyer cancels a placed item", r.ok, r.err);
s = (await db.query(`select stock from public.products where id='${U("e2")}'`)).rows[0].stock;
check("cancel restores stock (1→2)", s === 2, s);
r = await as(ADMIN, "authenticated", `select count(*)::int n from public.order_items`);
check("admin sees everything", r.res.rows[0].n === 2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
