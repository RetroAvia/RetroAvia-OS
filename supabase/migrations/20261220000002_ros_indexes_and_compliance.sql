-- RetroAvia OS — Migrazione #2: Indici FK Performance + Soglie Conformità Zero P.IVA / DAC7
-- Idempotente: può essere rieseguita senza errori.

-- 1. Gli 8 indici FK segnalati da Supabase Performance Advisor
create index if not exists idx_ros_content_items_hook on public.ros_content_items (hook_id);
create index if not exists idx_ros_content_items_product on public.ros_content_items (linked_product_id);
create index if not exists idx_ros_order_items_product on public.ros_order_items (product_id);
create index if not exists idx_ros_shipments_order on public.ros_shipments (order_id);
create index if not exists idx_ros_shipments_supplier on public.ros_shipments (supplier_id);
create index if not exists idx_ros_stock_movements_order on public.ros_stock_movements (order_id);
create index if not exists idx_ros_transactions_order on public.ros_transactions (order_id);
create index if not exists idx_ros_transactions_supplier on public.ros_transactions (supplier_id);

-- 2. Soglie configurabili Zero P.IVA & DAC7 in ros_settings
alter table public.ros_settings
  add column if not exists annual_occasional_limit_cents bigint not null default 500000,
  add column if not exists dac7_sales_limit int not null default 30,
  add column if not exists dac7_amount_limit_cents bigint not null default 200000;
