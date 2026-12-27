# Production readiness and Supabase rollout

## What this review found

The current app is a product preview, not a live financial platform. Supabase is already used by the admin console and for a limited set of published content:

- The admin console signs in through Supabase Auth and reads member profiles, content links, pools, signals, memberships, and payment records.
- Admins can manage course/bot links and pool listings, and submit/moderate signals.
- The member app fetches published signals, published course/bot links, and open pools when navigating to selected pages. It does not subscribe to database changes in real time.
- Market quotes use the configured EODHD/Finnhub API and TradingView embeds; unavailable quotes are shown as unavailable. Forex headlines are served from the scheduled static feed. Other catalog content is shown only when published.
- Sign-up, sign-in, and password recovery use Supabase Auth. Member routes require a verified session.
- Watchlists, course progress, pool contributions, account settings, and activity are not backed by persistent member workflows. Copy-trading subscriptions are stored through the secured API and provider.
- Bot and pool admin workflows outside `AdminConsole` are also session-local. The admin console is the only Supabase-backed admin workflow.
- Copy Trading has a one-time $199 USD NOWPayments invoice flow. The backend verifies signed IPN callbacks and only unlocks access for a matching, fully finished payment. Provider configuration and a live end-to-end payment test are still required before launch.
- Account balances, returns, course prices, pool history, and trader statistics are not verified records.

The migrations define the tracking fields for the NOWPayments invoice flow, but provider credentials and end-to-end staging verification are still required before checkout can be treated as live.

## Apply the schema

Apply migrations in timestamp order in Supabase:

1. `migrations/20261213200000_admin_console.sql`
2. `migrations/20261214150000_full_site_schema.sql`
3. `migrations/20261227120000_copy_trading.sql`
4. `migrations/20261227133000_nowpayments_copy_trading.sql`

Use the Supabase CLI (`supabase db push`) for a linked project, or run the migration files in order in the SQL Editor for a new project. Keep the migration files checked into source control and use separate Supabase projects for development, staging, and production.

The app's browser environment requires only:

```text
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

These are public client values. Never expose a service-role key, provider secret, payment webhook secret, or broker credential in a `VITE_` variable or client bundle.

## Schema coverage

The existing migration plus the new migration define:

- **Identity and moderation:** `profiles`, `content_links`, `trading_signals`
- **Pool listings:** `trading_pools` (listing and terms only; no contribution ledger)
- **Market feed and editorial:** `market_instruments`, `market_quotes`, `market_articles`, `economic_events`
- **Trader directory:** `trader_profiles`, verified-only `trader_performance_periods`
- **Bot catalog and fulfillment records:** `trading_bots`, `trading_bot_versions`, `bot_purchases`
- **Academy:** `courses`, `course_modules`, `course_lessons`, `course_enrollments`, `course_progress`
- **Membership:** `membership_plans`, `memberships`, `membership_payments`
- **Member workspace:** `saved_instruments`, `saved_traders`, `user_preferences`, `user_notifications`, `demo_orders`
- **Support:** `support_tickets`

Tables that contain member records use row-level security. Public catalog/feed reads are limited to published/active records. Purchase/enrollment/payment records are not writable from the browser; trusted server-side code must create or reconcile them. `demo_orders` is explicitly constrained to simulated orders.

## Required work before a public launch

### 1. Identity and access

- Configure production Auth redirect URLs, email templates, password/MFA policy, CAPTCHA/rate limits, and production SMTP in Supabase.
- Member UI routes require a session; keep authorization in RLS and the API as well. Copy Trading entitlement is checked server-side for every copy-trading API request.
- Add an account/profile editor that updates only allowed profile fields. Do not let browser metadata assign `role`.
- Test admin and member behavior using separate Auth accounts, including expired sessions and direct URL access.

### 2. Live public data

- Verify the EODHD/Finnhub keys and TradingView terms in each deployment before advertising live prices; missing quotes are shown as unavailable. The news widget uses the scheduled static feed.
- Continue ingesting quotes and calendar/news data through server-side services, not a browser holding vendor credentials. Record provider and source timestamps; expose stale-data state to the UI.
- Keep Copy Trading, Academy, and bot listings limited to published or provider-backed records, and clearly label unverified performance.
- Decide whether Supabase Realtime is needed. The current Supabase reads are request-on-navigation, not live subscriptions. If enabled, subscribe only to appropriate public tables and filter by published/active state.
- Do not seed invented returns, prices, events, customer records, or payment state as production data.

### 3. Member data and files

- Replace component state with authenticated queries/mutations for saved instruments/traders, preferences, course progress, notifications, and simulated orders.
- Decide whether `content_links` remains supplemental links or is retired in favor of structured course/bot records; avoid maintaining duplicate sources of truth.
- Create private Supabase Storage buckets and policies before uploading bot packages or paid lesson media. The schema stores object keys but does not make files public or configure download authorization.
- Add pagination, error/retry states, loading/empty states, and appropriate retention/export/delete flows for personal data.

### 4. Payments, investments, and execution

- The NOWPayments flow is limited to one-time $199 USD Copy Trading access. Configure `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`, `NOWPAYMENTS_IPN_CALLBACK_URL`, and `PUBLIC_APP_URL` on the backend, then apply `migrations/20261227133000_nowpayments_copy_trading.sql`.
- Test invoice creation, signed webhook verification, duplicate notifications, underpayment, expiration, refunds, and access revocation in a separate staging NOWPayments account before enabling production checkout. The browser never confirms a payment.
- Admins can track payment/provider IDs, invoice links, amounts, crypto received, and status in Membership Payments. Continue reviewing reconciliation and support procedures for refunds or payments requiring manual review.
- Pool contributions, redemptions, real balances, and broker orders remain unavailable. Obtain jurisdiction-specific legal/compliance review before accepting investment contributions or advertising trading services.
- Before expanding broker execution, define server-side credential storage, least-privilege scopes, execution limits, reconciliation, incident handling, and audit requirements.

### 5. Production operations and validation

- Review every RLS policy using anon, a normal member, and an admin. Confirm that members cannot read another user's profile, purchases, payment history, course progress, notifications, support messages, or demo orders.
- Add automated SQL/RLS tests and a staging end-to-end test for signup, recovery, member access, content publishing, and admin moderation.
- Configure backups/PITR, migration review, alerts, rate limits, privacy/data retention, incident response, and a rollback plan.
- Apply migrations to staging first; verify the deployed build has no placeholder financial claims, no demo-only access paths presented as live, and no secret in its JavaScript bundle.

## Launch gate

The code includes a payment-gated Copy Trading path, but it is not production-ready until Supabase migrations and NOWPayments secrets/callbacks are configured and a live-like staging payment has been reconciled end to end. Do not advertise payment acceptance or Copy Trading access as live before those checks, legal review, provider terms review, and production monitoring are complete. Pool contributions and direct website order entry remain disabled.
