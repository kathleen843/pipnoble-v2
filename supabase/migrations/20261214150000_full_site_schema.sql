-- Additive schema for the full PIPNOBLE site.
-- Apply after 20261213200000_admin_console.sql.
-- This migration does not enable payments, pooled-investment onboarding,
-- broker connectivity, or live order execution.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.prevent_profile_privilege_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
    and (new.role is distinct from old.role or new.email is distinct from old.email) then
    raise exception 'Profile role and email are managed by trusted server processes';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_privilege_changes on public.profiles;
create trigger profiles_prevent_privilege_changes
before update on public.profiles
for each row execute procedure public.prevent_profile_privilege_changes();

alter table public.profiles
  add column if not exists country_code text
    check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  add column if not exists updated_at timestamptz not null default now();

drop policy if exists "Members update their own profile details" on public.profiles;
create policy "Members update their own profile details"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

grant update (full_name, country_code) on public.profiles to authenticated;

alter table public.content_links
  add column if not exists updated_at timestamptz not null default now();

alter table public.trading_pools
  add column if not exists description text not null default '',
  add column if not exists fee_summary text not null default '',
  add column if not exists redemption_terms text not null default '',
  add column if not exists updated_at timestamptz not null default now();

alter table public.trading_signals
  add column if not exists updated_at timestamptz not null default now();

alter table public.memberships
  add column if not exists updated_at timestamptz not null default now();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute procedure public.set_updated_at();

create trigger content_links_set_updated_at
before update on public.content_links
for each row execute procedure public.set_updated_at();

create trigger trading_pools_set_updated_at
before update on public.trading_pools
for each row execute procedure public.set_updated_at();

create trigger trading_signals_set_updated_at
before update on public.trading_signals
for each row execute procedure public.set_updated_at();

create trigger memberships_set_updated_at
before update on public.memberships
for each row execute procedure public.set_updated_at();

create table if not exists public.market_instruments (
  symbol text primary key check (symbol ~ '^[A-Z0-9._/-]{2,30}$'),
  name text not null,
  category text not null check (category in ('Forex', 'Gold', 'Crypto', 'Indices')),
  quote_currency text not null default 'USD' check (quote_currency ~ '^[A-Z]{3}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.market_quotes (
  id bigint generated always as identity primary key,
  instrument_symbol text not null references public.market_instruments(symbol) on update cascade on delete restrict,
  provider text not null,
  price numeric(24,10) not null check (price > 0),
  bid numeric(24,10) check (bid is null or bid > 0),
  ask numeric(24,10) check (ask is null or ask > 0),
  change_percent numeric(12,6),
  observed_at timestamptz not null,
  received_at timestamptz not null default now(),
  check (bid is null or ask is null or bid <= ask),
  unique (provider, instrument_symbol, observed_at)
);

create index if not exists market_quotes_symbol_observed_idx
  on public.market_quotes (instrument_symbol, observed_at desc);
create index if not exists market_quotes_received_idx
  on public.market_quotes (received_at desc);

create table if not exists public.market_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  summary text not null default '',
  body text not null default '',
  sentiment text not null default 'neutral' check (sentiment in ('bullish', 'neutral', 'bearish')),
  impact text not null default 'medium' check (impact in ('low', 'medium', 'high')),
  instrument_symbols text[] not null default '{}',
  source_name text not null default '',
  source_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (source_url is null or source_url ~* '^https?://')
);

create index if not exists market_articles_published_idx
  on public.market_articles (published_at desc)
  where status = 'published';

create table if not exists public.economic_events (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  title text not null,
  country_code text check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  impact text not null check (impact in ('low', 'medium', 'high')),
  event_at timestamptz not null,
  actual_value text,
  forecast_value text,
  previous_value text,
  source_name text not null default '',
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_name, external_id)
);

create index if not exists economic_events_event_at_idx
  on public.economic_events (event_at)
  where status = 'published';

create table if not exists public.trader_profiles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  display_name text not null,
  handle text not null unique,
  biography text not null default '',
  strategy_summary text not null default '',
  markets text[] not null default '{}',
  risk_level text not null check (risk_level in ('conservative', 'moderate', 'aggressive')),
  experience_years integer not null default 0 check (experience_years >= 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trader_performance_periods (
  id uuid primary key default gen_random_uuid(),
  trader_id uuid not null references public.trader_profiles(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  return_percent numeric(12,6) not null,
  max_drawdown_percent numeric(12,6),
  closed_trade_count integer not null default 0 check (closed_trade_count >= 0),
  verified boolean not null default false,
  verification_source text not null default '',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start),
  check (max_drawdown_percent is null or max_drawdown_percent <= 0),
  unique (trader_id, period_start, period_end)
);

create index if not exists trader_performance_period_idx
  on public.trader_performance_periods (trader_id, period_end desc);

create table if not exists public.trading_bots (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  summary text not null,
  description text not null default '',
  platforms text[] not null default '{}',
  markets text[] not null default '{}',
  strategy text not null,
  instruments text[] not null default '{}',
  timeframes text[] not null default '{}',
  recommended_balance numeric(16,2) not null default 0 check (recommended_balance >= 0),
  price_minor integer not null check (price_minor >= 0),
  discount_price_minor integer check (discount_price_minor is null or (discount_price_minor >= 0 and discount_price_minor <= price_minor)),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  version text not null default '1.0.0',
  installation_instructions text not null default '',
  logo_object_key text,
  screenshot_object_key text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trading_bots_published_idx
  on public.trading_bots (created_at desc)
  where status = 'published';

create table if not exists public.trading_bot_versions (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.trading_bots(id) on delete cascade,
  version text not null,
  changelog text not null default '',
  package_object_key text,
  documentation_object_key text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique (bot_id, version)
);

create table if not exists public.bot_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  bot_id uuid not null references public.trading_bots(id) on delete restrict,
  bot_version_id uuid references public.trading_bot_versions(id) on delete set null,
  amount_minor integer not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'refunded', 'revoked')),
  payment_provider text,
  provider_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (payment_provider, provider_reference)
);

create index if not exists bot_purchases_user_idx
  on public.bot_purchases (user_id, created_at desc);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  instructor text not null default '',
  price_minor integer not null default 0 check (price_minor >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text not null default '',
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (course_id, position)
);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null,
  description text not null default '',
  duration_minutes integer check (duration_minutes is null or duration_minutes >= 0),
  content text not null default '',
  media_object_key text,
  is_preview boolean not null default false,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, position)
);

create table if not exists public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  status text not null default 'active' check (status in ('pending', 'active', 'revoked')),
  source text not null default 'admin' check (source in ('admin', 'complimentary', 'purchase')),
  enrolled_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create index if not exists course_enrollments_user_idx
  on public.course_enrollments (user_id, enrolled_at desc);

create table if not exists public.course_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.course_lessons(id) on delete cascade,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  price_minor integer not null check (price_minor >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  billing_interval text not null check (billing_interval in ('month', 'year', 'one_time')),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.memberships
  add column if not exists plan_id uuid references public.membership_plans(id) on delete set null;

create table if not exists public.saved_instruments (
  user_id uuid not null references auth.users(id) on delete cascade,
  instrument_symbol text not null references public.market_instruments(symbol) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, instrument_symbol)
);

create table if not exists public.saved_traders (
  user_id uuid not null references auth.users(id) on delete cascade,
  trader_id uuid not null references public.trader_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, trader_id)
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_unread_idx
  on public.user_notifications (user_id, created_at desc)
  where read_at is null;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  subject text not null check (length(subject) between 3 and 160),
  message text not null check (length(message) between 10 and 10000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  admin_reply text,
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists support_tickets_user_idx
  on public.support_tickets (user_id, created_at desc);

create table if not exists public.demo_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  instrument_symbol text not null references public.market_instruments(symbol) on update cascade on delete restrict,
  side text not null check (side in ('buy', 'sell')),
  quantity numeric(24,10) not null check (quantity > 0),
  stop_loss numeric(24,10) check (stop_loss is null or stop_loss > 0),
  take_profit numeric(24,10) check (take_profit is null or take_profit > 0),
  status text not null default 'open' check (status in ('open', 'closed', 'cancelled')),
  is_demo boolean not null default true check (is_demo),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists demo_orders_user_idx
  on public.demo_orders (user_id, created_at desc);

create trigger market_instruments_set_updated_at
before update on public.market_instruments
for each row execute procedure public.set_updated_at();
create trigger market_articles_set_updated_at
before update on public.market_articles
for each row execute procedure public.set_updated_at();
create trigger economic_events_set_updated_at
before update on public.economic_events
for each row execute procedure public.set_updated_at();
create trigger trader_profiles_set_updated_at
before update on public.trader_profiles
for each row execute procedure public.set_updated_at();
create trigger trading_bots_set_updated_at
before update on public.trading_bots
for each row execute procedure public.set_updated_at();
create trigger courses_set_updated_at
before update on public.courses
for each row execute procedure public.set_updated_at();
create trigger course_modules_set_updated_at
before update on public.course_modules
for each row execute procedure public.set_updated_at();
create trigger course_lessons_set_updated_at
before update on public.course_lessons
for each row execute procedure public.set_updated_at();
create trigger membership_plans_set_updated_at
before update on public.membership_plans
for each row execute procedure public.set_updated_at();
create trigger course_progress_set_updated_at
before update on public.course_progress
for each row execute procedure public.set_updated_at();
create trigger user_preferences_set_updated_at
before update on public.user_preferences
for each row execute procedure public.set_updated_at();
create trigger support_tickets_set_updated_at
before update on public.support_tickets
for each row execute procedure public.set_updated_at();

alter table public.market_instruments enable row level security;
alter table public.market_quotes enable row level security;
alter table public.market_articles enable row level security;
alter table public.economic_events enable row level security;
alter table public.trader_profiles enable row level security;
alter table public.trader_performance_periods enable row level security;
alter table public.trading_bots enable row level security;
alter table public.trading_bot_versions enable row level security;
alter table public.bot_purchases enable row level security;
alter table public.courses enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_progress enable row level security;
alter table public.membership_plans enable row level security;
alter table public.saved_instruments enable row level security;
alter table public.saved_traders enable row level security;
alter table public.user_preferences enable row level security;
alter table public.user_notifications enable row level security;
alter table public.support_tickets enable row level security;
alter table public.demo_orders enable row level security;

create policy "Active instruments are public"
on public.market_instruments for select to anon, authenticated
using (is_active or (select public.is_admin()));
create policy "Admins manage instruments"
on public.market_instruments for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Quotes for active instruments are public"
on public.market_quotes for select to anon, authenticated
using (
  exists (
    select 1 from public.market_instruments i
    where i.symbol = instrument_symbol and i.is_active
  )
  or (select public.is_admin())
);

create policy "Published market articles are public"
on public.market_articles for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage market articles"
on public.market_articles for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Published economic events are public"
on public.economic_events for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage economic events"
on public.economic_events for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Published trader profiles are public"
on public.trader_profiles for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage trader profiles"
on public.trader_profiles for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Verified performance for published traders is public"
on public.trader_performance_periods for select to anon, authenticated
using (
  verified and exists (
    select 1 from public.trader_profiles t
    where t.id = trader_id and t.status = 'published'
  )
  or (select public.is_admin())
);
create policy "Admins manage trader performance"
on public.trader_performance_periods for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Published bots are public"
on public.trading_bots for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage bots"
on public.trading_bots for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Published versions for published bots are public"
on public.trading_bot_versions for select to anon, authenticated
using (
  status = 'published' and exists (
    select 1 from public.trading_bots b
    where b.id = bot_id and b.status = 'published'
  )
  or (select public.is_admin())
);
create policy "Admins manage bot versions"
on public.trading_bot_versions for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Users view their own bot purchases"
on public.bot_purchases for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Published courses are public"
on public.courses for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage courses"
on public.courses for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Modules of published courses are public"
on public.course_modules for select to anon, authenticated
using (
  exists (
    select 1 from public.courses c
    where c.id = course_id and c.status = 'published'
  )
  or (select public.is_admin())
);
create policy "Admins manage course modules"
on public.course_modules for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Preview or enrolled lessons are readable"
on public.course_lessons for select to anon, authenticated
using (
  is_preview and exists (
    select 1 from public.course_modules m
    join public.courses c on c.id = m.course_id
    where m.id = module_id and c.status = 'published'
  )
  or (
    (select auth.uid()) is not null
    and exists (
      select 1 from public.course_modules m
      join public.courses c on c.id = m.course_id
      join public.course_enrollments e on e.course_id = c.id
      where m.id = module_id
        and c.status = 'published'
        and e.user_id = (select auth.uid())
        and e.status = 'active'
    )
  )
  or (select public.is_admin())
);
create policy "Admins manage course lessons"
on public.course_lessons for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Users view their own course enrollments"
on public.course_enrollments for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "Users view their own course progress"
on public.course_progress for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Enrolled users record their own course progress"
on public.course_progress for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
    join public.course_enrollments e on e.course_id = m.course_id
    where l.id = lesson_id
      and e.user_id = (select auth.uid())
      and e.status = 'active'
  )
);
create policy "Enrolled users update their own course progress"
on public.course_progress for update to authenticated
using (user_id = (select auth.uid()))
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.course_lessons l
    join public.course_modules m on m.id = l.module_id
    join public.course_enrollments e on e.course_id = m.course_id
    where l.id = lesson_id
      and e.user_id = (select auth.uid())
      and e.status = 'active'
  )
);

create policy "Published membership plans are public"
on public.membership_plans for select to anon, authenticated
using (status = 'published' or (select public.is_admin()));
create policy "Admins manage membership plans"
on public.membership_plans for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Users manage their own saved instruments"
on public.saved_instruments for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own saved traders"
on public.saved_traders for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users manage their own preferences"
on public.user_preferences for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users view their own notifications"
on public.user_notifications for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Users mark their own notifications read"
on public.user_notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users create support tickets for themselves"
on public.support_tickets for insert to authenticated
with check (user_id = (select auth.uid()));
create policy "Users view their own support tickets"
on public.support_tickets for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "Admins manage support tickets"
on public.support_tickets for update to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy "Users manage their own demo orders"
on public.demo_orders for all to authenticated
using (user_id = (select auth.uid()) and is_demo)
with check (user_id = (select auth.uid()) and is_demo);

revoke all on public.market_instruments, public.market_quotes, public.market_articles,
  public.economic_events, public.trader_profiles, public.trader_performance_periods,
  public.trading_bots, public.trading_bot_versions, public.bot_purchases,
  public.courses, public.course_modules, public.course_lessons,
  public.course_enrollments, public.course_progress, public.membership_plans,
  public.saved_instruments, public.saved_traders, public.user_preferences,
  public.user_notifications, public.support_tickets, public.demo_orders
from anon, authenticated;

grant select on public.market_instruments, public.market_quotes, public.market_articles,
  public.economic_events, public.trader_profiles, public.trader_performance_periods,
  public.trading_bots, public.trading_bot_versions, public.courses,
  public.course_modules, public.course_lessons, public.membership_plans
to anon, authenticated;

grant select, insert, update, delete on public.saved_instruments,
  public.saved_traders, public.user_preferences, public.demo_orders
to authenticated;
grant select on public.user_notifications to authenticated;
grant update (read_at) on public.user_notifications to authenticated;
grant select on public.support_tickets to authenticated;
grant insert (user_id, subject, message) on public.support_tickets to authenticated;
grant update (status, admin_reply, assigned_to) on public.support_tickets to authenticated;
grant select on public.bot_purchases, public.course_enrollments, public.course_progress
to authenticated;
grant insert, update on public.course_progress to authenticated;

grant usage, select on sequence public.market_quotes_id_seq to service_role;
grant insert, update, delete on public.market_instruments, public.market_articles,
  public.economic_events, public.trader_profiles, public.trader_performance_periods,
  public.trading_bots, public.trading_bot_versions, public.courses,
  public.course_modules, public.course_lessons, public.membership_plans
to authenticated;
grant all on public.market_instruments, public.market_quotes, public.market_articles,
  public.economic_events, public.trader_profiles, public.trader_performance_periods,
  public.trading_bots, public.trading_bot_versions, public.bot_purchases,
  public.courses, public.course_modules, public.course_lessons,
  public.course_enrollments, public.course_progress, public.membership_plans,
  public.saved_instruments, public.saved_traders, public.user_preferences,
  public.user_notifications, public.support_tickets, public.demo_orders
to service_role;
