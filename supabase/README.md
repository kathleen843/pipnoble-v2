# Supabase setup

1. Create separate Supabase projects for development, staging, and production.
2. Apply the SQL migrations in timestamp order:
   - `migrations/20261213200000_admin_console.sql`
   - `migrations/20261214150000_full_site_schema.sql`
   - `migrations/20261227120000_copy_trading.sql`
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the local environment and deployment secrets.
4. Create an administrator through Supabase Auth, then promote that user's profile in the Supabase SQL editor:

   ```sql
   update public.profiles
   set role = 'admin'
   where email = 'admin@example.com';
   ```

5. Review [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) before treating any content or workflow as production-ready. The additional schema is a foundation only; it does not connect market data, payments, broker execution, or pooled-investment operations.

Never put a Supabase service-role key, payment secret, market-data credential, or broker credential in a `VITE_` variable or browser code. Public signup creates member profiles only; it cannot assign admin roles. Payment and fulfillment records must be written by trusted server-side integrations.

Copy trading also requires the server-side configuration described in [`server/README.md`](../server/README.md). The MetaApi master token and Supabase service-role key must only be configured on the API server.
