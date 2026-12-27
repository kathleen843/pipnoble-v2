# Backend API

The React app calls this Node API for MetaApi/CopyFactory and market/news provider
requests. Never move provider keys, `METAAPI_TOKEN`, broker passwords, or
`SUPABASE_SERVICE_ROLE_KEY` into frontend code or `VITE_*` variables.

## Configure

Set these variables in the API server environment:

```text
METAAPI_TOKEN=
SUPABASE_URL= # or use the existing VITE_SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY= # or SUPABASE_SECRET_KEY; backend only
EODHD_API_TOKEN=
FINNHUB_API_KEY=
MARKETAUX_API_TOKEN=
GNEWS_API_KEY=
API_PORT=3001
CORS_ORIGIN=http://localhost:8443 # needed for a separate frontend origin
```

The four market/news keys are optional; endpoints explain when a provider is not
configured. `METAAPI_TOKEN`, a Supabase URL, and a Supabase service-role/secret key are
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

## Run locally

Start the backend with `npm run api` and Vite with `npm run dev` in separate terminals.
Vite forwards `/api` requests to `http://127.0.0.1:3001` by default. The API refuses to
start if required server secrets are missing.

## Deploy to Vercel

The root `api/[...path].js` function forwards `/api/*` requests to the Express app.
Vercel builds the Vite frontend and this Node.js function from the same project. Add
`METAAPI_TOKEN`, `SUPABASE_URL` (or `VITE_SUPABASE_URL`), and
`SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEY`) to the Vercel server environment,
along with whichever market/news provider keys are enabled. Add frontend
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

## Market data and news

- `GET /api/market/quotes` combines Finnhub and EODHD quotes for the instruments currently
  shown in Markets. Finnhub is preferred when both providers return a quote; EODHD fills
  missing symbols. Each provider's availability is returned separately.
- `GET /api/market/news` aggregates Marketaux and GNews articles, removes duplicate URLs,
  and links readers to the original publisher. Provider status is included in the response.
- Provider calls have a 10-second timeout. Finnhub results are cached for 1 minute and
  EODHD, Marketaux, and GNews results for 2 hours; provider failures are briefly cooled
  down to avoid retry storms. EODHD's free tier is limited to 20 API calls per day, so the
  cache intentionally keeps its batch quote response for 2 hours.
- The current quote map is limited to EUR/USD, GBP/USD, XAU/USD, BTC/USD, ETH/USD, and
  S&P 500. Provider symbol coverage and data delays vary by instrument and plan. A quote
  unavailable from both providers is shown as unavailable, not replaced with sample data.
- The free Marketaux tier has a limited daily request allowance and returns up to three
  articles per request. Review its current plan limits before increasing polling or result
  count.
- GNews free access is limited and delayed (documented as 12 hours) and is for
  non-commercial use only. Do not use GNews free-tier content in a commercial deployment;
  obtain a suitable license or leave `GNEWS_API_KEY` unset.
- TradingView remains a separate chart embed. Its chart quotes may differ from the
  EODHD/Finnhub table quotes by exchange, instrument mapping, and delay. Follow each
  provider's attribution, redistribution, and display terms for the deployment.
