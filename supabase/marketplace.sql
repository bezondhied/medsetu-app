-- MedSetu marketplace upgrade (run after schema.sql and seed.sql)
-- Best ideas from the Indian market:
--   generic substitutes (Truemeds), Care Plan membership (Tata 1mg), express delivery from the
--   local chemist (Apollo 24|7, quick commerce), chemist marketplace with order routing and
--   wholesale requests (PharmEasy, Netmeds Wholesale).

-- ---------- Generic substitutes ----------
alter table public.products add column if not exists is_generic boolean not null default false;

insert into public.products (id, name, name_hi, category, category_hi, pack, pack_hi, salt, mrp, price, rx, kind, icon, color, stock, is_generic)
select v.nid, regexp_replace(b.name, '( tablet| SR tablet)$', '') || ' (generic)', coalesce(b.name_hi, b.name) || ' (जेनेरिक)',
       b.category, b.category_hi, b.pack, b.pack_hi, b.salt, v.mrp, v.price, b.rx, b.kind, b.icon, '#5b8c7b', 200, true
from (values ('p26','p1',20,15), ('p27','p2',12,9), ('p28','p3',75,59), ('p29','p5',25,18),
             ('p30','p6',40,30), ('p31','p7',60,45), ('p32','p8',58,42), ('p33','p9',60,45)) v(nid, base, mrp, price)
join public.products b on b.id = v.base
on conflict (id) do nothing;

-- ---------- Care Plan membership ----------
create table if not exists public.members (
  mobile text primary key check (mobile ~ '^[6-9][0-9]{9}$'),
  valid_until date not null,
  fee_due boolean not null default true,          -- ₹165 is added to the next order
  free_consult_used boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create or replace function public.plan_status(p_mobile text)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('active', valid_until >= current_date, 'valid_until', valid_until,
                                             'fee_due', fee_due, 'free_consult', not free_consult_used)
                   from members where mobile = p_mobile), jsonb_build_object('active', false));
$$;

create or replace function public.join_plan(p_mobile text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_mobile, '') !~ '^[6-9][0-9]{9}$' then raise exception 'invalid_mobile'; end if;
  if exists (select 1 from members where mobile = p_mobile and valid_until >= current_date) then raise exception 'already_member'; end if;
  insert into members (mobile, valid_until) values (p_mobile, current_date + 180)
  on conflict (mobile) do update set valid_until = current_date + 180, fee_due = true, free_consult_used = false;
  return plan_status(p_mobile);
end $$;

-- ---------- Orders: delivery mode, plan, assigned chemist ----------
alter table public.chemists add column if not exists prefix text check (prefix is null or prefix ~ '^[0-9]{3}$');
alter table public.chemists add column if not exists pin_hash text;
alter table public.orders add column if not exists delivery_mode text not null default 'Standard';
alter table public.orders add column if not exists plan_discount numeric(10,2) not null default 0;
alter table public.orders add column if not exists plan_fee numeric(10,2) not null default 0;
alter table public.orders add column if not exists chemist_id text references public.chemists(id) on delete set null;
create index if not exists orders_chemist_idx on public.orders (chemist_id, status);

update public.chemists set prefix = v.prefix
from (values ('C10101','212'), ('C10102','221'), ('C10103','212'), ('C10104','211'), ('C10105','231'), ('C10106','212')) v(id, prefix)
where chemists.id = v.id and chemists.prefix is null;

-- Nearest active chemist for a pin code: same 3-digit area, fewest open orders
create or replace function public._pick_chemist(p_pin text, p_skip text default null)
returns text language sql security definer set search_path = public as $$
  select c.id from chemists c
  where c.status = 'Active' and c.prefix = left(p_pin, 3) and (p_skip is null or c.id <> p_skip)
  order by (select count(*) from orders o where o.chemist_id = c.id and o.status in ('Rx pending','Placed','Verified','Packed')), c.id
  limit 1;
$$;

create or replace function public.place_order(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  it jsonb; v_id text; v_kind text; v_qty int;
  v_sub numeric := 0; v_mrp numeric := 0; v_med numeric := 0; v_lab numeric := 0; v_rx boolean := false; v_has_med boolean := false;
  v_disc numeric := 0; v_fee numeric := 0; v_total numeric; v_status text;
  v_code text := upper(nullif(trim(p->>'coupon'), '')); c record;
  pr record; lb record; dr record; m record;
  v_order text; v_pin text := p->>'pincode'; v_mobile text := p->>'mobile';
  v_items jsonb := '[]'::jsonb;
  v_member boolean := false; v_pdisc numeric := 0; v_pfee numeric := 0; v_free_doc boolean := false; v_used_free boolean := false;
  v_mode text := case when p->>'delivery' = 'Express' then 'Express' else 'Standard' end;
  v_chem text; v_chem_name text;
begin
  if coalesce(trim(p->>'name'), '') = '' or coalesce(trim(p->>'address'), '') = '' then raise exception 'missing_details'; end if;
  if v_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'invalid_mobile'; end if;
  if v_pin !~ '^[1-9][0-9]{5}$' or not exists (select 1 from service_areas where prefix = left(v_pin, 3)) then raise exception 'area_not_served'; end if;
  if jsonb_array_length(coalesce(p->'items', '[]'::jsonb)) = 0 then raise exception 'empty_cart'; end if;

  select * into m from members where mobile = v_mobile and valid_until >= current_date for update;
  if found then v_member := true; v_free_doc := not m.free_consult_used; end if;

  for it in select * from jsonb_array_elements(p->'items') loop
    v_id := it->>'id'; v_kind := it->>'kind'; v_qty := greatest(1, least(20, coalesce((it->>'qty')::int, 1)));
    if v_kind = 'med' then
      select * into pr from products where id = v_id and active for update;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      if pr.stock < v_qty then raise exception 'out_of_stock:%', pr.name; end if;
      v_sub := v_sub + pr.price * v_qty; v_mrp := v_mrp + pr.mrp * v_qty; v_med := v_med + pr.price * v_qty; v_has_med := true;
      if pr.rx then v_rx := true; end if;
      v_items := v_items || jsonb_build_object('item_id', pr.id, 'kind', 'med', 'name', pr.name, 'qty', v_qty, 'price', pr.price, 'mrp', pr.mrp, 'rx', pr.rx, 'meta', '{}'::jsonb);
    elsif v_kind = 'lab' then
      select * into lb from lab_tests where id = v_id and active;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      v_sub := v_sub + lb.price; v_mrp := v_mrp + lb.mrp; v_lab := v_lab + lb.price;
      v_items := v_items || jsonb_build_object('item_id', lb.id, 'kind', 'lab', 'name', lb.name, 'qty', 1, 'price', lb.price, 'mrp', lb.mrp, 'rx', false, 'meta', coalesce(it->'meta', '{}'::jsonb));
    elsif v_kind = 'doc' then
      select * into dr from doctors where id = v_id and active;
      if not found then raise exception 'unknown_item:%', v_id; end if;
      v_sub := v_sub + dr.fee; v_mrp := v_mrp + dr.fee;
      if v_member and v_free_doc and not v_used_free then v_pdisc := v_pdisc + dr.fee; v_used_free := true; end if;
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

  if v_has_med then v_chem := _pick_chemist(v_pin); end if;
  if v_mode = 'Express' and (not v_has_med or left(v_pin, 3) <> '211' or v_chem is null) then raise exception 'express_unavailable'; end if;

  if v_member then
    v_pdisc := v_pdisc + least(500, round(v_med * 0.05)) + round(v_lab * 0.10);
    if m.fee_due then v_pfee := 165; end if;
  elsif v_has_med and v_sub < 499 then v_fee := 49;
  end if;
  if v_mode = 'Express' then v_fee := v_fee + 29; end if;

  v_total := greatest(0, v_sub - v_disc - v_pdisc + v_fee + v_pfee);
  v_status := case when v_rx then 'Rx pending' else 'Placed' end;

  insert into orders (customer_name, mobile, address, city, pincode, payment, status, needs_rx, rx_name, rx_image, subtotal, mrp_total, discount, delivery_fee, total, coupon, source, lang,
                      delivery_mode, plan_discount, plan_fee, chemist_id)
  values (trim(p->>'name'), v_mobile, trim(p->>'address'), coalesce(nullif(trim(p->>'city'), ''), (select district from service_areas where prefix = left(v_pin,3))),
          v_pin, coalesce(p->>'payment', 'Cash on delivery'), v_status, v_rx, p->>'rx_name', nullif(p->>'rx_image', ''),
          v_sub, v_mrp, v_disc, v_fee, v_total, v_code, coalesce(p->>'source', 'App'), coalesce(p->>'lang', 'en'),
          v_mode, v_pdisc, v_pfee, v_chem)
  returning id into v_order;

  insert into order_items (order_id, item_id, kind, name, qty, price, mrp, rx, meta)
  select v_order, x->>'item_id', x->>'kind', x->>'name', (x->>'qty')::int, (x->>'price')::numeric, (x->>'mrp')::numeric, (x->>'rx')::boolean, x->'meta'
  from jsonb_array_elements(v_items) x;

  update products set stock = stock - (x->>'qty')::int, updated_at = now()
  from jsonb_array_elements(v_items) x where x->>'kind' = 'med' and products.id = x->>'item_id';

  if v_member then
    update members set fee_due = false, free_consult_used = free_consult_used or v_used_free where mobile = v_mobile;
  end if;

  select name into v_chem_name from chemists where id = v_chem;
  insert into order_events (order_id, status, note) values (v_order, v_status, 'Order placed' || coalesce(' · assigned to ' || v_chem_name, ''));
  return jsonb_build_object('id', v_order, 'status', v_status, 'subtotal', v_sub, 'mrp_total', v_mrp, 'discount', v_disc, 'delivery_fee', v_fee, 'total', v_total,
                            'coupon', v_code, 'plan_discount', v_pdisc, 'plan_fee', v_pfee, 'delivery_mode', v_mode, 'chemist', v_chem_name);
end $$;

create or replace function public.track_orders(p_mobile text)
returns jsonb language sql security definer set search_path = public as $$
  select coalesce(jsonb_agg(o order by o->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'status', o.status, 'total', o.total, 'payment', o.payment,
           'city', o.city, 'pincode', o.pincode, 'delivery_mode', o.delivery_mode, 'mrp_total', o.mrp_total,
           'chemist', (select name from chemists where id = o.chemist_id),
           'items', (select jsonb_agg(jsonb_build_object('item_id', i.item_id, 'name', i.name, 'qty', i.qty, 'kind', i.kind)) from order_items i where i.order_id = o.id)) o
    from orders o where o.mobile = p_mobile order by o.created_at desc limit 50) s;
$$;

-- ---------- Chemist portal ----------
create table if not exists public.chemist_sessions (
  token uuid primary key default gen_random_uuid(),
  chemist_id text not null references public.chemists(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '12 hours'
);
create table if not exists public.chemist_requests (
  id bigserial primary key,
  chemist_id text not null references public.chemists(id) on delete cascade,
  items text not null,
  status text not null default 'Requested' check (status in ('Requested','Dispatched','Cancelled')),
  created_at timestamptz not null default now()
);
alter table public.chemist_sessions enable row level security;
alter table public.chemist_requests enable row level security;

create or replace function public.chemist_login(p_id text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c record; t uuid;
begin
  select * into c from chemists where id = upper(trim(p_id)) and status = 'Active' and pin_hash is not null;
  if not found or c.pin_hash <> crypt(coalesce(p_pin, ''), c.pin_hash) then raise exception 'invalid_login'; end if;
  delete from chemist_sessions where expires_at < now();
  insert into chemist_sessions (chemist_id) values (c.id) returning token into t;
  return jsonb_build_object('token', t, 'id', c.id, 'name', c.name);
end $$;

create or replace function public._chemist(p_token uuid)
returns public.chemists language plpgsql security definer set search_path = public as $$
declare c chemists;
begin
  select ch.* into c from chemist_sessions s join chemists ch on ch.id = s.chemist_id
  where s.token = p_token and s.expires_at > now() and ch.status = 'Active';
  if not found then raise exception 'not_authorised'; end if;
  return c;
end $$;

create or replace function public.chemist_home(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c chemists;
begin
  c := _chemist(p_token);
  return jsonb_build_object(
    'chemist', jsonb_build_object('id', c.id, 'name', c.name, 'village', c.village, 'district', c.district, 'credit_limit', c.credit_limit),
    'month_purchases', (select coalesce(sum(amount),0) from chemist_supplies s where s.chemist_id = c.id and s.created_at >= date_trunc('month', now())),
    'orders', (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
       select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'name', o.customer_name, 'mobile', o.mobile, 'address', o.address,
         'pincode', o.pincode, 'status', o.status, 'delivery_mode', o.delivery_mode, 'total', o.total, 'payment', o.payment,
         'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'rx', i.rx)) from order_items i where i.order_id = o.id and i.kind = 'med')) x
       from orders o where o.chemist_id = c.id
         and (o.status in ('Rx pending','Placed','Verified','Packed','Out for delivery') or o.created_at > now() - interval '3 days')
       order by o.created_at desc limit 100) t),
    'requests', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (select * from chemist_requests where chemist_id = c.id order by created_at desc limit 20) r)
  );
end $$;

create or replace function public.chemist_set_status(p_token uuid, p_order text, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c chemists; cur text;
begin
  c := _chemist(p_token);
  select status into cur from orders where id = p_order and chemist_id = c.id for update;
  if not found then raise exception 'unknown_order'; end if;
  if cur = 'Rx pending' then raise exception 'rx_check_first'; end if;
  if not ((cur in ('Placed','Verified') and p_status = 'Packed') or (cur = 'Packed' and p_status = 'Out for delivery')
          or (cur = 'Out for delivery' and p_status = 'Delivered')) then raise exception 'invalid_step'; end if;
  update orders set status = p_status where id = p_order;
  insert into order_events (order_id, status, note, by_staff) values (p_order, p_status, 'By partner chemist', c.name);
  return jsonb_build_object('id', p_order, 'status', p_status);
end $$;

create or replace function public.chemist_decline(p_token uuid, p_order text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c chemists; o record; nxt text;
begin
  c := _chemist(p_token);
  select * into o from orders where id = p_order and chemist_id = c.id for update;
  if not found then raise exception 'unknown_order'; end if;
  if o.status not in ('Rx pending','Placed','Verified') then raise exception 'invalid_step'; end if;
  nxt := _pick_chemist(o.pincode, c.id);
  update orders set chemist_id = nxt where id = p_order;
  insert into order_events (order_id, status, note, by_staff) values (p_order, o.status, 'Declined; moved to ' || coalesce((select name from chemists where id = nxt), 'MedSetu hub'), c.name);
  return jsonb_build_object('id', p_order, 'moved_to', coalesce((select name from chemists where id = nxt), 'MedSetu hub'));
end $$;

create or replace function public.chemist_request_stock(p_token uuid, p_items text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c chemists; v_id bigint;
begin
  c := _chemist(p_token);
  if length(trim(coalesce(p_items, ''))) < 3 then raise exception 'missing_details'; end if;
  insert into chemist_requests (chemist_id, items) values (c.id, left(trim(p_items), 1000)) returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

-- ---------- Admin additions ----------
create or replace function public.admin_set_chemist(p_token uuid, p_chemist text, p_prefix text, p_pin text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r chemists;
begin
  perform _staff(p_token, array['distribution']);
  if coalesce(p_prefix, '') <> '' and p_prefix !~ '^[0-9]{3}$' then raise exception 'invalid_prefix'; end if;
  if coalesce(p_pin, '') <> '' and p_pin !~ '^[0-9]{4,6}$' then raise exception 'invalid_pin'; end if;
  update chemists set prefix = coalesce(nullif(p_prefix, ''), prefix),
                      pin_hash = case when coalesce(p_pin, '') <> '' then crypt(p_pin, gen_salt('bf')) else pin_hash end
  where id = p_chemist returning * into r;
  if not found then raise exception 'unknown_chemist'; end if;
  return to_jsonb(r) - 'pin_hash' || jsonb_build_object('has_pin', r.pin_hash is not null);
end $$;

create or replace function public.admin_chemists(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(x order by x->>'created_at'), '[]'::jsonb) from (
    select (to_jsonb(c) - 'pin_hash') || jsonb_build_object('has_pin', c.pin_hash is not null,
      'month_purchases', (select coalesce(sum(amount),0) from chemist_supplies s where s.chemist_id = c.id and s.created_at >= date_trunc('month', now())),
      'open_orders', (select count(*) from orders o where o.chemist_id = c.id and o.status in ('Rx pending','Placed','Verified','Packed','Out for delivery'))) x
    from chemists c) t);
end $$;

create or replace function public.admin_chemist_requests(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('chemist', c.name, 'village', c.village) order by r.created_at desc), '[]'::jsonb)
          from chemist_requests r join chemists c on c.id = r.chemist_id);
end $$;

create or replace function public.admin_set_request(p_token uuid, p_id bigint, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r chemist_requests;
begin
  perform _staff(p_token, array['distribution']);
  if p_status not in ('Dispatched','Cancelled') then raise exception 'invalid_step'; end if;
  update chemist_requests set status = p_status where id = p_id and status = 'Requested' returning * into r;
  if not found then raise exception 'unknown_request'; end if;
  return to_jsonb(r);
end $$;

create or replace function public.admin_orders(p_token uuid, p_status text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform _staff(p_token);
  return (select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) from (
    select jsonb_build_object('id', o.id, 'created_at', o.created_at, 'name', o.customer_name, 'mobile', o.mobile, 'address', o.address, 'city', o.city,
      'pincode', o.pincode, 'payment', o.payment, 'status', o.status, 'total', o.total, 'source', o.source, 'needs_rx', o.needs_rx, 'rx_name', o.rx_name,
      'delivery_mode', o.delivery_mode, 'chemist', (select name from chemists where id = o.chemist_id),
      'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'qty', i.qty, 'kind', i.kind, 'rx', i.rx, 'meta', i.meta)) from order_items i where i.order_id = o.id)) x
    from orders o where p_status is null or o.status = p_status order by o.created_at desc limit 200) s);
end $$;

revoke all on function public._pick_chemist(text, text), public._chemist(uuid) from public, anon, authenticated;
grant execute on function public.plan_status(text), public.join_plan(text), public.chemist_login(text, text), public.chemist_home(uuid),
  public.chemist_set_status(uuid, text, text), public.chemist_decline(uuid, text), public.chemist_request_stock(uuid, text),
  public.admin_set_chemist(uuid, text, text, text), public.admin_chemist_requests(uuid), public.admin_set_request(uuid, bigint, text) to anon, authenticated;
