-- 0014: certificate templates per course; free courses (join with one tap). Re-runnable.

-- ── templates per course ───────────────────────────────────────
alter table public.certificate_templates add column if not exists batch_id uuid references public.batches (id) on delete set null;
drop index if exists public.certificate_templates_one_active;
create unique index if not exists certificate_templates_one_active_per_scope
  on public.certificate_templates ((coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid))) where is_active;

create or replace function public.activate_certificate_template(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare t public.certificate_templates;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into t from public.certificate_templates where id = p_id;
  if not found then raise exception 'template not found'; end if;
  update public.certificate_templates set is_active = false
   where is_active and coalesce(batch_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(t.batch_id, '00000000-0000-0000-0000-000000000000'::uuid);
  update public.certificate_templates set is_active = true where id = p_id;
end;
$$;

-- Assign a template to one course (or null = default for every course without its own). It becomes inactive until activated.
create or replace function public.set_template_course(p_id uuid, p_batch uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if p_batch is not null and not exists (select 1 from public.batches where id = p_batch) then raise exception 'course not found'; end if;
  update public.certificate_templates set batch_id = p_batch, is_active = false where id = p_id;
  if not found then raise exception 'template not found'; end if;
end;
$$;
revoke all on function public.set_template_course(uuid, uuid) from public, anon;
grant execute on function public.set_template_course(uuid, uuid) to authenticated;

-- Which course a certificate belongs to (the certificate page needs it to pick the right design).
create or replace function public.certificate_batch(p_cert_id text)
returns uuid language sql stable security definer set search_path = ''
as $$
  select r.batch_id from public.certificates c join public.registrations r on r.id = c.registration_id
   where c.cert_id = upper(btrim(p_cert_id)) and not c.revoked;
$$;
grant execute on function public.certificate_batch(text) to anon, authenticated;

-- ── free courses ───────────────────────────────────────────────
create or replace function public.join_free_course(p_batch uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare b public.batches; prof public.profiles; existing public.registrations; new_code text; nm text;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into b from public.batches where id = p_batch;
  if not found or not b.is_published then raise exception 'course not found'; end if;
  if b.price_inr <> 0 then raise exception 'this course is not free'; end if;
  if not b.registration_open then raise exception 'registration is closed'; end if;
  select * into existing from public.registrations where user_id = auth.uid() and batch_id = p_batch;
  if found then return existing.code; end if;
  if (select count(*) from public.registrations where batch_id = p_batch and status = 'approved') >= b.seats then raise exception 'this course is full'; end if;

  loop
    new_code := 'EV' || public.rand_code(4);
    exit when not exists (select 1 from public.registrations where code = new_code);
  end loop;
  select * into prof from public.profiles where id = auth.uid();
  nm := coalesce(nullif(btrim(prof.full_name), ''), split_part(prof.email, '@', 1));
  if char_length(nm) < 2 then nm := nm || ' .'; end if;
  insert into public.registrations (user_id, batch_id, full_name, phone, utr, payer_upi_name, screenshot_path, declaration_ok, status, code, decided_at)
  values (auth.uid(), p_batch, left(nm, 80), coalesce(nullif(prof.phone, ''), '0000000000'),
          'FREECOURSE' || public.rand_code(6), 'Free course', 'free-course', true, 'approved', new_code, now());
  return new_code;
end;
$$;
revoke all on function public.join_free_course(uuid) from public, anon;
grant execute on function public.join_free_course(uuid) to authenticated;
