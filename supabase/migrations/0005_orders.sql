-- Evol v1.3 — marketplace orders (cart checkout). Run AFTER 0004.
-- Payment is settled directly between buyer and maker (UPI) once the maker confirms.
-- Prices and stock are ALWAYS taken from the database here, never from the browser.

create table public.orders (
  id          uuid primary key default gen_random_uuid(),
  buyer_id    uuid not null references public.profiles (id) on delete cascade,
  buyer_name  text not null check (char_length(btrim(buyer_name)) between 2 and 80),
  phone       text not null check (phone ~ '^[0-9+ -]{10,15}$'),
  address     text not null check (char_length(btrim(address)) between 5 and 300),
  note        text check (note is null or char_length(note) <= 300),
  total_inr   int  not null check (total_inr >= 0),
  created_at  timestamptz not null default now()
);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);

create table public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  maker_id   uuid not null references public.profiles (id) on delete cascade,
  title      text not null,
  price_inr  int  not null check (price_inr >= 1),
  qty        int  not null check (qty between 1 and 10),
  status     text not null default 'placed' check (status in ('placed', 'confirmed', 'delivered', 'cancelled'))
);
create index order_items_order_idx on public.order_items (order_id);
create index order_items_maker_idx on public.order_items (maker_id, status);

alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

revoke insert, update, delete on public.orders, public.order_items from anon, authenticated;

-- Helper functions avoid a policy loop (orders ↔ order_items) and keep RLS fast.
create or replace function public.is_order_buyer(p_order uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.orders where id = p_order and buyer_id = (select auth.uid())); $$;
create or replace function public.is_order_maker(p_order uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.order_items where order_id = p_order and maker_id = (select auth.uid())); $$;
revoke all on function public.is_order_buyer(uuid), public.is_order_maker(uuid) from public, anon;
grant execute on function public.is_order_buyer(uuid), public.is_order_maker(uuid) to authenticated;

create policy "orders: buyer, involved maker or admin read" on public.orders
  for select to authenticated using (
    buyer_id = (select auth.uid()) or public.is_admin() or public.is_order_maker(id)
  );
create policy "order items: buyer, own maker or admin read" on public.order_items
  for select to authenticated using (
    maker_id = (select auth.uid()) or public.is_admin() or public.is_order_buyer(order_id)
  );

-- Place an order from a cart: p_items = [{"id": "<product uuid>", "qty": 2}, ...]
create or replace function public.place_order(p_items jsonb, p_name text, p_phone text, p_address text, p_note text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  oid uuid;
  r record;
  p public.products;
  total int := 0;
  n int := 0;
begin
  if uid is null then raise exception 'sign in to place an order'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'your cart is empty'; end if;

  insert into public.orders (buyer_id, buyer_name, phone, address, note, total_inr)
  values (uid, btrim(p_name), btrim(p_phone), btrim(p_address), nullif(btrim(coalesce(p_note, '')), ''), 0)
  returning id into oid;

  for r in
    select (e ->> 'id')::uuid as pid, sum(least(greatest((e ->> 'qty')::int, 1), 10))::int as qty
      from jsonb_array_elements(p_items) e group by 1 order by 1
  loop
    select * into p from public.products where id = r.pid for update;
    if not found or p.status <> 'live' then raise exception 'an item in your cart is no longer available'; end if;
    if p.maker_id = uid then raise exception 'you can''t buy your own product'; end if;
    if p.stock < r.qty then raise exception '% has only % left', p.title, p.stock; end if;
    update public.products set stock = stock - r.qty where id = p.id;
    insert into public.order_items (order_id, product_id, maker_id, title, price_inr, qty)
    values (oid, p.id, p.maker_id, p.title, p.price_inr, r.qty);
    total := total + p.price_inr * r.qty;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'your cart is empty'; end if;

  update public.orders set total_inr = total where id = oid;
  return oid;
end;
$$;

-- Status changes. Buyer: cancel while "placed". Maker (own items) or admin: placed→confirmed/cancelled, confirmed→delivered/cancelled.
create or replace function public.set_order_item_status(p_item uuid, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  it public.order_items;
  buyer uuid;
  is_seller boolean;
begin
  if uid is null then raise exception 'sign in first'; end if;
  select * into it from public.order_items where id = p_item for update;
  if not found then raise exception 'item not found'; end if;
  select o.buyer_id into buyer from public.orders o where o.id = it.order_id;
  is_seller := (it.maker_id = uid) or public.is_admin();

  if p_status not in ('confirmed', 'delivered', 'cancelled') then raise exception 'bad status'; end if;
  if it.status in ('delivered', 'cancelled') then raise exception 'this item is already %', it.status; end if;

  if is_seller then
    if p_status = 'confirmed' and it.status <> 'placed' then raise exception 'already confirmed'; end if;
    if p_status = 'delivered' and it.status <> 'confirmed' then raise exception 'confirm the order first'; end if;
  elsif buyer = uid then
    if p_status <> 'cancelled' or it.status <> 'placed' then raise exception 'you can only cancel before the maker confirms'; end if;
  else
    raise exception 'not allowed';
  end if;

  update public.order_items set status = p_status where id = p_item;
  if p_status = 'cancelled' and it.product_id is not null then
    update public.products set stock = stock + it.qty where id = it.product_id;
  end if;
end;
$$;

revoke all on function public.place_order(jsonb, text, text, text, text) from public, anon;
revoke all on function public.set_order_item_status(uuid, text)          from public, anon;
grant execute on function public.place_order(jsonb, text, text, text, text) to authenticated;
grant execute on function public.set_order_item_status(uuid, text)          to authenticated;
