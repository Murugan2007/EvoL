-- 0009: in-app notifications (free; no email/push service needed). Re-runnable.
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  body       text,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "notifications: update own" on public.notifications;
create policy "notifications: update own" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from anon, authenticated;
grant update (read_at) on public.notifications to authenticated;
revoke all on public.notifications from anon;

create or replace function public._notify(p_user uuid, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = ''
as $$ insert into public.notifications (user_id, title, body, link) values (p_user, left(p_title, 120), left(p_body, 300), p_link); $$;
revoke all on function public._notify(uuid, text, text, text) from public, anon, authenticated;

-- new order line → maker
create or replace function public._trg_order_item_new() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  perform public._notify(new.maker_id, 'New order: ' || new.title, new.qty || ' × ₹' || new.price_inr || ' — confirm it soon.', '/maker/orders');
  return new;
end $$;
drop trigger if exists order_item_new on public.order_items;
create trigger order_item_new after insert on public.order_items for each row execute function public._trg_order_item_new();

-- order line status change → buyer
create or replace function public._trg_order_item_status() returns trigger language plpgsql security definer set search_path = ''
as $$ declare buyer uuid; begin
  if new.status is distinct from old.status then
    select buyer_id into buyer from public.orders where id = new.order_id;
    perform public._notify(buyer, case new.status when 'confirmed' then 'Order confirmed' when 'delivered' then 'Order delivered' else 'Order cancelled' end,
      new.title, '/orders');
   
  end if;
  return new;
end $$;
drop trigger if exists order_item_status on public.order_items;
create trigger order_item_status after update of status on public.order_items for each row execute function public._trg_order_item_status();

-- registration approved / rejected → learner
create or replace function public._trg_registration_status() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform public._notify(new.user_id,
      case new.status when 'approved' then 'You’re in! Your code is ' || coalesce(new.code, '') else 'Registration needs attention' end,
      case new.status when 'approved' then 'Open your course to see classes and the join link.' else coalesce(new.reject_reason, 'Please check your payment details and register again.') end,
      '/course/' || new.batch_id);
  end if;
  return new;
end $$;
drop trigger if exists registration_status on public.registrations;
create trigger registration_status after update of status on public.registrations for each row execute function public._trg_registration_status();

-- admin-enrolled (insert already approved) → learner
create or replace function public._trg_registration_new() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.status = 'approved' then
    perform public._notify(new.user_id, 'You’ve been added to a course', 'Your code is ' || coalesce(new.code, ''), '/course/' || new.batch_id);
  end if;
  return new;
end $$;
drop trigger if exists registration_new on public.registrations;
create trigger registration_new after insert on public.registrations for each row execute function public._trg_registration_new();

-- certificate issued → learner
create or replace function public._trg_certificate_new() returns trigger language plpgsql security definer set search_path = ''
as $$ declare uid uuid; begin
  select user_id into uid from public.registrations where id = new.registration_id;
  perform public._notify(uid, '🎓 Your certificate is ready', 'Certificate ' || new.cert_id, '/certificate/' || new.cert_id);
  return new;
end $$;
drop trigger if exists certificate_new on public.certificates;
create trigger certificate_new after insert on public.certificates for each row execute function public._trg_certificate_new();

-- new class scheduled → approved learners of that course
create or replace function public._trg_class_new() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  insert into public.notifications (user_id, title, body, link)
  select r.user_id, 'New class: Day ' || new.day_no, left(new.title, 200), '/course/' || new.batch_id
    from public.registrations r where r.batch_id = new.batch_id and r.status = 'approved';
  return new;
end $$;
drop trigger if exists class_new on public.classes;
create trigger class_new after insert on public.classes for each row execute function public._trg_class_new();

-- tidy: keep notifications for 60 days
create or replace function public.mark_notifications_read() returns void language sql security definer set search_path = ''
as $$ update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
      delete from public.notifications where user_id = auth.uid() and created_at < now() - interval '60 days'; $$;
revoke all on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;
