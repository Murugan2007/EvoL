-- 0016: coupons (one-time or multi-use). Discounts are always computed in the database. Re-runnable.

create table if not exists public.coupons (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (code ~ '^[A-Z0-9-]{3,24}$'),
  kind       text not null check (kind in ('percent', 'flat')),
  value      int  not null check (value > 0 and (kind = 'flat' or value <= 100)),
  max_uses   int  check (max_uses is null or max_uses > 0),   -- 1 = one-time, N = multi-use, null = unlimited
  batch_id   uuid references public.batches (id) on delete cascade,  -- null = any course
  expires_on date,
  is_active  boolean not null default true,
  note       text check (note is null or char_length(note) <= 120),
  created_at timestamptz not null default now()
);
alter table public.coupons enable row level security;
drop policy if exists "coupons: admin all" on public.coupons;
create policy "coupons: admin all" on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.coupons from anon;

create table if not exists public.coupon_redemptions (
  id              uuid primary key default gen_random_uuid(),
  coupon_id       uuid not null references public.coupons (id) on delete restrict,
  registration_id uuid not null unique references public.registrations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  discount_inr    int  not null,
  created_at      timestamptz not null default now(),
  unique (coupon_id, user_id)
);
alter table public.coupon_redemptions enable row level security;
drop policy if exists "redemptions: admin read" on public.coupon_redemptions;
create policy "redemptions: admin read" on public.coupon_redemptions for select to authenticated using (public.is_admin());
revoke all on public.coupon_redemptions from anon;
revoke insert, update, delete on public.coupon_redemptions from authenticated;

alter table public.registrations
  add column if not exists coupon_code  text,
  add column if not exists amount_inr   int,
  add column if not exists discount_inr int not null default 0;

-- Work out what a code is worth for this learner and course. Returns jsonb {ok, message, coupon_id, discount, final}.
create or replace function public._coupon_eval(p_code text, p_batch uuid, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare c public.coupons; price int; used int; d int; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into c from public.coupons where code = upper(btrim(coalesce(p_code, '')));
  if not found or not c.is_active then return jsonb_build_object('ok', false, 'message', 'That code isn’t valid.'); end if;
  if c.expires_on is not null and c.expires_on < today then return jsonb_build_object('ok', false, 'message', 'That code has expired.'); end if;
  if c.batch_id is not null and c.batch_id <> p_batch then return jsonb_build_object('ok', false, 'message', 'That code isn’t for this course.'); end if;
  select price_inr into price from public.batches where id = p_batch;
  if price is null then return jsonb_build_object('ok', false, 'message', 'Course not found.'); end if;
  select count(*) into used from public.coupon_redemptions cr join public.registrations r on r.id = cr.registration_id
   where cr.coupon_id = c.id and r.status <> 'rejected';
  if c.max_uses is not null and used >= c.max_uses then
    return jsonb_build_object('ok', false, 'message', case when c.max_uses = 1 then 'That code has already been used.' else 'That code has been fully used.' end);
  end if;
  if exists (select 1 from public.coupon_redemptions cr join public.registrations r on r.id = cr.registration_id
              where cr.coupon_id = c.id and cr.user_id = p_user and r.status <> 'rejected') then
    return jsonb_build_object('ok', false, 'message', 'You have already used this code.');
  end if;
  d := case c.kind when 'percent' then (price * c.value) / 100 else least(c.value, price) end;
  return jsonb_build_object('ok', true, 'message', 'Code applied.', 'coupon_id', c.id, 'discount', d, 'final', price - d);
end $$;
revoke all on function public._coupon_eval(text, uuid, uuid) from public, anon, authenticated;

create or replace function public.check_coupon(p_code text, p_batch uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$ begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  return public._coupon_eval(p_code, p_batch, auth.uid());
end $$;
revoke all on function public.check_coupon(text, uuid) from public, anon;
grant execute on function public.check_coupon(text, uuid) to authenticated;

-- Every new registration gets its expected amount stamped by the database; the client cannot choose it.
create or replace function public._trg_registration_price() returns trigger language plpgsql security definer set search_path = ''
as $$
declare price int; ev jsonb;
begin
  select price_inr into price from public.batches where id = new.batch_id;
  new.coupon_code := nullif(upper(btrim(coalesce(new.coupon_code, ''))), '');
  if new.coupon_code is not null then
    ev := public._coupon_eval(new.coupon_code, new.batch_id, new.user_id);
    if not (ev ->> 'ok')::boolean then raise exception '%', ev ->> 'message'; end if;
    new.discount_inr := (ev ->> 'discount')::int;
    new.amount_inr := (ev ->> 'final')::int;
  else
    new.discount_inr := 0;
    new.amount_inr := case when new.screenshot_path in ('admin-enrolled', 'free-course') then 0 else coalesce(price, 0) end;
  end if;
  return new;
end $$;
drop trigger if exists registration_price on public.registrations;
create trigger registration_price before insert on public.registrations for each row execute function public._trg_registration_price();

create or replace function public._trg_registration_coupon() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.coupon_code is not null then
    insert into public.coupon_redemptions (coupon_id, registration_id, user_id, discount_inr)
    select id, new.id, new.user_id, new.discount_inr from public.coupons where code = new.coupon_code;
  end if;
  return new;
end $$;
drop trigger if exists registration_coupon on public.registrations;
create trigger registration_coupon after insert on public.registrations for each row execute function public._trg_registration_coupon();

-- Joining without paying: free courses, or a coupon that covers the whole fee.
drop function if exists public.join_free_course(uuid);
create or replace function public.join_free_course(p_batch uuid, p_coupon text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare b public.batches; prof public.profiles; existing public.registrations; new_code text; nm text; ev jsonb; v_coupon text := nullif(upper(btrim(coalesce(p_coupon, ''))), '');
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into b from public.batches where id = p_batch;
  if not found or not b.is_published then raise exception 'course not found'; end if;
  if not b.registration_open then raise exception 'registration is closed'; end if;
  select * into existing from public.registrations where user_id = auth.uid() and batch_id = p_batch;
  if found then return existing.code; end if;
  if b.price_inr = 0 then v_coupon := null;
  else
    if v_coupon is null then raise exception 'this course is not free'; end if;
    ev := public._coupon_eval(v_coupon, p_batch, auth.uid());
    if not (ev ->> 'ok')::boolean then raise exception '%', ev ->> 'message'; end if;
    if (ev ->> 'final')::int <> 0 then raise exception 'this code does not cover the full fee'; end if;
  end if;
  if (select count(*) from public.registrations where batch_id = p_batch and status = 'approved') >= b.seats then raise exception 'this course is full'; end if;

  loop
    new_code := 'EV' || public.rand_code(4);
    exit when not exists (select 1 from public.registrations where code = new_code);
  end loop;
  select * into prof from public.profiles where id = auth.uid();
  nm := coalesce(nullif(btrim(prof.full_name), ''), split_part(prof.email, '@', 1));
  if char_length(nm) < 2 then nm := nm || ' .'; end if;
  insert into public.registrations (user_id, batch_id, full_name, phone, utr, payer_upi_name, screenshot_path, declaration_ok, status, code, decided_at, coupon_code)
  values (auth.uid(), p_batch, left(nm, 80), coalesce(nullif(prof.phone, ''), '0000000000'),
          'FREECOURSE' || public.rand_code(6), 'Free course', 'free-course', true, 'approved', new_code, now(), v_coupon);
  return new_code;
end $$;
revoke all on function public.join_free_course(uuid, text) from public, anon;
grant execute on function public.join_free_course(uuid, text) to authenticated;

-- Admin: make one code, or a batch of one-time codes (CODE-XXXXX) to hand out.
create or replace function public.create_coupons(p_code text, p_count int, p_kind text, p_value int, p_max_uses int, p_batch uuid, p_expires date, p_note text)
returns text[] language plpgsql security definer set search_path = ''
as $$
declare out_codes text[] := '{}'; c text; base text := upper(btrim(coalesce(p_code, ''))); i int := 0;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_count < 1 or p_count > 200 then raise exception 'make between 1 and 200 codes at a time'; end if;
  if p_count = 1 and base <> '' then
    c := base;
    insert into public.coupons (code, kind, value, max_uses, batch_id, expires_on, note) values (c, p_kind, p_value, p_max_uses, p_batch, p_expires, nullif(btrim(p_note), ''));
    return array[c];
  end if;
  if base = '' then base := 'EVOL'; end if;
  while i < p_count loop
    c := base || '-' || public.rand_code(5);
    begin
      insert into public.coupons (code, kind, value, max_uses, batch_id, expires_on, note) values (c, p_kind, p_value, p_max_uses, p_batch, p_expires, nullif(btrim(p_note), ''));
      out_codes := out_codes || c; i := i + 1;
    exception when unique_violation then null;
    end;
  end loop;
  return out_codes;
end $$;
revoke all on function public.create_coupons(text, int, text, int, int, uuid, date, text) from public, anon;
grant execute on function public.create_coupons(text, int, text, int, int, uuid, date, text) to authenticated;
