-- =====================================================================
-- Digital Heroes Print — database schema (Supabase / Postgres 15)
-- Run once in the Supabase SQL editor of a NEW project, then run seed.sql.
-- Money is stored in minor units (pence) as integers. Sizes in millimetres.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- Enums -----------------------------------------------------
create type user_role     as enum ('customer', 'admin');
create type order_stage   as enum ('quote', 'order', 'artwork', 'proof', 'production', 'completed', 'cancelled');
create type proof_status  as enum ('pending', 'approved', 'changes_requested', 'superseded');
create type artwork_kind  as enum ('designer', 'upload');

-- ---------- Accounts --------------------------------------------------
-- organisation_id is nullable today; it is the hook for corporate / multi-account ordering (§14).
create table organisations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  created_at  timestamptz not null default now()
);

create table profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  email            text not null,
  full_name        text,
  company          text,
  phone            text,
  role             user_role not null default 'customer',
  organisation_id  uuid references organisations(id),
  created_at       timestamptz not null default now()
);

-- Create a profile automatically when someone signs up.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function handle_new_user();

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

-- Customers may edit their own profile but never promote themselves.
create or replace function protect_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role <> old.role and not is_admin() and auth.uid() is not null then
    raise exception 'Only administrators can change roles';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on profiles
  for each row execute function protect_role();

-- ---------- Catalogue -------------------------------------------------
-- A division is a product family. Adding a seventh division is one INSERT (§14).
create table divisions (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  name        text not null,
  blurb       text,
  sort_order  int not null default 0
);

-- One parameter-driven product replaces a grid of SKUs (§04).
-- size_mode 'range'   -> any width/height inside min/max
-- size_mode 'presets' -> choose from size_presets (e.g. trophy plates)
-- materials: [{ "id": "vinyl-gloss", "name": "Gloss vinyl", "rate_per_cm2": 0.9 }]   (pence per cm²)
-- discount_tiers: [{ "min_qty": 100, "pct": 10 }, ...]
create table products (
  id                uuid primary key default gen_random_uuid(),
  division_id       uuid not null references divisions(id),
  slug              text unique not null,
  name              text not null,
  description       text,
  active            boolean not null default true,
  size_mode         text not null default 'range' check (size_mode in ('range', 'presets')),
  min_w_mm          numeric, max_w_mm numeric, min_h_mm numeric, max_h_mm numeric,
  default_w_mm      numeric not null,
  default_h_mm      numeric not null,
  size_presets      jsonb not null default '[]',
  materials         jsonb not null default '[]',
  base_unit_pence   int not null default 0,     -- handling cost added to every unit
  min_unit_pence    int not null default 0,     -- floor for tiny items
  setup_pence       int not null default 0,     -- once per order line
  discount_tiers    jsonb not null default '[]',
  min_qty           int not null default 1,
  max_qty           int not null default 10000,
  bleed_mm          numeric not null default 2,
  safe_mm           numeric not null default 2, -- print area inset from trim
  dpi               int not null default 300,
  supports_csv      boolean not null default false,
  created_at        timestamptz not null default now()
);

-- Templates store element geometry as fractions of the print area so they
-- survive dynamic sizing. Text elements carry per-placeholder fitting rules.
create table templates (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references products(id) on delete cascade,
  name        text not null,
  background  text not null default '#FFFFFF',
  elements    jsonb not null default '[]',
  sort_order  int not null default 0
);

-- Gallery of real work, organised by product family. Items are design JSON
-- rendered by the same renderer as proofs.
create table gallery_items (
  id           uuid primary key default gen_random_uuid(),
  division_id  uuid not null references divisions(id),
  title        text not null,
  caption      text,
  design       jsonb not null,
  sort_order   int not null default 0
);

-- ---------- Designs ---------------------------------------------------
create table designs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references profiles(id) on delete cascade,
  product_id   uuid not null references products(id),
  name         text not null default 'Untitled design',
  config       jsonb not null,  -- { w_mm, h_mm, material, orientation, quantity }
  design       jsonb not null,  -- the canvas document (see lib/types.ts)
  kind         artwork_kind not null default 'designer',
  upload_path  text,            -- storage path when kind = 'upload'
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------- Orders ----------------------------------------------------
create sequence order_number_seq start 1001;

create table orders (
  id                 uuid primary key default gen_random_uuid(),
  number             int unique not null default nextval('order_number_seq'),
  user_id            uuid not null references profiles(id),
  organisation_id    uuid references organisations(id),
  stage              order_stage not null default 'quote',
  paid               boolean not null default false,
  paid_at            timestamptz,
  currency           text not null default 'GBP',
  subtotal_pence     int not null,  -- ex VAT
  vat_pence          int not null,
  total_pence        int not null,  -- inc VAT
  vat_rate           numeric not null,
  payment_ref        text,
  reorder_of         uuid references orders(id),
  files_ready        boolean not null default false,
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table order_items (
  id                uuid primary key default gen_random_uuid(),
  order_id          uuid not null references orders(id) on delete cascade,
  product_id        uuid not null references products(id),
  design_id         uuid references designs(id) on delete set null,
  config            jsonb not null,
  quantity          int not null,
  unit_pence        int not null,  -- after discount, ex VAT
  discount_pct      numeric not null default 0,
  line_pence        int not null,  -- ex VAT, includes setup
  price_breakdown   jsonb not null,
  kind              artwork_kind not null default 'designer',
  artwork           jsonb not null, -- design frozen at order time; proof v1 is made from it
  preapproved       boolean not null default false, -- reorders reuse previously approved artwork
  upload_path       text,
  upload_meta       jsonb,          -- preflight info for PDF/AI uploads (pages, size)
  csv_path          text,           -- variable-data source
  csv_rows          int
);

-- Proof versions: v1, v2 ... per order item. design_snapshot is frozen at
-- creation; the approved snapshot is exactly what the print engine renders.
create table proofs (
  id               uuid primary key default gen_random_uuid(),
  order_item_id    uuid not null references order_items(id) on delete cascade,
  version          int not null,
  status           proof_status not null default 'pending',
  design_snapshot  jsonb not null,
  preview_path     text,
  created_by       uuid references profiles(id),
  created_at       timestamptz not null default now(),
  unique (order_item_id, version)
);

-- Approval log: who did what to which version, and when.
create table proof_events (
  id          uuid primary key default gen_random_uuid(),
  proof_id    uuid not null references proofs(id) on delete cascade,
  actor_id    uuid references profiles(id),
  action      text not null check (action in ('created', 'approved', 'changes_requested', 'auto_approved', 'superseded')),
  note        text,
  created_at  timestamptz not null default now()
);

-- Production files. Customers never get rows from this table (§10 note).
create table print_files (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references orders(id) on delete cascade,
  order_item_id  uuid references order_items(id) on delete cascade,
  proof_id       uuid references proofs(id),
  kind           text not null,  -- 'pdf' | 'png' | 'csv-pdf' | 'csv-zip' | 'upload'
  path           text not null,
  row_index      int,
  bytes          int,
  created_at     timestamptz not null default now()
);

create table stage_events (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  from_stage  order_stage,
  to_stage    order_stage not null,
  actor_id    uuid references profiles(id),
  note        text,
  created_at  timestamptz not null default now()
);

create index orders_user_idx    on orders(user_id);
create index orders_stage_idx   on orders(stage);
create index orders_created_idx on orders(created_at desc);
create index items_order_idx    on order_items(order_id);
create index proofs_item_idx    on proofs(order_item_id);
create index designs_user_idx   on designs(user_id);

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger orders_touch  before update on orders  for each row execute function touch_updated_at();
create trigger designs_touch before update on designs for each row execute function touch_updated_at();

-- ---------- Row-level security ---------------------------------------
alter table organisations  enable row level security;
alter table profiles       enable row level security;
alter table divisions      enable row level security;
alter table products       enable row level security;
alter table templates      enable row level security;
alter table gallery_items  enable row level security;
alter table designs        enable row level security;
alter table orders         enable row level security;
alter table order_items    enable row level security;
alter table proofs         enable row level security;
alter table proof_events   enable row level security;
alter table print_files    enable row level security;
alter table stage_events   enable row level security;

-- Public catalogue
create policy "catalogue read" on divisions     for select using (true);
create policy "catalogue read" on products      for select using (active or is_admin());
create policy "catalogue read" on templates     for select using (true);
create policy "gallery read"   on gallery_items for select using (true);
create policy "admin write"    on divisions     for all using (is_admin()) with check (is_admin());
create policy "admin write"    on products      for all using (is_admin()) with check (is_admin());
create policy "admin write"    on templates     for all using (is_admin()) with check (is_admin());
create policy "admin write"    on gallery_items for all using (is_admin()) with check (is_admin());

-- Profiles
create policy "own profile read"   on profiles for select using (id = auth.uid() or is_admin());
create policy "own profile update" on profiles for update using (id = auth.uid() or is_admin());
create policy "org read" on organisations for select using (is_admin() or id in (select organisation_id from profiles where id = auth.uid()));

-- Designs
create policy "own designs" on designs for all
  using (user_id = auth.uid() or is_admin()) with check (user_id = auth.uid() or is_admin());

-- Orders and children: customers read their own; all writes go through server
-- routes using the service role, so prices and stages cannot be forged.
create policy "own orders read" on orders for select using (user_id = auth.uid() or is_admin());
create policy "own items read" on order_items for select
  using (is_admin() or exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "own proofs read" on proofs for select
  using (is_admin() or exists (select 1 from order_items i join orders o on o.id = i.order_id
                               where i.id = order_item_id and o.user_id = auth.uid()));
create policy "own proof events read" on proof_events for select
  using (is_admin() or exists (select 1 from proofs p join order_items i on i.id = p.order_item_id
                               join orders o on o.id = i.order_id where p.id = proof_id and o.user_id = auth.uid()));
create policy "own stage events read" on stage_events for select
  using (is_admin() or exists (select 1 from orders o where o.id = order_id and o.user_id = auth.uid()));
create policy "admin only" on print_files for select using (is_admin());

-- ---------- Storage ---------------------------------------------------
-- All buckets are private. The server hands out short-lived signed URLs
-- after checking ownership. 'production' is only ever signed for admins.
insert into storage.buckets (id, name, public) values
  ('uploads', 'uploads', false),
  ('proofs', 'proofs', false),
  ('production', 'production', false)
on conflict (id) do nothing;

-- Customers upload straight to their own folder (uploads/<user id>/...), which
-- avoids serverless body-size limits. They can read back only their own files.
create policy "own uploads insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own uploads read" on storage.objects for select to authenticated
  using (bucket_id = 'uploads' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
