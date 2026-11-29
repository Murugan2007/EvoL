-- Evol v1.4 — admin-editable home banners & icons, enrol existing learners, issue certificates to past batches.
-- Run AFTER 0005. Safe to run again.

-- ── banners & icon tiles the admin controls ────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 3145728, array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'])
on conflict (id) do nothing;
drop policy if exists "site assets: admin uploads" on storage.objects;
create policy "site assets: admin uploads" on storage.objects
  for insert to authenticated with check (bucket_id = 'site-assets' and public.is_admin());
drop policy if exists "site assets: admin deletes" on storage.objects;
create policy "site assets: admin deletes" on storage.objects
  for delete to authenticated using (bucket_id = 'site-assets' and public.is_admin());

create table if not exists public.home_banners (
  id          uuid primary key default gen_random_uuid(),
  placement   text not null default 'learn' check (placement in ('learn', 'market')),
  title       text not null check (char_length(title) between 2 and 60),
  subtitle    text check (subtitle is null or char_length(subtitle) <= 120),
  cta_label   text check (cta_label is null or char_length(cta_label) <= 24),
  link        text check (link is null or link ~ '^(/|https://)'),
  image_path  text,
  bg_from     text not null default '#7a1519' check (bg_from ~ '^#[0-9a-fA-F]{6}$'),
  bg_to       text not null default '#d91f26' check (bg_to ~ '^#[0-9a-fA-F]{6}$'),
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create table if not exists public.home_tiles (
  id          uuid primary key default gen_random_uuid(),
  placement   text not null default 'learn' check (placement in ('learn')),
  label       text not null check (char_length(label) between 1 and 20),
  link        text check (link is null or link ~ '^(/|https://)'),
  icon_key    text check (icon_key is null or char_length(icon_key) <= 30),
  emoji       text check (emoji is null or char_length(emoji) <= 8),
  image_path  text,
  sort_order  int  not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.home_banners enable row level security;
alter table public.home_tiles   enable row level security;

drop policy if exists "banners: public reads active" on public.home_banners;
create policy "banners: public reads active" on public.home_banners for select to anon using (is_active);
drop policy if exists "banners: signed-in reads" on public.home_banners;
create policy "banners: signed-in reads" on public.home_banners for select to authenticated using (is_active or public.is_admin());
drop policy if exists "banners: admin writes" on public.home_banners;
create policy "banners: admin writes" on public.home_banners for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "tiles: public reads active" on public.home_tiles;
create policy "tiles: public reads active" on public.home_tiles for select to anon using (is_active);
drop policy if exists "tiles: signed-in reads" on public.home_tiles;
create policy "tiles: signed-in reads" on public.home_tiles for select to authenticated using (is_active or public.is_admin());
drop policy if exists "tiles: admin writes" on public.home_tiles;
create policy "tiles: admin writes" on public.home_tiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ── enrol people who already paid (outside the app) ────────────
create table if not exists public.pending_enrolments (
  email      text not null,
  batch_id   uuid not null references public.batches (id) on delete cascade,
  full_name  text,
  created_at timestamptz not null default now(),
  primary key (email, batch_id)
);
alter table public.pending_enrolments enable row level security;
drop policy if exists "pending: admin reads" on public.pending_enrolments;
create policy "pending: admin reads" on public.pending_enrolments for select to authenticated using (public.is_admin());
drop policy if exists "pending: admin deletes" on public.pending_enrolments;
create policy "pending: admin deletes" on public.pending_enrolments for delete to authenticated using (public.is_admin());
revoke insert, update on public.pending_enrolments from anon, authenticated;

-- internal: make an approved registration with no payment step (used by enrol + claim)
create or replace function public._enrol(p_user uuid, p_batch uuid, p_name text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  existing public.registrations;
  prof public.profiles;
  new_code text;
  nm text;
begin
  select * into existing from public.registrations where user_id = p_user and batch_id = p_batch for update;
  if found and existing.status = 'approved' then return existing.code; end if;

  loop
    new_code := 'EV' || public.rand_code(4);
    exit when not exists (select 1 from public.registrations where code = new_code);
  end loop;

  if found then
    update public.registrations set status = 'approved', code = new_code, reject_reason = null, decided_at = now()
     where id = existing.id;
    return new_code;
  end if;

  select * into prof from public.profiles where id = p_user;
  nm := coalesce(nullif(btrim(p_name), ''), nullif(btrim(prof.full_name), ''), split_part(prof.email, '@', 1));
  if char_length(nm) < 2 then nm := nm || ' .'; end if;
  insert into public.registrations (user_id, batch_id, full_name, phone, utr, payer_upi_name, screenshot_path, declaration_ok, status, code, decided_at)
  values (p_user, p_batch, left(nm, 80), coalesce(nullif(prof.phone, ''), '0000000000'),
          'ADMINADDED' || public.rand_code(6), 'Added by Evol', 'admin-enrolled', true, 'approved', new_code, now());
  return new_code;
end;
$$;
revoke all on function public._enrol(uuid, uuid, text) from public, anon, authenticated;

-- Admin: enrol by email. Already signed up → enrolled now. Not yet → enrolled the moment they first sign in.
create or replace function public.admin_enrol_email(p_email text, p_batch uuid, p_name text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare uid uuid; em text := lower(btrim(p_email));
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'not an email: %', p_email; end if;
  if not exists (select 1 from public.batches where id = p_batch) then raise exception 'batch not found'; end if;
  select id into uid from public.profiles where lower(email) = em;
  if uid is not null then
    return 'enrolled ' || public._enrol(uid, p_batch, p_name);
  end if;
  insert into public.pending_enrolments (email, batch_id, full_name) values (em, p_batch, nullif(btrim(coalesce(p_name, '')), ''))
  on conflict (email, batch_id) do update set full_name = excluded.full_name;
  return 'waiting for first sign-in';
end;
$$;

-- Called for the signed-in person: turns any pending enrolment for their email into a real one.
create or replace function public.claim_enrolments()
returns int language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); em text; r record; n int := 0;
begin
  if uid is null then return 0; end if;
  select lower(email) into em from public.profiles where id = uid;
  if em is null then return 0; end if;
  for r in select * from public.pending_enrolments where email = em loop
    perform public._enrol(uid, r.batch_id, r.full_name);
    delete from public.pending_enrolments where email = em and batch_id = r.batch_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ── certificate override for past batches (attendance wasn't tracked in the app) ──
create or replace function public.force_issue_certificate(p_registration_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare reg public.registrations; new_id text; nm text;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into reg from public.registrations where id = p_registration_id;
  if not found or reg.status <> 'approved' then raise exception 'registration is not approved'; end if;
  select cert_id into new_id from public.certificates where registration_id = p_registration_id;
  if new_id is not null then return new_id; end if;
  select coalesce(nullif(btrim(p.full_name), ''), reg.full_name) into nm from public.profiles p where p.id = reg.user_id;
  loop
    new_id := 'EVL-' || public.rand_code(4) || '-' || public.rand_code(4);
    exit when not exists (select 1 from public.certificates where cert_id = new_id);
  end loop;
  insert into public.certificates (cert_id, registration_id, holder_name) values (new_id, p_registration_id, coalesce(nm, reg.full_name));
  return new_id;
end;
$$;

create or replace function public.force_issue_all(p_batch_id uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare r record; n int := 0;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  for r in select id from public.registrations
            where batch_id = p_batch_id and status = 'approved'
              and not exists (select 1 from public.certificates c where c.registration_id = registrations.id)
  loop
    perform public.force_issue_certificate(r.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.admin_enrol_email(text, uuid, text) from public, anon;
revoke all on function public.claim_enrolments()                  from public, anon;
revoke all on function public.force_issue_certificate(uuid)       from public, anon;
revoke all on function public.force_issue_all(uuid)               from public, anon;
grant execute on function public.admin_enrol_email(text, uuid, text) to authenticated;
grant execute on function public.claim_enrolments()                  to authenticated;
grant execute on function public.force_issue_certificate(uuid)       to authenticated;
grant execute on function public.force_issue_all(uuid)               to authenticated;
