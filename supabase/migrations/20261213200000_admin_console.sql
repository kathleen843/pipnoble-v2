create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

insert into public.profiles (id, email, full_name, created_at)
select
  id,
  coalesce(email, ''),
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  created_at
from auth.users
on conflict (id) do nothing;

create table if not exists public.content_links (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('course', 'bot')),
  title text not null,
  url text not null check (url ~* '^https?://'),
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.trading_pools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  manager text not null,
  markets text not null,
  minimum_contribution numeric(14,2) not null check (minimum_contribution > 0),
  maximum_contribution numeric(14,2) not null check (maximum_contribution >= minimum_contribution),
  capacity numeric(16,2) not null check (capacity >= maximum_contribution),
  lock_days integer not null default 0 check (lock_days >= 0),
  terms text not null default '',
  status text not null default 'draft' check (status in ('draft', 'open', 'paused', 'closed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.trading_signals (
  id uuid primary key default gen_random_uuid(),
  instrument text not null,
  side text not null check (side in ('buy', 'sell')),
  entry numeric(18,8) not null check (entry > 0),
  stop_loss numeric(18,8) not null check (stop_loss > 0),
  take_profit numeric(18,8) not null check (take_profit > 0),
  check (
    (side = 'buy' and stop_loss < entry and take_profit > entry)
    or (side = 'sell' and stop_loss > entry and take_profit < entry)
  ),
  commentary text not null default '',
  status text not null default 'pending' check (status in ('pending', 'published', 'rejected')),
  submitted_by uuid references auth.users(id) on delete set null,
  moderated_by uuid references auth.users(id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_name text not null,
  status text not null default 'pending',
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.membership_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  plan_name text not null,
  provider text not null,
  provider_reference text not null,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (provider, provider_reference)
);

alter table public.profiles enable row level security;
alter table public.content_links enable row level security;
alter table public.trading_pools enable row level security;
alter table public.trading_signals enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_payments enable row level security;

create policy "Profiles are visible to their owner and admins"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "Published content links are public"
on public.content_links for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage content links"
on public.content_links for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Open pools are public"
on public.trading_pools for select to anon, authenticated
using (status = 'open' or (select public.is_admin()));
create policy "Admins manage pools"
on public.trading_pools for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Published signals are public"
on public.trading_signals for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins moderate signals"
on public.trading_signals for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Members can view their own memberships and admins can view all"
on public.memberships for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Members can view their own payments and admins can view all"
on public.membership_payments for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

grant select on public.profiles, public.content_links, public.trading_pools,
  public.trading_signals, public.memberships, public.membership_payments
to anon, authenticated;
grant insert, update, delete on public.content_links, public.trading_pools, public.trading_signals
to authenticated;
