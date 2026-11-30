-- 0011: request board: show who replied, accept an offer, exchange contact, notifications. Re-runnable.
alter table public.offers add column if not exists maker_name text;
alter table public.offers add column if not exists accepted boolean not null default false;

-- owners may only change a request's status (not its text/budget after makers have replied)
revoke update on public.requests from authenticated;
grant update (status) on public.requests to authenticated;

create or replace function public._trg_offer_before() returns trigger language plpgsql security definer set search_path = ''
as $$ declare p public.profiles; begin
  select * into p from public.profiles where id = new.maker_id;
  new.maker_name := coalesce(nullif(btrim(p.full_name), ''), split_part(p.email, '@', 1));
  new.accepted := false;
  return new;
end $$;
drop trigger if exists offer_before on public.offers;
create trigger offer_before before insert on public.offers for each row execute function public._trg_offer_before();

create or replace function public._trg_offer_after() returns trigger language plpgsql security definer set search_path = ''
as $$ declare r public.requests; begin
  select * into r from public.requests where id = new.request_id;
  perform public._notify(r.user_id, 'New offer: ₹' || new.price_inr || ' from ' || coalesce(new.maker_name, 'a maker'), left(r.title, 100), '/request');
  return new;
end $$;
drop trigger if exists offer_after on public.offers;
create trigger offer_after after insert on public.offers for each row execute function public._trg_offer_after();

create or replace function public._trg_request_after() returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  insert into public.notifications (user_id, title, body, link)
  select p.id, 'New request' || case when new.budget_inr is not null then ' · budget ₹' || new.budget_inr else '' end, left(new.title, 120), '/maker/requests'
    from public.profiles p where p.role = 'maker' and p.id <> new.user_id;
  return new;
end $$;
drop trigger if exists request_after on public.requests;
create trigger request_after after insert on public.requests for each row execute function public._trg_request_after();

-- Requester picks an offer: request closes, both sides get each other's contact in their notifications.
create or replace function public.accept_offer(p_offer uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare o public.offers; r public.requests; me public.profiles; mk public.profiles;
begin
  select * into o from public.offers where id = p_offer for update;
  if not found then raise exception 'offer not found'; end if;
  select * into r from public.requests where id = o.request_id for update;
  if r.user_id is distinct from auth.uid() then raise exception 'not your request'; end if;
  if r.status <> 'open' then raise exception 'this request is already closed'; end if;
  select * into me from public.profiles where id = r.user_id;
  select * into mk from public.profiles where id = o.maker_id;
  update public.offers set accepted = true where id = p_offer;
  update public.requests set status = 'closed' where id = r.id;
  perform public._notify(o.maker_id, '🎉 Your offer was accepted',
    coalesce(nullif(btrim(me.full_name), ''), 'The requester') || ' · ' || coalesce(nullif(btrim(me.phone), ''), me.email) || ' — contact them to agree the details. ' || left(r.title, 80), '/maker/requests');
  perform public._notify(r.user_id, 'You picked ' || coalesce(o.maker_name, 'a maker') || '’s offer',
    'Contact: ' || coalesce(nullif(btrim(mk.phone), ''), mk.email) || ' — agree the details and pay them directly (UPI). ' || left(r.title, 60), '/request');
end $$;
revoke all on function public.accept_offer(uuid) from public, anon;
grant execute on function public.accept_offer(uuid) to authenticated;
