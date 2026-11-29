-- 0008: founding-batch learners (added by admin) can mark their own attendance and edit their details.
-- Re-runnable.

alter table public.registrations add column if not exists admin_enrolled boolean not null default false;
update public.registrations set admin_enrolled = true where screenshot_path = 'admin-enrolled';
alter table public.attendance add column if not exists self_marked boolean not null default false;

-- _enrol: same as 0006 but flags the registration as admin-enrolled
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
  insert into public.registrations (user_id, batch_id, full_name, phone, utr, payer_upi_name, screenshot_path, declaration_ok, status, code, decided_at, admin_enrolled)
  values (p_user, p_batch, left(nm, 80), coalesce(nullif(prof.phone, ''), '0000000000'),
          'ADMINADDED' || public.rand_code(6), 'Added by Evol', 'admin-enrolled', true, 'approved', new_code, now(), true);
  return new_code;
end;
$$;
revoke all on function public._enrol(uuid, uuid, text) from public, anon, authenticated;

-- Learner marks (or unmarks) their own attendance. Only admin-enrolled learners, only for classes that have started,
-- and they can never undo a tick the admin made.
create or replace function public.mark_my_attendance(p_class uuid, p_attended boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare c public.classes; r public.registrations;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select * into c from public.classes where id = p_class;
  if not found then raise exception 'class not found'; end if;
  select * into r from public.registrations
   where user_id = auth.uid() and batch_id = c.batch_id and status = 'approved' and admin_enrolled;
  if not found then raise exception 'self-marking is only for learners added by Evol'; end if;
  if c.starts_at is not null and c.starts_at > now() then raise exception 'this class has not started yet'; end if;

  if p_attended then
    insert into public.attendance (class_id, registration_id, attended, self_marked)
    values (p_class, r.id, true, true)
    on conflict (class_id, registration_id) do update set attended = true
      where public.attendance.attended = false;           -- keeps an admin tick as admin's
  else
    delete from public.attendance where class_id = p_class and registration_id = r.id and self_marked;
  end if;
end;
$$;
revoke all on function public.mark_my_attendance(uuid, boolean) from public, anon;
grant execute on function public.mark_my_attendance(uuid, boolean) to authenticated;

-- Learner edits their own registration details (not payment/status/code).
create or replace function public.update_my_registration(p_reg uuid, p_name text, p_phone text, p_college text)
returns void language plpgsql security definer set search_path = ''
as $$
declare nm text := btrim(p_name); ph text := btrim(p_phone); col text := nullif(btrim(coalesce(p_college, '')), '');
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if char_length(nm) not between 2 and 80 then raise exception 'name must be 2–80 characters'; end if;
  if ph !~ '^[0-9+ -]{10,15}$' then raise exception 'enter a valid phone number'; end if;
  if col is not null and char_length(col) > 120 then raise exception 'college name is too long'; end if;
  update public.registrations set full_name = nm, phone = ph, college = col
   where id = p_reg and user_id = auth.uid() and status = 'approved';
  if not found then raise exception 'registration not found'; end if;
end;
$$;
revoke all on function public.update_my_registration(uuid, text, text, text) from public, anon;
grant execute on function public.update_my_registration(uuid, text, text, text) to authenticated;

-- Admin edits any approved learner's details.
create or replace function public.admin_update_registration(p_reg uuid, p_name text, p_phone text, p_college text)
returns void language plpgsql security definer set search_path = ''
as $$
declare nm text := btrim(p_name); ph text := btrim(p_phone); col text := nullif(btrim(coalesce(p_college, '')), '');
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if char_length(nm) not between 2 and 80 then raise exception 'name must be 2–80 characters'; end if;
  if ph !~ '^[0-9+ -]{10,15}$' then raise exception 'enter a valid phone number'; end if;
  if col is not null and char_length(col) > 120 then raise exception 'college name is too long'; end if;
  update public.registrations set full_name = nm, phone = ph, college = col where id = p_reg;
  if not found then raise exception 'registration not found'; end if;
end;
$$;
revoke all on function public.admin_update_registration(uuid, text, text, text) from public, anon;
grant execute on function public.admin_update_registration(uuid, text, text, text) to authenticated;
