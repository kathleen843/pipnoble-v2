# Production readiness and Supabase rollout

## What this review found

The current app is a product preview, not a live financial platform. Supabase is already used by the admin console and for a limited set of published content:

- The admin console signs in through Supabase Auth and reads member profiles, content links, pools, signals, memberships, and payment records.
- Admins can manage course/bot links and pool listings, and submit/moderate signals.
- The member app fetches published signals, published course/bot links, and open pools when navigating to selected pages. It does not subscribe to database changes in real time.
- Public market prices and charts, trader profiles/performance, news/calendar, the main course catalog, membership plans, and the bot catalog are hard-coded sample data.
- The member register/login/reset screens are demonstrations. Member routes are not protected by Supabase Auth.
- Watchlists, copy settings, course enrollment/progress, purchases, pool contributions, simulated orders, account settings, and activity are held in React state and disappear on reload.
- Bot and pool admin workflows outside `AdminConsole` are also session-local. The admin console is the only Supabase-backed admin workflow.
- Payment screens generate fake invoices and allow the user to simulate payment confirmation. No payment provider, broker, market-data feed, or investment operator is connected.
- Account balances, returns, course prices, pool history, and trader statistics are not verified records.

The new migration adds the relational foundation for the missing content and member domains. It does not migrate demo constants, turn on real-time subscriptions, connect a data provider, or make financial actions live.

## Apply the schema

Apply migrations in timestamp order in Supabase:

1. `migrations/20261213200000_admin_console.sql`
2. `migrations/20261214150000_full_site_schema.sql`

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

- Replace the demo forms in `src/App.tsx` with Supabase sign-up, sign-in, sign-out, email verification, and password recovery.
- Protect every `member/*` route and load member data only after the current session is verified. Hiding navigation is not an access-control boundary; keep authorization in RLS.
- Add an account/profile editor that updates only allowed profile fields. Do not let browser metadata assign `role`.
- Test admin and member behavior using separate Auth accounts, including expired sessions and direct URL access.
- Configure Auth redirect URLs, email templates, password/MFA policy, CAPTCHA/rate limits, and production SMTP in Supabase.

### 2. Live public data

- Select and license a market-data/news provider before publishing prices or editorial. No provider is selected in this project.
- Ingest quotes and calendar/news data from a server-side worker or Edge Function, not a browser holding vendor credentials. Record provider and source timestamps; expose stale-data state to the UI.
- Replace every static sample in Markets, Copy Trading, News, Academy, Membership, and Bots with database-backed content, and clearly label unverified performance.
- Decide whether Supabase Realtime is needed. The current Supabase reads are request-on-navigation, not live subscriptions. If enabled, subscribe only to appropriate public tables and filter by published/active state.
- Do not seed invented returns, prices, events, customer records, or payment state as production data.

### 3. Member data and files

- Replace component state with authenticated queries/mutations for saved instruments/traders, preferences, course progress, notifications, and simulated orders.
- Decide whether `content_links` remains supplemental links or is retired in favor of structured course/bot records; avoid maintaining duplicate sources of truth.
- Create private Supabase Storage buckets and policies before uploading bot packages or paid lesson media. The schema stores object keys but does not make files public or configure download authorization.
- Add pagination, error/retry states, loading/empty states, and appropriate retention/export/delete flows for personal data.

### 4. Payments, investments, and execution — explicitly out of scope for this schema-first release

- Do not treat the current invoice simulator, pool listing status, demo balances, or `bot_purchases`/`membership_payments` rows as payment proof.
- Before accepting money or investment contributions, obtain jurisdiction-specific legal/compliance review and choose the licensed operator, custody model, eligibility/KYC process, payment provider, refund/chargeback handling, and accounting source of truth.
- Before broker connectivity, choose the broker/platform and define server-side credential storage, least-privilege scopes, execution limits, reconciliation, incident handling, and audit requirements.
- Implement provider webhooks in trusted server-side code with signature verification, idempotency, replay handling, and reconciliation. The browser must never mark a payment or investment as confirmed.
- Do not create real balances, allocations, returns, subscriptions, or execution records until those controls and the required server-side services exist. The current schema intentionally has no live pool contribution, redemption/payout, or broker-order ledger.

### 5. Production operations and validation

- Review every RLS policy using anon, a normal member, and an admin. Confirm that members cannot read another user's profile, purchases, payment history, course progress, notifications, support messages, or demo orders.
- Add automated SQL/RLS tests and a staging end-to-end test for signup, recovery, member access, content publishing, and admin moderation.
- Configure backups/PITR, migration review, alerts, rate limits, privacy/data retention, incident response, and a rollback plan.
- Apply migrations to staging first; verify the deployed build has no placeholder financial claims, no demo-only access paths presented as live, and no secret in its JavaScript bundle.

## Launch gate

This project is not ready to advertise as live trading, live prices, copy trading, paid subscriptions, bot sales, or pooled investing. A content/education launch can proceed only after authentication, route protection, data-source licensing/attribution, privacy/legal review, and production testing are complete. All financial actions remain disabled pending a separately approved implementation.
