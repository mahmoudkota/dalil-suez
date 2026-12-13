-- Suez city directory: schema, policies and seed for Supabase.
-- Run in the Supabase SQL editor (Project -> SQL -> New query), once, on an empty project.

create extension if not exists pgcrypto;

-- ---------- businesses ----------
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text unique not null,
  name text not null,
  cat text,
  sub text,
  address text,
  area text,
  phone text,
  hours text,
  website text,
  facebook text,
  instagram text,
  tiktok text,
  description text,
  source_url text,
  verified_at date,
  featured boolean not null default false,
  offer text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists businesses_cat_idx on public.businesses (cat);
create index if not exists businesses_area_idx on public.businesses (area);
create index if not exists businesses_search_idx on public.businesses
  using gin (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(cat,'') || ' ' || coalesce(sub,'') || ' ' || coalesce(area,'') || ' ' || coalesce(description,'')));

-- ---------- owner submissions ----------
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cat text, sub text, address text, area text, phone text, hours text,
  website text, facebook text, instagram text, tiktok text,
  description text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- ---------- stats ----------
create table if not exists public.events (
  id bigserial primary key,
  kind text not null check (kind in ('view','contact','call')),
  business_id uuid references public.businesses(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists events_biz_idx on public.events (business_id, kind);

-- ---------- admins ----------
-- Membership table: only these auth users may write. Add a row after creating the admin user.
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  added_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;

-- ---------- RLS ----------
alter table public.businesses  enable row level security;
alter table public.submissions enable row level security;
alter table public.events      enable row level security;
alter table public.admins      enable row level security;

-- Public can read the directory. Writes need an admin.
drop policy if exists businesses_read on public.businesses;
create policy businesses_read on public.businesses for select using (true);

drop policy if exists businesses_admin_write on public.businesses;
create policy businesses_admin_write on public.businesses for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Anyone may submit a business; only admins may read or change submissions.
drop policy if exists submissions_insert on public.submissions;
create policy submissions_insert on public.submissions for insert to anon, authenticated with check (true);

drop policy if exists submissions_admin_read on public.submissions;
create policy submissions_admin_read on public.submissions for select to authenticated using (public.is_admin());

drop policy if exists submissions_admin_update on public.submissions;
create policy submissions_admin_update on public.submissions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Anyone may record a view or a contact click; only admins may read the numbers.
drop policy if exists events_insert on public.events;
create policy events_insert on public.events for insert to anon, authenticated with check (true);

drop policy if exists events_admin_read on public.events;
create policy events_admin_read on public.events for select to authenticated using (public.is_admin());

drop policy if exists admins_read_self on public.admins;
create policy admins_read_self on public.admins for select to authenticated using (public.is_admin());

-- ---------- after creating the admin user ----------
-- 1. Authentication -> Users -> Add user: the owner's email + a strong password.
-- 2. Then run, with that user's id:
--    insert into public.admins (user_id, email) values ('<user-uuid>', '<email>');
