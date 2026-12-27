create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  metaapi_account_id text not null unique,
  account_name text not null,
  role text not null check (role in ('PROVIDER', 'SUBSCRIBER')),
  login text not null,
  server text not null,
  platform text not null check (platform in ('mt4', 'mt5')),
  status text not null default 'disconnected' check (status in ('connected', 'disconnected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (login, server, platform)
);

create index if not exists trading_accounts_user_role_idx
  on public.trading_accounts (user_id, role, created_at desc);

create table if not exists public.strategies (
  id uuid primary key default gen_random_uuid(),
  provider_account_id uuid not null references public.trading_accounts(id) on delete restrict,
  metaapi_strategy_id text not null unique,
  name text not null,
  description text not null default '',
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists strategies_status_created_idx
  on public.strategies (status, created_at desc);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscriber_account_id uuid not null references public.trading_accounts(id) on delete cascade,
  strategy_id uuid not null references public.strategies(id) on delete restrict,
  multiplier double precision not null default 1.0 check (multiplier >= 0.1 and multiplier <= 5),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subscriber_account_id, strategy_id)
);

create index if not exists subscriptions_user_active_idx
  on public.subscriptions (user_id, is_active, created_at desc);

create or replace function public.set_copy_trading_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trading_accounts_set_updated_at
before update on public.trading_accounts
for each row execute procedure public.set_copy_trading_updated_at();
create trigger strategies_set_updated_at
before update on public.strategies
for each row execute procedure public.set_copy_trading_updated_at();
create trigger subscriptions_set_updated_at
before update on public.subscriptions
for each row execute procedure public.set_copy_trading_updated_at();

alter table public.trading_accounts enable row level security;
alter table public.strategies enable row level security;
alter table public.subscriptions enable row level security;

revoke all on public.trading_accounts, public.strategies, public.subscriptions
  from anon, authenticated;
grant all on public.trading_accounts, public.strategies, public.subscriptions to service_role;
