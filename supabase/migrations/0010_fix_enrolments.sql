-- 0010: let admin fix wrong enrolments (waiting list and already-enrolled). Re-runnable.
create or replace function public.admin_move_pending(p_email text, p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.batches where id = p_to) then raise exception 'course not found'; end if;
  if exists (select 1 from public.pending_enrolments where lower(email) = lower(p_email) and batch_id = p_to) then
    delete from public.pending_enrolments where lower(email) = lower(p_email) and batch_id = p_from;
  else
    update public.pending_enrolments set batch_id = p_to where lower(email) = lower(p_email) and batch_id = p_from;
  end if;
end $$;

create or replace function public.admin_remove_pending(p_email text, p_batch uuid)
returns void language plpgsql security definer set search_path = ''
as $$ begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  delete from public.pending_enrolments where lower(email) = lower(p_email) and batch_id = p_batch;
end $$;

-- Move an admin-added learner to another course (their attendance there is cleared; classes differ).
create or replace function public.admin_move_enrolment(p_reg uuid, p_to uuid)
returns void language plpgsql security definer set search_path = ''
as $$ declare r public.registrations; begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into r from public.registrations where id = p_reg for update;
  if not found then raise exception 'registration not found'; end if;
  if not r.admin_enrolled then raise exception 'only learners you added can be moved'; end if;
  if exists (select 1 from public.certificates where registration_id = p_reg) then raise exception 'revoke or remove their certificate first (they already have one)'; end if;
  if not exists (select 1 from public.batches where id = p_to) then raise exception 'course not found'; end if;
  if exists (select 1 from public.registrations where user_id = r.user_id and batch_id = p_to) then raise exception 'they are already in that course'; end if;
  delete from public.attendance where registration_id = p_reg;
  update public.registrations set batch_id = p_to where id = p_reg;
end $$;

create or replace function public.admin_remove_enrolment(p_reg uuid)
returns void language plpgsql security definer set search_path = ''
as $$ declare r public.registrations; begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  select * into r from public.registrations where id = p_reg;
  if not found then raise exception 'registration not found'; end if;
  if not r.admin_enrolled then raise exception 'only learners you added can be removed here'; end if;
  if exists (select 1 from public.certificates where registration_id = p_reg) then raise exception 'they already have a certificate; revoke it first'; end if;
  delete from public.registrations where id = p_reg;
end $$;

revoke all on function public.admin_move_pending(text, uuid, uuid), public.admin_remove_pending(text, uuid), public.admin_move_enrolment(uuid, uuid), public.admin_remove_enrolment(uuid) from public, anon;
grant execute on function public.admin_move_pending(text, uuid, uuid), public.admin_remove_pending(text, uuid), public.admin_move_enrolment(uuid, uuid), public.admin_remove_enrolment(uuid) to authenticated;
