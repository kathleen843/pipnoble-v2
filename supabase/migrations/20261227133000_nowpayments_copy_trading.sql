alter table public.membership_payments
  add column if not exists invoice_id text,
  add column if not exists invoice_url text,
  add column if not exists provider_payment_id text,
  add column if not exists pay_currency text,
  add column if not exists pay_amount numeric(36,18),
  add column if not exists expires_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists paid_at timestamptz;

create index if not exists membership_payments_copy_access_idx
  on public.membership_payments (user_id, plan_name, status, created_at desc);

create unique index if not exists membership_payments_active_copy_invoice_idx
  on public.membership_payments (user_id)
  where plan_name = 'Copy Trading Access'
    and provider = 'NOWPayments'
    and status in ('creating', 'waiting', 'confirming', 'confirmed', 'sending');

create index if not exists membership_payments_provider_payment_id_idx
  on public.membership_payments (provider, provider_payment_id)
  where provider_payment_id is not null;
