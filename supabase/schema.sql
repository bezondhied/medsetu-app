-- MedSetu database schema (Supabase / Postgres)
-- Customers never touch tables directly: catalogue tables are read-only to the public,
-- and every write goes through SECURITY DEFINER functions that validate the input.

create extension if not exists pgcrypto;

-- ---------- Catalogue ----------
create table if not exists public.products (
  id text primary key,
  name text not null,
  name_hi text,
  category text not null,
  category_hi text,
  pack text not null,
  pack_hi text,
  salt text,
  mrp numeric(10,2) not null check (mrp > 0),
  price numeric(10,2) not null check (price > 0),
  rx boolean not null default false,
  kind text not null default 'med' check (kind in ('med','ayur')),
  icon text not null default 'strip',
  color text not null default '#09a696',
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.lab_tests (
  id text primary key,
  name text not null,
  name_hi text,
  tag text,
  params text,
  includes text[] not null default '{}',
  mrp numeric(10,2) not null,
  price numeric(10,2) not null,
  active boolean not null default true
);

create table if not exists public.doctors (
  id text primary key,
  name text not null,
  specialty text not null,
  specialty_hi text,
  quals text,
  experience text,
  languages text,
  fee numeric(10,2) not null,
  color text not null default '#0f273e',
  active boolean not null default true
);

-- Pin-code prefixes MedSetu currently delivers to (Year 1: Prayagraj cluster)
create table if not exists public.service_areas (
  prefix text primary key check (prefix ~ '^[0-9]{3}$'),
  district text not null
);

create table if not exists public.coupons (
  code text primary key,
  pct numeric(5,4) not null check (pct > 0 and pct < 1),
  max_off numeric(10,2) not null,
  min_order numeric(10,2) not null default 0,
  label text,
  active boolean not null default true
);

-- ---------- Orders ----------
create sequence if not exists public.order_seq start 1001;

create table if not exists public.orders (
  id text primary key default ('MS' || to_char(now() at time zone 'Asia/Kolkata','YYMMDD') || lpad(nextval('public.order_seq')::text, 5, '0')),
  created_at timestamptz not null default now(),
  customer_name text not null,
  mobile text not null check (mobile ~ '^[6-9][0-9]{9}$'),
  address text not null,
  city text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  payment text not null,
  status text not null check (status in ('Rx pending','Placed','Verified','Packed','Out for delivery','Delivered','Cancelled','Rx rejected')),
  needs_rx boolean not null default false,
  rx_name text,
  rx_image text,               -- compressed image data URL (draft); move to Supabase Storage for production
  subtotal numeric(10,2) not null,
  mrp_total numeric(10,2) not null,
  discount numeric(10,2) not null default 0,
  delivery_fee numeric(10,2) not null default 0,
  total numeric(10,2) not null,
  coupon text,
  source text not null default 'App',
  lang text not null default 'en'
);
create index if not exists orders_mobile_idx on public.orders (mobile, created_at desc);
create index if not exists orders_status_idx on public.orders (status);

create table if not exists public.order_items (
  id bigserial primary key,
  order_id text not null references public.orders(id) on delete cascade,
  item_id text not null,
  kind text not null check (kind in ('med','lab','doc')),
  name text not null,
  qty integer not null check (qty > 0),
  price numeric(10,2) not null,
  mrp numeric(10,2) not null,
  rx boolean not null default false,
  meta jsonb not null default '{}'
);
create index if not exists order_items_order_idx on public.order_items (order_id);

create table if not exists public.order_events (
  id bigserial primary key,
  order_id text not null references public.orders(id) on delete cascade,
  status text not null,
  note text,
  by_staff text,
  created_at timestamptz not null default now()
);

-- ---------- Distribution: partner chemists ----------
create table if not exists public.chemists (
  id text primary key default ('C' || lpad(floor(random()*90000+10000)::text, 5, '0')),
  name text not null,
  village text not null,
  district text not null,
  phone text,
  credit_limit numeric(12,2) not null default 100000,
  status text not null default 'Onboarding' check (status in ('Onboarding','Active','Paused')),
  created_at timestamptz not null default now()
);

create table if not exists public.chemist_supplies (
  id bigserial primary key,
  chemist_id text not null references public.chemists(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  note text,
  created_at timestamptz not null default now()
);

-- ---------- Staff (back office) ----------
create table if not exists public.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  role text not null check (role in ('admin','pharmacist','ops','distribution')),
  password_hash text not null,
  active boolean not null default true
);

create table if not exists public.staff_sessions (
  token uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '12 hours'
);

-- ---------- Row level security ----------
alter table public.products enable row level security;
alter table public.lab_tests enable row level security;
alter table public.doctors enable row level security;
alter table public.service_areas enable row level security;
alter table public.coupons enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;
alter table public.chemists enable row level security;
alter table public.chemist_supplies enable row level security;
alter table public.staff enable row level security;
alter table public.staff_sessions enable row level security;

drop policy if exists "public read products" on public.products;
create policy "public read products" on public.products for select to anon, authenticated using (active);
drop policy if exists "public read labs" on public.lab_tests;
create policy "public read labs" on public.lab_tests for select to anon, authenticated using (active);
drop policy if exists "public read doctors" on public.doctors;
create policy "public read doctors" on public.doctors for select to anon, authenticated using (active);
drop policy if exists "public read areas" on public.service_areas;
create policy "public read areas" on public.service_areas for select to anon, authenticated using (true);
grant select on public.products, public.lab_tests, public.doctors, public.service_areas to anon, authenticated;
-- orders, chemists, staff: no policies => no direct access; use the functions below.

-- ---------- Customer functions ----------
create or replace function public.place_order(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  it jsonb; v_id text; v_kind text; v_qty int;
  v_sub numeric := 0; v_mrp numeric := 0; v_rx boolean := false; v_has_med boolean := false;
  v_disc numeric := 0; v_fee numeric := 0; v_total numeric; v_status text;
  v_code text := upper(nullif(trim(p->>'coupon'), '')); c record;
  pr record; lb record; dr record;
  v_order text; v_pin text := p->>'pincode'; v_mobile text := p->>'mobile';
  v_items jsonb := '[]'::jsonb;
begin
  if coalesce(trim(p->>'name'), '') = '' or coalesce(trim(p->>'address'), '') = '' then raise exception 'missing_details'; end if;
  if v_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'invalid_mobile'; end if;
  if v_pin !~ '^[1-9][0-9]{5}$' or not exists (select 1 from service_areas where prefix = left(v_pin, 3)) then raise exception 'area_not_served'; end if;
  if jsonb_array_length(coalesce(p->'items', '[]'::jsonb)) = 0 then raise exception 'empty_cart'; end if;

  for it in select * from jsonb_array_elements(p->'items') loop
    v_id := it->>'id'; v_kind := it->>'kind'; v_qty := greatest(1, least(20, coalesce((it->>'qty')::int, 1)));
    if v_kind = 'med' then
      select * into pr from products where id = v_id and active for update;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      if pr.stock < v_qty then raise exception 'out_of_stock:%', pr.name; end if;
      v_sub := v_sub + pr.price * v_qty; v_mrp := v_mrp + pr.mrp * v_qty; v_has_med := true;
      if pr.rx then v_rx := true; end if;
      v_items := v_items || jsonb_build_object('item_id', pr.id, 'kind', 'med', 'name', pr.name, 'qty', v_qty, 'price', pr.price, 'mrp', pr.mrp, 'rx', pr.rx, 'meta', '{}'::jsonb);
    elsif v_kind = 'lab' then
      select * into lb from lab_tests where id = v_id and active;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      v_sub := v_sub + lb.price; v_mrp := v_mrp + lb.mrp;
      v_items := v_items || jsonb_build_object('item_id', lb.id, 'kind', 'lab', 'name', lb.name, 'qty', 1, 'price', lb.price, 'mrp', lb.mrp, 'rx', false, 'meta', coalesce(it->'meta', '{}'::jsonb));
    elsif v_kind = 'doc' then
      select * into dr from doctors where id = v_id and active;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      v_sub := v_sub + dr.fee; v_mrp := v_mrp + dr.fee;
      v_items := v_items || jsonb_build_object('item_id', dr.id, 'kind', 'doc', 'name', dr.name || ' (' || dr.specialty || ')', 'qty', 1, 'price', dr.fee, 'mrp', dr.fee, 'rx', false, 'meta', coalesce(it->'meta', '{}'::jsonb));
    else
      raise exception 'unknown_kind:%', v_kind;
    end if;
  end loop;

  if v_rx and coalesce(p->>'rx_image', '') = '' then raise exception 'rx_required'; end if;
  if length(coalesce(p->>'rx_image', '')) > 2000000 then raise exception 'rx_too_large'; end if;

  if v_code is not null then
    select * into c from coupons where code = v_code and active;
    if found and v_sub >= c.min_order then v_disc := least(c.max_off, round(v_sub * c.pct)); else v_code := null; end if;
  end if;
  if v_has_med and v_sub < 499 then v_fee := 49; end if;
  v_total := greatest(0, v_sub - v_disc + v_fee);
  v_status := case when v_rx then 'Rx pending' else 'Placed' end;

  insert into orders (customer_name, mobile, address, city, pincode, payment, status, needs_rx, rx_name, rx_image, subtotal, mrp_total, discount, delivery_fee, total, coupon, source, lang)
  values (trim(p->>'name'), v_mobile, trim(p->>'address'), coalesce(nullif(trim(p->>'city'), ''), (select district from service_areas where prefix = left(v_pin,3))),
          v_pin, coalesce(p->>'payment', 'Cash on delivery'), v_status, v_rx, p->>'rx_name', nullif(p->>'rx_image', ''),
          v_sub, v_mrp, v_disc, v_fee, v_total, v_code, coalesce(p->>'source', 'App'), coalesce(p->>'lang', 'en'))
  returning id into v_order;

  insert into order_items (order_id, item_id, kind, name, qty, price, mrp, rx, meta)
  select v_order, x->>'item_id', x->>'kind', x->>'name', (x->>'qty')::int, (x->>'price')::numeric, (x->>'mrp')::numeric, (x->>'rx')::boolean, x->'meta'
  from jsonb_array_elements(v_items) x;

  update products set stock = stock - (x->>'qty')::int, updated_at = now()
  from jsonb_array_elements(v_items) x where x->>'kind' = 'med' and products.id = x->>'item_id';

  insert into order_events (order_id, status, note) values (v_order, v_status, 'Order placed');
  return jsonb_build_object('id', v_order, 'status', v_status, 'subtotal', v_sub, 'discount', v_disc, 'delivery_fee', v_fee, 'total', v_total, 'coupon', v_code);
end $$;

-- Customer order history. Draft: keyed by mobile after (simulated) OTP; connect a real SMS OTP before launch.
create or replace function public.track_orders(p_mobile text)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(o order by o->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'status', o.status, 'total', o.total, 'payment', o.payment,
           'city', o.city, 'pincode', o.pincode,
           'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'kind', i.kind)) from order_items i where i.order_id = o.id)) o
    from orders o where o.mobile = p_mobile order by o.created_at desc limit 50) s;
$$;

-- ---------- Staff functions ----------
create or replace function public.staff_login(p_email text, p_password text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare s record; t uuid;
begin
  select * into s from staff where lower(email) = lower(trim(p_email)) and active;
  if not found or s.password_hash <> crypt(p_password, s.password_hash) then raise exception 'invalid_login'; end if;
  delete from staff_sessions where expires_at < now();
  insert into staff_sessions (staff_id) values (s.id) returning token into t;
  return jsonb_build_object('token', t, 'name', s.name, 'role', s.role);
end $$;

create or replace function public._staff(p_token uuid, p_roles text[] default null)
returns public.staff language plpgsql security definer set search_path = public as $$
declare s staff;
begin
  select st.* into s from staff_sessions ss join staff st on st.id = ss.staff_id
  where ss.token = p_token and ss.expires_at > now() and st.active;
  if not found then raise exception 'not_authorised'; end if;
  if p_roles is not null and s.role <> 'admin' and not (s.role = any(p_roles)) then raise exception 'role_not_allowed'; end if;
  return s;
end $$;

create or replace function public.admin_dashboard(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return jsonb_build_object(
    'orders_24h', (select count(*) from orders where created_at > now() - interval '24 hours'),
    'value_open', (select coalesce(sum(total),0) from orders where status not in ('Delivered','Cancelled','Rx rejected')),
    'rx_pending', (select count(*) from orders where status = 'Rx pending'),
    'chemists_active', (select count(*) from chemists where status = 'Active'),
    'low_stock', (select count(*) from products where active and stock <= 10),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', to_char(d,'Dy'), 'n', (select count(*) from orders where (created_at at time zone 'Asia/Kolkata')::date = d)) order by d), '[]'::jsonb)
               from generate_series((now() at time zone 'Asia/Kolkata')::date - 6, (now() at time zone 'Asia/Kolkata')::date, '1 day') d),
    'by_city', (select coalesce(jsonb_agg(jsonb_build_object('city', city, 'n', n) order by n desc), '[]'::jsonb) from (select city, count(*) n from orders group by city) x)
  );
end $$;

create or replace function public.admin_orders(p_token uuid, p_status text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'name', o.customer_name, 'mobile', o.mobile, 'address', o.address, 'city', o.city,
      'pincode', o.pincode, 'payment', o.payment, 'status', o.status, 'total', o.total, 'source', o.source, 'needs_rx', o.needs_rx, 'rx_name', o.rx_name,
      'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'kind', i.kind, 'rx', i.rx, 'meta', i.meta)) from order_items i where i.order_id = o.id)) x
    from orders o where p_status is null or o.status = p_status order by o.created_at desc limit 200) s);
end $$;

create or replace function public.admin_rx_queue(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token, array['pharmacist']);
  return (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'name', o.customer_name, 'mobile', o.mobile, 'address', o.address,
      'rx_name', o.rx_name, 'rx_image', o.rx_image,
      'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'rx', i.rx)) from order_items i where i.order_id = o.id)) x
    from orders o where o.status = 'Rx pending' order by o.created_at) s);
end $$;

create or replace function public.admin_set_status(p_token uuid, p_order text, p_status text, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s staff; cur text;
begin
  s := _staff(p_token, case when p_status in ('Verified','Rx rejected') then array['pharmacist'] else array['pharmacist','ops'] end);
  select status into cur from orders where id = p_order for update;
  if not found then raise exception 'unknown_order'; end if;
  if cur = 'Rx pending' and p_status not in ('Verified','Rx rejected','Cancelled') then raise exception 'rx_check_first'; end if;
  update orders set status = p_status where id = p_order;
  if p_status in ('Cancelled','Rx rejected') and cur not in ('Cancelled','Rx rejected') then
    update products set stock = stock + i.qty from order_items i where i.order_id = p_order and i.kind = 'med' and products.id = i.item_id;
  end if;
  insert into order_events (order_id, status, note, by_staff) values (p_order, p_status, p_note, s.name);
  return jsonb_build_object('id', p_order, 'status', p_status);
end $$;

create or replace function public.admin_products(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(to_jsonb(p) order by p.category, p.name), '[]'::jsonb) from products p);
end $$;

create or replace function public.admin_update_product(p_token uuid, p_id text, p_price numeric, p_stock int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r products;
begin
  perform _staff(p_token, array['ops']);
  update products set price = least(mrp, greatest(1, p_price)), stock = greatest(0, p_stock), updated_at = now() where id = p_id returning * into r;
  if not found then raise exception 'unknown_item'; end if;
  return to_jsonb(r);
end $$;

create or replace function public.admin_chemists(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(x order by x->>'created_at'), '[]'::jsonb) from (
    select to_jsonb(c) || jsonb_build_object('month_purchases',
      (select coalesce(sum(amount),0) from chemist_supplies s where s.chemist_id = c.id and s.created_at >= date_trunc('month', now()))) x
    from chemists c) t);
end $$;

create or replace function public.admin_save_chemist(p_token uuid, p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chemists;
begin
  perform _staff(p_token, array['distribution']);
  if coalesce(p->>'id','') = '' then
    insert into chemists (name, village, district, phone, credit_limit) values (p->>'name', p->>'village', p->>'district', p->>'phone', coalesce((p->>'credit_limit')::numeric, 100000)) returning * into r;
  else
    update chemists set status = coalesce(p->>'status', status) where id = p->>'id' returning * into r;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.admin_chemist_supply(p_token uuid, p_chemist text, p_amount numeric)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token, array['distribution']);
  if not exists (select 1 from chemists where id = p_chemist and status = 'Active') then raise exception 'chemist_not_active'; end if;
  insert into chemist_supplies (chemist_id, amount) values (p_chemist, p_amount);
  return jsonb_build_object('ok', true);
end $$;

-- Only the public entry points are callable from the app
revoke all on function public._staff(uuid, text[]) from public, anon, authenticated;
grant execute on function public.place_order(jsonb), public.track_orders(text), public.staff_login(text, text),
  public.admin_dashboard(uuid), public.admin_orders(uuid, text), public.admin_rx_queue(uuid), public.admin_set_status(uuid, text, text, text),
  public.admin_products(uuid), public.admin_update_product(uuid, text, numeric, int), public.admin_chemists(uuid),
  public.admin_save_chemist(uuid, jsonb), public.admin_chemist_supply(uuid, text, numeric) to anon, authenticated;

-- ---------- Partner sign-ups (chemists and doctors joining the network) ----------
create table if not exists public.partner_applications (
  id bigserial primary key,
  kind text not null check (kind in ('chemist','doctor')),
  name text not null,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  place text not null,
  district text not null,
  details text,
  status text not null default 'New' check (status in ('New','Contacted','Approved','Rejected')),
  created_at timestamptz not null default now()
);
alter table public.partner_applications enable row level security;

create or replace function public.partner_apply(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if coalesce(p->>'kind','') not in ('chemist','doctor') then raise exception 'invalid_kind'; end if;
  if coalesce(p->>'phone','') !~ '^[6-9][0-9]{9}$' then raise exception 'invalid_mobile'; end if;
  if coalesce(trim(p->>'name'),'') = '' or coalesce(trim(p->>'place'),'') = '' then raise exception 'missing_details'; end if;
  insert into partner_applications (kind, name, phone, place, district, details)
  values (p->>'kind', trim(p->>'name'), p->>'phone', trim(p->>'place'), coalesce(p->>'district','Prayagraj'), left(p->>'details', 500))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.admin_applications(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc), '[]'::jsonb) from partner_applications a);
end $$;

create or replace function public.admin_set_application(p_token uuid, p_id bigint, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a partner_applications;
begin
  perform _staff(p_token, array['distribution']);
  update partner_applications set status = p_status where id = p_id returning * into a;
  if not found then raise exception 'unknown_application'; end if;
  if p_status = 'Approved' and a.kind = 'chemist' then
    insert into chemists (name, village, district, phone) values (a.name, a.place, a.district, a.phone);
  end if;
  return to_jsonb(a);
end $$;

grant execute on function public.partner_apply(jsonb), public.admin_applications(uuid), public.admin_set_application(uuid, bigint, text) to anon, authenticated;
