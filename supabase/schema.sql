-- =====================================================================
-- SnackFlow database schema
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste this
-- whole file -> Run. Safe to run more than once (idempotent).
-- =====================================================================

-- gen_random_uuid() lives in the pgcrypto extension.
create extension if not exists pgcrypto;

-- ---- snacks ----------------------------------------------------------
create table if not exists snacks (
  id         uuid primary key default gen_random_uuid(),
  name       text unique not null,
  emoji      text,
  quantity   int  not null default 0,
  threshold  int  not null default 0,
  unit       text,
  updated_at timestamptz not null default now()
);

-- ---- supply_requests -------------------------------------------------
create table if not exists supply_requests (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status     text not null default 'open',   -- 'open' | 'fulfilled'
  note       text
);

-- ---- supply_request_items (many per supply_request) ------------------
create table if not exists supply_request_items (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references supply_requests(id) on delete cascade,
  name       text not null,
  amount     int  not null
);

create index if not exists supply_request_items_request_id_idx
  on supply_request_items(request_id);

-- ---- Row Level Security ----------------------------------------------
-- RLS is ENABLED with NO public policies. The app only ever touches these
-- tables from server routes using the SERVICE ROLE key, which bypasses RLS.
-- The public anon key therefore can never read or write this data.
alter table snacks               enable row level security;
alter table supply_requests      enable row level security;
alter table supply_request_items enable row level security;

-- ---- Seed data (>= 1 snack starts below its threshold) ---------------
insert into snacks (name, emoji, quantity, threshold, unit) values
  ('Bamba',     '🥜', 12, 5, 'bags'),
  ('Coffee',    '☕',  3, 6, 'packs'),    -- LOW (3 <= 6)
  ('Bisli',     '🥨',  9, 4, 'bags'),
  ('Milk',      '🥛',  2, 3, 'cartons'),  -- LOW (2 <= 3)
  ('Chocolate', '🍫', 20, 8, 'bars')
on conflict (name) do nothing;
