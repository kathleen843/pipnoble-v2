# Backend API

The React app calls this Node API for MetaApi/CopyFactory and market data. Forex news is
built into a static JSON file by GitHub Actions. Never move provider keys, `METAAPI_TOKEN`,
broker passwords, NOWPayments credentials, or `SUPABASE_SERVICE_ROLE_KEY` into frontend code
or `VITE_*` variables.

## Configure

Set these variables in the API server environment:

```text
METAAPI_TOKEN=
SUPABASE_URL= # or use the existing VITE_SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY= # or SUPABASE_SECRET_KEY; backend only
EODHD_API_TOKEN=
FINNHUB_API_KEY=
NOWPAYMENTS_API_KEY=
NOWPAYMENTS_IPN_SECRET=
NOWPAYMENTS_IPN_CALLBACK_URL=https://your-api-domain.example/api/payments/nowpayments/webhook
PUBLIC_APP_URL=https://your-frontend-domain.example
API_PORT=3001
CORS_ORIGIN=http://localhost:8443 # needed for a separate frontend origin
```

The EODHD and Finnhub keys are optional; the quotes endpoint reports when a provider is
not configured. `METAAPI_TOKEN`, a Supabase URL, and a Supabase service-role/secret key are
required to start the API. Keep the Supabase secret and all provider credentials in the
backend environment only. The browser uses `VITE_SUPABASE_URL` and
`VITE_SUPABASE_ANON_KEY` (or its public publishable key), never the service-role/secret key.

For production, same-origin frontend/API requests are allowed automatically. If the
frontend calls this API from a different origin, set `CORS_ORIGIN` to the exact frontend
origin; comma-separated origins are supported. Set `VITE_API_URL` in the frontend only
when the API is deployed on a different origin.

Apply `supabase/migrations/20261227120000_copy_trading.sql` after the existing migrations.
Create the initial admin profile using the existing Supabase admin setup; only admins can
connect provider accounts and create strategies. Members can connect subscriber accounts
and manage their own subscriptions.

Copy Trading access is a one-time $199 USD purchase. Configure the NOWPayments API key,
IPN secret, publicly reachable HTTPS callback URL, and frontend URL before enabling checkout.
The backend records invoices in `membership_payments`, verifies the `x-nowpayments-sig`
HMAC-SHA512 notification, and unlocks access only for a matching USD 199 payment with
`finished` status. `confirmed` and `partially_paid` do not unlock access. Admins can track
provider references, crypto amounts, invoice links, and statuses in Membership Payments.
Apply `supabase/migrations/20261227133000_nowpayments_copy_trading.sql` after the existing
migrations. Never mark payments as successful from the browser.

NOWPayments documents invoice creation and IPN signature verification in its
[official API documentation](https://documenter.getpostman.com/view/7907941/2s93JusNJt).

## Run locally

Start the backend with `npm run api` and Vite with `npm run dev` in separate terminals.
Vite forwards `/api` requests to `http://127.0.0.1:3001` by default. The API refuses to
start if required server secrets are missing.

## Deploy to Vercel

The root `api/[...path].js` function forwards `/api/*` requests to the Express app.
Vercel builds the Vite frontend and this Node.js function from the same project. Add
`METAAPI_TOKEN`, `SUPABASE_URL` (or `VITE_SUPABASE_URL`), and
`SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) to the Vercel server environment.
For NOWPayments checkout, also configure `NOWPAYMENTS_API_KEY`, `NOWPAYMENTS_IPN_SECRET`,
`NOWPAYMENTS_IPN_CALLBACK_URL`, and `PUBLIC_APP_URL`. Add whichever market-data provider
keys are enabled. Add frontend
`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` separately; never prefix backend secrets
with `VITE_`. Set the variables for each Vercel environment used and redeploy after
changing them.

## Trade flow and account safety

- The administrator connects the master MetaTrader account and publishes a strategy.
- The administrator places trades in that provider account using the broker's MT4/MT5
  terminal. CopyFactory distributes supported trades; this website does not place trades.
- Members connect their own follower accounts and subscribe to a published strategy.
- The account password is sent to the backend only for MetaApi provisioning and is not
  written to the database or returned to the browser.
- Accounts must be MT4 or MT5 hedging accounts. MT5 netting accounts are unsupported.
- Pausing removes the selected strategy from the subscriber's CopyFactory subscriptions.
  Existing follower positions may remain or close according to CopyFactory configuration;
  users must verify open positions with their broker.
- The SDK supports account types `cloud-g1` and `cloud-g2`, not `cloud`. This implementation
  uses `cloud-g2` with `manualTrades: true` for the administrator's provider account so
  trades placed manually in the broker terminal can be copied.

MetaApi/CopyFactory service usage may incur charges under MetaApi's terms and account plan.

## Market data

- `GET /api/market/quotes` combines Finnhub and EODHD quotes for the instruments currently
  shown in Markets. Finnhub is preferred when both providers return a quote; EODHD fills
  missing symbols. Each provider's availability is returned separately.
- Finnhub quote calls have a 10-second timeout and are cached for 1 minute. EODHD quotes
  are cached for 2 hours because its free tier is limited to 20 API calls per day.
- The current quote map is limited to EUR/USD, GBP/USD, XAU/USD, BTC/USD, ETH/USD, and
  S&P 500. Provider symbol coverage and data delays vary by instrument and plan. A quote
  unavailable from both providers is shown as unavailable, not replaced with sample data.
- TradingView remains a separate chart embed. Its chart quotes may differ from the
  EODHD/Finnhub table quotes by exchange, instrument mapping, and delay. Follow each
  provider's attribution, redistribution, and display terms for the deployment.

## Static forex news

- `node scripts/update-forex-news.mjs` directly fetches the Federal Reserve, ECB, and BLS
  RSS feeds plus the GDELT DOC 2.0 API using a descriptive `User-Agent`. It stores only
  filtered headline metadata, source, timestamp, tags, and original URL in
  `public/forex-news.json`; visitors never call external news services.
- GitHub Actions runs the script daily at 07:00, 13:30, and 20:30 UTC and supports manual
  `workflow_dispatch`. It commits the refreshed JSON with its repository token. Ensure
  Actions are enabled and the workflow's `GITHUB_TOKEN` has contents-write permission.
- Feed failures are reported by source. If at least one source responds, available items
  are written; if every source fails, the previous JSON is preserved. BLS may reject some
  network locations with HTTP 403, so check the workflow log for source availability.
- GDELT's official terms allow commercial use and redistribution with citation. FXStreet
  is intentionally not fetched: its terms prohibit copying or redistributing site
  information without prior authorization. Add it only after obtaining written permission.
  The widget links out to publishers and does not republish article descriptions or bodies.
