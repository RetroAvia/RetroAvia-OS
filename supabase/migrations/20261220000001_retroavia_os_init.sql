-- RetroAvia OS — Schema iniziale isolato (prefisso ros_*)
-- Sicurezza: RLS attiva su tutte le tabelle, accesso riservato ai soli owner in ros_allowed_owners.
-- Reversibilità: deleted_at su tutte le entità principali + ros_activity_log per Undo / Ripristino.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Ownership Gate & Helper
-- ---------------------------------------------------------------------------
create table if not exists public.ros_allowed_owners (
  user_id uuid primary key,
  label text not null default '',
  created_at timestamptz not null default now()
);

alter table public.ros_allowed_owners enable row level security;
revoke all on table public.ros_allowed_owners from anon, public, authenticated;

insert into public.ros_allowed_owners (user_id, label)
values
  ('b346ec0a-4b3d-4eab-9f39-b5852710c90d', 'Gabriele primary'),
  ('5c42e58a-8549-498d-bfe5-6e9b603509aa', 'RetroAvia official')
on conflict (user_id) do nothing;

create or replace function public.ros_is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.ros_allowed_owners
      where user_id = auth.uid()
    );
$$;

revoke all on function public.ros_is_owner() from public, anon;
grant execute on function public.ros_is_owner() to authenticated;

create or replace function public.ros_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Settings & Activity Log (Undo / Storico)
-- ---------------------------------------------------------------------------
create table if not exists public.ros_settings (
  id int primary key default 1 check (id = 1),
  initial_cash_cents bigint not null default 0,
  monthly_revenue_goal_cents bigint not null default 100000,
  monthly_profit_goal_cents bigint not null default 50000,
  budget_stock_pct int not null default 40 check (budget_stock_pct >= 0 and budget_stock_pct <= 100),
  budget_growth_pct int not null default 35 check (budget_growth_pct >= 0 and budget_growth_pct <= 100),
  budget_personal_pct int not null default 25 check (budget_personal_pct >= 0 and budget_personal_pct <= 100),
  electricity_cost_per_kwh_cents int not null default 28 check (electricity_cost_per_kwh_cents >= 0),
  printer_wattage int not null default 120 check (printer_wattage >= 0),
  filament_cost_per_kg_cents int not null default 2000 check (filament_cost_per_kg_cents >= 0),
  default_channels jsonb not null default '[
    {"id":"ebay","label":"eBay","feePct":11.5,"fixedFeeCents":35,"publicApproved":true,"url":"https://www.ebay.it/usr/retroavia"},
    {"id":"wallapop","label":"Wallapop","feePct":0,"fixedFeeCents":0,"publicApproved":true,"url":"https://it.wallapop.com/user/retroa-445893284"},
    {"id":"kofi","label":"Ko-fi","feePct":5,"fixedFeeCents":0,"publicApproved":true,"url":"https://ko-fi.com/retroavia"},
    {"id":"ig_dm","label":"Instagram DM","feePct":0,"fixedFeeCents":0,"publicApproved":true,"url":"https://www.instagram.com/retroavia_/"},
    {"id":"subito","label":"Subito","feePct":0,"fixedFeeCents":0,"publicApproved":false,"url":""},
    {"id":"custom","label":"Altro / Privato","feePct":0,"fixedFeeCents":0,"publicApproved":false,"url":""}
  ]'::jsonb,
  onboarding_completed boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint ros_settings_budget_sum check (budget_stock_pct + budget_growth_pct + budget_personal_pct = 100)
);

insert into public.ros_settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.ros_activity_log (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'soft_delete', 'restore', 'status_change', 'stock_change', 'import')),
  summary text not null,
  before_data jsonb,
  after_data jsonb,
  reverted_at timestamptz,
  actor_id uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists idx_ros_activity_created on public.ros_activity_log (created_at desc);
create index if not exists idx_ros_activity_entity on public.ros_activity_log (entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 3. Fornitori, Materiali, Prodotti & Distinta Base (BOM)
-- ---------------------------------------------------------------------------
create table if not exists public.ros_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  website_url text not null default '',
  avg_lead_days int not null default 7 check (avg_lead_days >= 0),
  shipping_cost_cents bigint not null default 0 check (shipping_cost_cents >= 0),
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_materials (
  id uuid primary key default gen_random_uuid(),
  sku text not null default '',
  name text not null,
  category text not null default 'component' check (category in ('watch_base', 'shell', 'filament', 'packaging', 'component', 'electronic', 'other')),
  unit text not null default 'pz' check (unit in ('pz', 'g', 'ml', 'cm', 'set')),
  stock_qty numeric(12,3) not null default 0,
  min_stock_qty numeric(12,3) not null default 2,
  unit_cost_cents bigint not null default 0 check (unit_cost_cents >= 0),
  preferred_supplier_id uuid references public.ros_suppliers (id) on delete set null,
  last_purchase_url text not null default '',
  last_purchased_at date,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_products (
  id uuid primary key default gen_random_uuid(),
  sku text not null default '',
  name text not null,
  category text not null default 'casio_mod' check (category in ('casio_mod', 'console', 'case_3d', 'accessory', 'digital', 'other')),
  base_price_cents bigint not null default 0 check (base_price_cents >= 0),
  print_time_min int not null default 0 check (print_time_min >= 0),
  filament_grams numeric(10,2) not null default 0 check (filament_grams >= 0),
  labor_min int not null default 20 check (labor_min >= 0),
  active boolean not null default true,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_bom_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.ros_products (id) on delete cascade,
  material_id uuid not null references public.ros_materials (id) on delete restrict,
  qty_required numeric(12,3) not null check (qty_required > 0),
  created_at timestamptz not null default now(),
  unique (product_id, material_id)
);

-- ---------------------------------------------------------------------------
-- 4. Clienti, Ordini, Movimenti Stock & Spedizioni
-- ---------------------------------------------------------------------------
create table if not exists public.ros_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  handle text not null default '',
  channel text not null default 'ig_dm',
  contact_info text not null default '',
  preferences text not null default '',
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_id uuid references public.ros_customers (id) on delete set null,
  channel text not null default 'ig_dm',
  status text not null default 'new' check (status in ('new', 'in_progress', 'packed', 'shipped', 'delivered', 'cancelled')),
  due_date date,
  subtotal_cents bigint not null default 0,
  shipping_charged_cents bigint not null default 0,
  shipping_cost_cents bigint not null default 0,
  platform_fee_cents bigint not null default 0,
  materials_cost_cents bigint not null default 0,
  net_profit_cents bigint not null default 0,
  stock_deducted boolean not null default false,
  followup_done boolean not null default false,
  delivered_at timestamptz,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.ros_orders (id) on delete cascade,
  product_id uuid references public.ros_products (id) on delete set null,
  product_name_snapshot text not null,
  qty int not null default 1 check (qty > 0),
  unit_price_cents bigint not null default 0 check (unit_price_cents >= 0),
  custom_theme text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.ros_stock_movements (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references public.ros_materials (id) on delete cascade,
  delta_qty numeric(12,3) not null,
  reason text not null default 'manual' check (reason in ('order_deduct', 'order_restore', 'purchase', 'manual', 'onboarding')),
  order_id uuid references public.ros_orders (id) on delete set null,
  unit_cost_cents bigint not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.ros_shipments (
  id uuid primary key default gen_random_uuid(),
  direction text not null default 'outbound' check (direction in ('outbound', 'inbound')),
  order_id uuid references public.ros_orders (id) on delete set null,
  supplier_id uuid references public.ros_suppliers (id) on delete set null,
  label text not null,
  tracking_code text not null default '',
  carrier text not null default 'Altro',
  status text not null default 'label_created' check (status in ('label_created', 'in_transit', 'out_for_delivery', 'delivered', 'exception')),
  tracking_url text not null default '',
  shipped_at timestamptz,
  expected_at date,
  delivered_at timestamptz,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Finanze
-- ---------------------------------------------------------------------------
create table if not exists public.ros_transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income', 'expense')),
  category text not null default 'other' check (category in ('sale', 'materials', 'shipping', 'packaging', 'equipment', 'fees', 'kofi', 'marketing', 'other')),
  amount_cents bigint not null check (amount_cents >= 0),
  channel text not null default 'other',
  order_id uuid references public.ros_orders (id) on delete set null,
  supplier_id uuid references public.ros_suppliers (id) on delete set null,
  occurred_on date not null default current_date,
  description text not null,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Viral Video Lab, Hook Library & Performance
-- ---------------------------------------------------------------------------
create table if not exists public.ros_hooks (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  category text not null default 'visual' check (category in ('visual', 'audio_orus', 'asmr', 'before_after', 'controversy', 'question')),
  avg_retention_3s numeric(5,2),
  uses_count int not null default 0,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_content_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  theme text not null default '',
  format text not null default 'reel_hero' check (format in ('reel_hero', 'reel_flash', 'carousel', 'short', 'pin')),
  platforms text[] not null default array['instagram']::text[],
  status text not null default 'idea' check (status in ('idea', 'scripted', 'filming', 'editing', 'scheduled', 'published')),
  scheduled_for date,
  published_at timestamptz,
  hook_id uuid references public.ros_hooks (id) on delete set null,
  script_json jsonb not null default '{"hook_0_3s":"","body":"","shots":"","cta":""}'::jsonb,
  checklist_json jsonb not null default '{"no_qr_tiktok":false,"cover_safe_3_4":false,"bright_macro":false,"brand_guard":false,"pinned_comment":false}'::jsonb,
  caption text not null default '',
  hashtags text not null default '',
  post_url text not null default '',
  linked_product_id uuid references public.ros_products (id) on delete set null,
  notes text not null default '',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_content_metrics (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.ros_content_items (id) on delete cascade,
  platform text not null default 'instagram' check (platform in ('instagram', 'tiktok', 'youtube', 'pinterest')),
  snapshot_label text not null default '48h',
  views int not null default 0 check (views >= 0),
  avg_watch_sec numeric(6,2) not null default 0 check (avg_watch_sec >= 0),
  duration_sec numeric(6,2) not null default 30 check (duration_sec > 0),
  hook_3s_pct numeric(5,2) not null default 0 check (hook_3s_pct >= 0 and hook_3s_pct <= 100),
  likes int not null default 0 check (likes >= 0),
  comments int not null default 0 check (comments >= 0),
  saves int not null default 0 check (saves >= 0),
  shares int not null default 0 check (shares >= 0),
  dm_received int not null default 0 check (dm_received >= 0),
  orders_generated int not null default 0 check (orders_generated >= 0),
  viral_score int not null default 0 check (viral_score >= 0 and viral_score <= 100),
  what_worked text not null default '',
  what_to_improve text not null default '',
  recorded_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 7. Hub Multi-Piattaforma Templates & AI Cache
-- ---------------------------------------------------------------------------
create table if not exists public.ros_templates (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'dm' check (kind in ('listing', 'dm')),
  channel text not null default 'ig_dm',
  title text not null,
  body text not null,
  variables text[] not null default array[]::text[],
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ros_ai_cache (
  cache_key text primary key,
  action text not null,
  payload jsonb not null,
  model text not null default '',
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. Indici Performance
-- ---------------------------------------------------------------------------
create index if not exists idx_ros_suppliers_deleted on public.ros_suppliers (deleted_at);
create index if not exists idx_ros_materials_deleted on public.ros_materials (deleted_at);
create index if not exists idx_ros_materials_supplier on public.ros_materials (preferred_supplier_id);
create index if not exists idx_ros_products_deleted on public.ros_products (deleted_at);
create index if not exists idx_ros_bom_product on public.ros_bom_items (product_id);
create index if not exists idx_ros_bom_material on public.ros_bom_items (material_id);
create index if not exists idx_ros_customers_deleted on public.ros_customers (deleted_at);
create index if not exists idx_ros_orders_status on public.ros_orders (status) where deleted_at is null;
create index if not exists idx_ros_orders_customer on public.ros_orders (customer_id);
create index if not exists idx_ros_order_items_order on public.ros_order_items (order_id);
create index if not exists idx_ros_stock_movements_mat on public.ros_stock_movements (material_id, created_at desc);
create index if not exists idx_ros_shipments_dir_status on public.ros_shipments (direction, status) where deleted_at is null;
create index if not exists idx_ros_transactions_date on public.ros_transactions (occurred_on desc) where deleted_at is null;
create index if not exists idx_ros_content_status_sched on public.ros_content_items (status, scheduled_for) where deleted_at is null;
create index if not exists idx_ros_content_metrics_content on public.ros_content_metrics (content_id, recorded_at desc);
create index if not exists idx_ros_hooks_deleted on public.ros_hooks (deleted_at);
create index if not exists idx_ros_templates_kind on public.ros_templates (kind) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 9. Trigger updated_at
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'ros_settings','ros_suppliers','ros_materials','ros_products',
    'ros_customers','ros_orders','ros_shipments','ros_transactions',
    'ros_hooks','ros_content_items','ros_templates'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.ros_set_updated_at()',
      tbl, tbl
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 10. Row Level Security (Strict Single-Owner Gate)
-- ---------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'ros_settings','ros_activity_log','ros_suppliers','ros_materials',
    'ros_products','ros_bom_items','ros_stock_movements','ros_customers',
    'ros_orders','ros_order_items','ros_shipments','ros_transactions',
    'ros_hooks','ros_content_items','ros_content_metrics','ros_templates',
    'ros_ai_cache'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on table public.%I from anon, public', tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', tbl);
    execute format('drop policy if exists ros_owner_all on public.%I', tbl);
    execute format(
      'create policy ros_owner_all on public.%I for all to authenticated using (public.ros_is_owner()) with check (public.ros_is_owner())',
      tbl
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 11. RPC Atomiche: Stock BOM, Site Pulse, Workbench Sync
-- ---------------------------------------------------------------------------
create or replace function public.ros_apply_order_stock(p_order_id uuid, p_mode text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_order public.ros_orders%rowtype;
  v_row record;
  v_total_cost bigint := 0;
  v_affected int := 0;
begin
  if not public.ros_is_owner() then
    raise exception 'Accesso negato';
  end if;

  if p_mode not in ('deduct', 'restore') then
    raise exception 'Modalita non valida: %', p_mode;
  end if;

  select * into v_order
  from public.ros_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Ordine non trovato';
  end if;

  if p_mode = 'deduct' and v_order.stock_deducted then
    return jsonb_build_object('changed', false, 'materials_cost_cents', v_order.materials_cost_cents, 'reason', 'already_deducted');
  end if;

  if p_mode = 'restore' and not v_order.stock_deducted then
    return jsonb_build_object('changed', false, 'materials_cost_cents', v_order.materials_cost_cents, 'reason', 'not_deducted');
  end if;

  for v_row in
    select
      b.material_id,
      sum(b.qty_required * oi.qty) as total_qty,
      m.unit_cost_cents
    from public.ros_order_items oi
    join public.ros_bom_items b on b.product_id = oi.product_id
    join public.ros_materials m on m.id = b.material_id
    where oi.order_id = p_order_id
      and oi.product_id is not null
    group by b.material_id, m.unit_cost_cents
  loop
    if p_mode = 'deduct' then
      update public.ros_materials
      set stock_qty = stock_qty - v_row.total_qty
      where id = v_row.material_id;

      insert into public.ros_stock_movements (material_id, delta_qty, reason, order_id, unit_cost_cents, notes)
      values (v_row.material_id, -v_row.total_qty, 'order_deduct', p_order_id, v_row.unit_cost_cents, 'Scarico automatico BOM ordine ' || v_order.order_code);

      v_total_cost := v_total_cost + round(v_row.total_qty * v_row.unit_cost_cents)::bigint;
    else
      update public.ros_materials
      set stock_qty = stock_qty + v_row.total_qty
      where id = v_row.material_id;

      insert into public.ros_stock_movements (material_id, delta_qty, reason, order_id, unit_cost_cents, notes)
      values (v_row.material_id, v_row.total_qty, 'order_restore', p_order_id, v_row.unit_cost_cents, 'Ripristino automatico BOM ordine ' || v_order.order_code);
    end if;
    v_affected := v_affected + 1;
  end loop;

  if p_mode = 'deduct' then
    update public.ros_orders
    set
      stock_deducted = true,
      materials_cost_cents = case when v_affected > 0 then v_total_cost else materials_cost_cents end,
      net_profit_cents = subtotal_cents + shipping_charged_cents - shipping_cost_cents - platform_fee_cents - (case when v_affected > 0 then v_total_cost else materials_cost_cents end)
    where id = p_order_id;
  else
    update public.ros_orders
    set stock_deducted = false
    where id = p_order_id;
  end if;

  return jsonb_build_object(
    'changed', true,
    'mode', p_mode,
    'affected_materials', v_affected,
    'materials_cost_cents', case when p_mode = 'deduct' and v_affected > 0 then v_total_cost else v_order.materials_cost_cents end
  );
end;
$$;

revoke all on function public.ros_apply_order_stock(uuid, text) from public, anon;
grant execute on function public.ros_apply_order_stock(uuid, text) to authenticated;

create or replace function public.ros_get_site_pulse(p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days int := greatest(1, least(365, coalesce(p_days, 30)));
  v_since timestamptz := now() - make_interval(days => v_days);
  v_analytics jsonb;
  v_daily jsonb;
  v_pages jsonb;
  v_referrers jsonb;
  v_poll jsonb;
  v_contest jsonb;
  v_workbench jsonb;
  v_reels jsonb;
begin
  if not public.ros_is_owner() then
    raise exception 'Accesso negato';
  end if;

  select jsonb_build_object(
    'total_events', count(*),
    'pageviews', count(*) filter (where event_type = 'pageview'),
    'unique_sessions', count(distinct session_id),
    'unique_visitors', count(distinct visitor_hash),
    'outbound_clicks', count(*) filter (where event_type = 'outbound' or event_name like 'click_%')
  )
  into v_analytics
  from public.retroavia_analytics_events
  where created_at >= v_since;

  select coalesce(jsonb_agg(row_to_json(d) order by d.day), '[]'::jsonb)
  into v_daily
  from (
    select
      to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
      count(*) filter (where event_type = 'pageview') as pageviews,
      count(distinct session_id) as sessions,
      count(*) filter (where event_type = 'outbound' or event_name like 'click_%') as outbound
    from public.retroavia_analytics_events
    where created_at >= v_since
    group by 1
  ) d;

  select coalesce(jsonb_agg(row_to_json(p)), '[]'::jsonb)
  into v_pages
  from (
    select coalesce(nullif(path, ''), '/') as path, count(*) as views
    from public.retroavia_analytics_events
    where created_at >= v_since and event_type = 'pageview'
    group by 1
    order by views desc
    limit 8
  ) p;

  select coalesce(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  into v_referrers
  from (
    select coalesce(nullif(referrer_host, ''), 'Diretto') as source, count(distinct session_id) as sessions
    from public.retroavia_analytics_events
    where created_at >= v_since
    group by 1
    order by sessions desc
    limit 8
  ) r;

  select jsonb_build_object(
    'id', p.id,
    'title_it', p.title_it,
    'is_active', p.is_active,
    'options', p.options,
    'total_votes', (select count(*) from public.retroavia_poll_votes pv where pv.poll_id = p.id),
    'votes_by_option', coalesce((
      select jsonb_object_agg(option_id, cnt)
      from (
        select option_id, count(*) as cnt
        from public.retroavia_poll_votes pv
        where pv.poll_id = p.id
        group by option_id
      ) s
    ), '{}'::jsonb)
  )
  into v_poll
  from public.retroavia_polls p
  order by p.is_active desc, p.created_at desc
  limit 1;

  select jsonb_build_object(
    'title_it', c.title_it,
    'status', c.status,
    'category', c.category,
    'is_active', c.is_active,
    'deadline_text', c.deadline_text,
    'total_entries', (select count(*) from public.retroavia_contest_entries),
    'pending_entries', (select count(*) from public.retroavia_contest_entries where not coalesce(is_approved, false))
  )
  into v_contest
  from public.retroavia_contests c
  order by c.is_active desc, c.id desc
  limit 1;

  select to_jsonb(w) into v_workbench
  from public.retroavia_workbench w
  where w.id = 1;

  select coalesce(jsonb_agg(row_to_json(rr) order by rr.sort_order asc, rr.created_at desc), '[]'::jsonb)
  into v_reels
  from (
    select id, title_it, tag_label, reel_url, cover_url, sort_order, created_at
    from public.retroavia_reels
    limit 6
  ) rr;

  return jsonb_build_object(
    'days', v_days,
    'analytics', coalesce(v_analytics, '{}'::jsonb),
    'daily', v_daily,
    'top_pages', v_pages,
    'top_referrers', v_referrers,
    'poll', v_poll,
    'contest', v_contest,
    'workbench', v_workbench,
    'reels', v_reels,
    'generated_at', now()
  );
end;
$$;

revoke all on function public.ros_get_site_pulse(int) from public, anon;
grant execute on function public.ros_get_site_pulse(int) to authenticated;

create or replace function public.ros_update_workbench(
  p_title_it text,
  p_status_note_it text,
  p_progress_pct int,
  p_category text default 'casio',
  p_eta_text_it text default '',
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.retroavia_workbench%rowtype;
begin
  if not public.ros_is_owner() then
    raise exception 'Accesso negato';
  end if;

  update public.retroavia_workbench
  set
    title_it = left(coalesce(nullif(trim(p_title_it), ''), title_it), 140),
    status_note_it = left(coalesce(p_status_note_it, ''), 220),
    progress_pct = greatest(0, least(100, coalesce(p_progress_pct, progress_pct))),
    category = left(coalesce(nullif(trim(p_category), ''), category), 40),
    eta_text_it = left(coalesce(p_eta_text_it, ''), 80),
    is_active = coalesce(p_is_active, true),
    updated_at = now()
  where id = 1
  returning * into v_row;

  if not found then
    raise exception 'Record workbench id=1 non trovato';
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.ros_update_workbench(text, text, int, text, text, boolean) from public, anon;
grant execute on function public.ros_update_workbench(text, text, int, text, text, boolean) to authenticated;
