import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import MetaApi, { CopyFactory } from "metaapi.cloud-sdk/esm-node";
import {
  isCompletedCopyTradingPayment,
  verifyNowPaymentsSignature,
} from "./nowpayments.js";

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
const requiredEnv = ["METAAPI_TOKEN"];
if (!supabaseUrl) requiredEnv.push("SUPABASE_URL or VITE_SUPABASE_URL");
if (!supabaseServiceKey) requiredEnv.push("SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY");
const missingEnv = requiredEnv.filter((name) => !process.env[name]);
if (missingEnv.length) {
  throw new Error(`Missing required server environment variables: ${missingEnv.join(", ")}`);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const metaApi = new MetaApi(process.env.METAAPI_TOKEN);
const copyFactory = new CopyFactory(process.env.METAAPI_TOKEN);
const configurationApi = copyFactory.configurationApi;
const app = express();
const isProduction = process.env.NODE_ENV === "production";
const copyTradingPlan = "Copy Trading Access";
const copyTradingPrice = 199;
const quoteInstruments = [
  { symbol: "EUR/USD", eodhd: "EURUSD.FOREX", finnhub: "OANDA:EUR_USD" },
  { symbol: "XAU/USD", eodhd: "XAUUSD.FOREX", finnhub: "OANDA:XAU_USD" },
  { symbol: "BTC/USD", eodhd: "BTC-USD.CC", finnhub: "BINANCE:BTCUSDT" },
  { symbol: "ETH/USD", eodhd: "ETH-USD.CC", finnhub: "BINANCE:ETHUSDT" },
  { symbol: "US500", eodhd: "GSPC.INDX", finnhub: "OANDA:SPX500_USD" },
  { symbol: "GBP/USD", eodhd: "GBPUSD.FOREX", finnhub: "OANDA:GBP_USD" },
];
const providerCache = new Map();
const providerInflight = new Map();
const allowedOrigins = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use((req, res, next) => {
  const origin = req.get("origin") ?? "";
  let sameOrigin = false;
  try {
    sameOrigin = Boolean(origin) && new URL(origin).host === req.get("host");
  } catch {
    sameOrigin = false;
  }
  return cors({
    origin(requestOrigin, callback) {
      const localDevelopmentOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(
        requestOrigin ?? "",
      );
      if (
        !requestOrigin ||
        allowedOrigins.includes(requestOrigin) ||
        sameOrigin ||
        (!isProduction && localDevelopmentOrigin)
      ) {
        callback(null, true);
      } else {
        callback(new Error("This origin is not allowed to access the API."));
      }
    },
  })(req, res, next);
});
app.use(express.json({ limit: "32kb" }));
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

async function getCached(key, ttlMs, load) {
  const cached = providerCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = providerInflight.get(key);
  if (pending) return pending;
  const request = load()
    .then((value) => {
      providerCache.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    })
    .finally(() => providerInflight.delete(key));
  providerInflight.set(key, request);
  return request;
}

async function fetchProviderJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}.`);
  return response.json();
}

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

async function loadEodhdQuotes() {
  const symbols = quoteInstruments.map((instrument) => instrument.eodhd);
  const url = new URL(`https://eodhd.com/api/real-time/${symbols[0]}`);
  url.searchParams.set("api_token", process.env.EODHD_API_TOKEN);
  url.searchParams.set("fmt", "json");
  url.searchParams.set("s", symbols.join(","));
  const payload = await fetchProviderJson(url);
  const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : [payload];
  const quotes = {};
  for (const row of rows) {
    const ticker = String(row?.code ?? row?.symbol ?? "").toUpperCase();
    const instrument = quoteInstruments.find((item) => item.eodhd === ticker);
    const price = finiteNumber(row?.close ?? row?.price);
    if (!instrument || price === null || price <= 0) continue;
    const observedAt = finiteNumber(row?.timestamp);
    quotes[instrument.symbol] = {
      price,
      changePercent: finiteNumber(row?.change_p ?? row?.changePercent),
      observedAt: observedAt ? new Date(observedAt * 1000).toISOString() : null,
    };
  }
  if (!Object.keys(quotes).length) throw new Error("No supported quote rows were returned.");
  return quotes;
}

async function loadFinnhubQuotes() {
  const results = await Promise.all(
    quoteInstruments.map(async (instrument) => {
      const url = new URL("https://finnhub.io/api/v1/quote");
      url.searchParams.set("symbol", instrument.finnhub);
      url.searchParams.set("token", process.env.FINNHUB_API_KEY);
      try {
        const payload = await fetchProviderJson(url);
        const price = finiteNumber(payload?.c);
        if (price === null || price <= 0) return null;
        return [
          instrument.symbol,
          {
            price,
            changePercent: finiteNumber(payload?.dp),
            observedAt: finiteNumber(payload?.t)
              ? new Date(Number(payload.t) * 1000).toISOString()
              : null,
          },
        ];
      } catch (error) {
        console.error(`Finnhub quote request failed for ${instrument.symbol}: ${error?.message ?? "unknown error"}`);
        return null;
      }
    }),
  );
  const quotes = Object.fromEntries(results.filter(Boolean));
  if (!Object.keys(quotes).length) throw new Error("No supported quote symbols were returned.");
  return quotes;
}

async function providerResult(name, token, ttlMs, loader) {
  if (!token) return { status: "unconfigured", message: `${name} API key is not configured.`, data: [] };
  const cooldown = providerCache.get(`${name}:error`);
  if (cooldown && cooldown.expiresAt > Date.now()) return cooldown.value;
  try {
    const data = await getCached(name, ttlMs, loader);
    return { status: "ok", message: "", data };
  } catch (error) {
    console.error(`${name} request failed: ${error?.message ?? "unknown error"}`);
    const result = { status: "error", message: `${name} could not provide data right now.`, data: [] };
    providerCache.set(`${name}:error`, { value: result, expiresAt: Date.now() + 5 * 60 * 1000 });
    return result;
  }
}

function safeMetaApiError(error) {
  const detailCode =
    typeof error?.details === "string" ? error.details : error?.details?.code ?? error?.code;
  const message = String(error?.message ?? "").toLowerCase();

  if (detailCode === "E_AUTH") {
    return { status: 422, message: "The broker rejected these credentials. Check the login, master password, and server." };
  }
  if (detailCode === "E_SRV_NOT_FOUND") {
    return { status: 422, message: "MetaApi could not find that broker server. Enter its exact server name." };
  }
  if (/netting|not hedging|hedging mode|hedge mode/.test(message)) {
    return { status: 422, message: "This MT5 account uses netting mode. Copy trading requires an MT5 hedging account." };
  }
  if (/timeout|timed out/i.test(`${error?.name ?? ""} ${error?.message ?? ""}`)) {
    return { status: 504, message: "The broker connection timed out. Check the account details and try again." };
  }
  return { status: 502, message: "MetaApi could not connect this account. Verify the broker details and try again." };
}

async function authenticate(req, res, next) {
  const authorization = req.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return sendError(res, 401, "Sign in to continue.");

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return sendError(res, 401, "Your session is invalid or expired. Sign in again.");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) return sendError(res, 500, "Could not verify account permissions.");
  if (!profile) return sendError(res, 403, "Your account profile is not available.");

  req.user = data.user;
  req.userRole = profile.role;
  return next();
}

function requireAdmin(req, res, next) {
  if (req.userRole !== "admin") return sendError(res, 403, "Administrator access is required.");
  return next();
}

async function hasCopyTradingAccess(userId) {
  const { data, error } = await supabase
    .from("membership_payments")
    .select("amount, currency")
    .eq("user_id", userId)
    .eq("plan_name", copyTradingPlan)
    .eq("provider", "NOWPayments")
    .eq("status", "finished")
    .eq("amount", copyTradingPrice)
    .eq("currency", "USD")
    .limit(1);
  if (error) return { error };
  return { hasAccess: Boolean(data?.length) };
}

async function requireCopyTradingAccess(req, res, next) {
  if (req.userRole === "admin") return next();
  const result = await hasCopyTradingAccess(req.user.id);
  if (result.error) return sendError(res, 500, "Could not verify Copy Trading payment status.");
  if (!result.hasAccess) {
    return sendError(res, 402, "A completed $199 USD Copy Trading payment is required.");
  }
  return next();
}

function stringValue(value, maxLength) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

function publicAccount(account) {
  return {
    id: account.id,
    accountName: account.account_name,
    login: `••••${account.login.slice(-4)}`,
    server: account.server,
    platform: account.platform,
    role: account.role,
    status: account.status,
    createdAt: account.created_at,
  };
}

async function getActiveCopySubscriptions(subscriberAccountId, excludedStrategyId) {
  const { data: activeSubscriptions, error } = await supabase
    .from("subscriptions")
    .select("strategy_id, multiplier")
    .eq("subscriber_account_id", subscriberAccountId)
    .eq("is_active", true)
    .neq("strategy_id", excludedStrategyId ?? "00000000-0000-0000-0000-000000000000");
  if (error) throw new Error("Could not load existing copy settings.");
  return activeSubscriptions ?? [];
}

async function resolveMetaApiSubscriptions(rows) {
  if (!rows.length) return [];
  const { data: strategies, error } = await supabase
    .from("strategies")
    .select("id, metaapi_strategy_id")
    .in("id", rows.map((row) => row.strategy_id));
  if (error) throw new Error("Could not load the selected strategies.");
  const strategyIds = new Map((strategies ?? []).map((strategy) => [strategy.id, strategy.metaapi_strategy_id]));
  return rows
    .filter((row) => strategyIds.has(row.strategy_id))
    .map((row) => ({ strategyId: strategyIds.get(row.strategy_id), multiplier: row.multiplier }));
}

app.get("/api/payments/copy-trading/access", authenticate, async (req, res) => {
  if (req.userRole === "admin") return res.json({ hasAccess: true, isAdmin: true, latestPayment: null });
  const access = await hasCopyTradingAccess(req.user.id);
  if (access.error) return sendError(res, 500, "Could not verify Copy Trading payment status.");
  const { data: latestPayment, error } = await supabase
    .from("membership_payments")
    .select("id, status, provider_reference, provider_payment_id, invoice_id, invoice_url, pay_currency, pay_amount, amount, currency, expires_at, created_at, updated_at, paid_at")
    .eq("user_id", req.user.id)
    .eq("plan_name", copyTradingPlan)
    .eq("provider", "NOWPayments")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return sendError(res, 500, "Could not load your latest Copy Trading payment.");

  let latest = latestPayment;
  if (
    latest?.status === "waiting" &&
    latest.expires_at &&
    Date.parse(latest.expires_at) <= Date.now()
  ) {
    const { data, error: updateError } = await supabase
      .from("membership_payments")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", latest.id)
      .select("id, status, provider_reference, provider_payment_id, invoice_id, invoice_url, pay_currency, pay_amount, amount, currency, expires_at, created_at, updated_at, paid_at")
      .single();
    if (updateError) return sendError(res, 500, "Could not update the expired invoice status.");
    latest = data;
  }

  return res.json({ hasAccess: access.hasAccess, isAdmin: false, latestPayment: latest });
});

app.post(
  "/api/payments/nowpayments/invoice",
  authenticate,
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
  async (req, res) => {
    if (req.userRole !== "admin") {
      const access = await hasCopyTradingAccess(req.user.id);
      if (access.error) return sendError(res, 500, "Could not verify Copy Trading payment status.");
      if (access.hasAccess) return sendError(res, 409, "Copy Trading access is already active.");
    }

    const apiKey = process.env.NOWPAYMENTS_API_KEY;
    const ipnSecret = process.env.NOWPAYMENTS_IPN_SECRET;
    const callbackUrl = process.env.NOWPAYMENTS_IPN_CALLBACK_URL;
    const publicAppUrl = process.env.PUBLIC_APP_URL;
    if (!apiKey || !ipnSecret || !callbackUrl || !publicAppUrl) {
      return sendError(res, 503, "Crypto checkout is not configured. Contact support.");
    }

    let appUrl;
    let webhookUrl;
    try {
      appUrl = new URL(publicAppUrl);
      webhookUrl = new URL(callbackUrl);
    } catch {
      return sendError(res, 503, "Crypto checkout URLs are not configured correctly.");
    }
    if (
      (appUrl.protocol !== "https:" &&
        !(appUrl.protocol === "http:" && !isProduction && ["localhost", "127.0.0.1"].includes(appUrl.hostname))) ||
      webhookUrl.protocol !== "https:"
    ) {
      return sendError(res, 503, "Crypto checkout requires HTTPS application and webhook URLs.");
    }

    const { data: pendingPayment, error: pendingError } = await supabase
      .from("membership_payments")
      .select("id, status, invoice_id, invoice_url, expires_at, created_at")
      .eq("user_id", req.user.id)
      .eq("plan_name", copyTradingPlan)
      .eq("provider", "NOWPayments")
      .in("status", ["creating", "waiting", "confirming", "confirmed", "sending"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pendingError) return sendError(res, 500, "Could not load your pending Copy Trading payment.");
    if (pendingPayment?.invoice_url) {
      const pendingExpiresAt = pendingPayment.expires_at
        ? Date.parse(pendingPayment.expires_at)
        : Date.parse(pendingPayment.created_at) + 7 * 24 * 60 * 60 * 1000;
      if (pendingPayment.status !== "waiting" || pendingExpiresAt > Date.now()) {
        return res.json({
          invoiceUrl: pendingPayment.invoice_url,
          status: pendingPayment.status,
          reused: true,
        });
      }
      const { error: expireError } = await supabase
        .from("membership_payments")
        .update({ status: "expired", updated_at: new Date().toISOString() })
        .eq("id", pendingPayment.id);
      if (expireError) return sendError(res, 500, "Could not close the expired invoice.");
    } else if (pendingPayment?.status === "creating") {
      if (Date.parse(pendingPayment.created_at) + 5 * 60 * 1000 > Date.now()) {
        return sendError(res, 409, "A payment invoice is being prepared. Try again shortly.");
      }
      const { error: staleError } = await supabase
        .from("membership_payments")
        .update({ status: "creation_failed", updated_at: new Date().toISOString() })
        .eq("id", pendingPayment.id);
      if (staleError) return sendError(res, 500, "Could not close the unfinished invoice request.");
    }

    const orderId = randomUUID();
    const { data: payment, error: insertError } = await supabase
      .from("membership_payments")
      .insert({
        user_id: req.user.id,
        plan_name: copyTradingPlan,
        provider: "NOWPayments",
        provider_reference: orderId,
        amount: copyTradingPrice,
        currency: "USD",
        status: "creating",
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (insertError?.code === "23505") {
      return sendError(res, 409, "A Copy Trading invoice is already active. Refresh payment status.");
    }
    if (insertError) return sendError(res, 500, "Could not create a payment tracking record.");

    let response;
    try {
      response = await fetch("https://api.nowpayments.io/v1/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify({
          price_amount: copyTradingPrice,
          price_currency: "usd",
          order_id: orderId,
          order_description: "PIPNOBLE Copy Trading Access",
          ipn_callback_url: webhookUrl.toString(),
          success_url: `${appUrl.origin}/#/copy-trading`,
          cancel_url: `${appUrl.origin}/#/copy-trading`,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      const { error: updateError } = await supabase
        .from("membership_payments")
        .update({ status: "creation_failed", updated_at: new Date().toISOString() })
        .eq("id", payment.id);
      if (updateError) console.error("Failed to mark the uncreated NOWPayments invoice in Supabase.");
      console.error("NOWPayments invoice request failed before a response was received.");
      return sendError(res, 502, "NOWPayments could not create the invoice. Try again later.");
    }

    let invoice;
    try {
      invoice = await response.json();
    } catch {
      invoice = null;
    }
    const invoiceUrl = typeof invoice?.invoice_url === "string" ? invoice.invoice_url : "";
    let parsedInvoiceUrl;
    try {
      parsedInvoiceUrl = new URL(invoiceUrl);
    } catch {
      parsedInvoiceUrl = null;
    }
    const returnedOrderId = String(invoice?.order_id ?? "");
    const invoicePrice = Number(invoice?.price_amount);
    if (
      !response.ok ||
      !stringValue(String(invoice?.id ?? ""), 128) ||
      returnedOrderId !== orderId ||
      !Number.isFinite(invoicePrice) ||
      Math.abs(invoicePrice - copyTradingPrice) > 0.001 ||
      String(invoice?.price_currency ?? "").toUpperCase() !== "USD" ||
      !parsedInvoiceUrl ||
      parsedInvoiceUrl.protocol !== "https:" ||
      parsedInvoiceUrl.username ||
      parsedInvoiceUrl.password ||
      !(parsedInvoiceUrl.hostname === "nowpayments.io" ||
        parsedInvoiceUrl.hostname.endsWith(".nowpayments.io"))
    ) {
      const { error: updateError } = await supabase
        .from("membership_payments")
        .update({ status: "creation_failed", updated_at: new Date().toISOString() })
        .eq("id", payment.id);
      if (updateError) console.error("Failed to mark the invalid NOWPayments invoice in Supabase.");
      console.error(`NOWPayments invoice creation returned HTTP ${response.status}.`);
      return sendError(res, 502, "NOWPayments returned an invalid or unsuccessful invoice response.");
    }

    const providerExpiry = invoice.expiration_estimate_date ?? invoice.valid_until;
    const expiresAt = typeof providerExpiry === "string" &&
      Number.isFinite(Date.parse(providerExpiry))
      ? new Date(providerExpiry).toISOString()
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: updatedPayment, error: updateError } = await supabase
      .from("membership_payments")
      .update({
        invoice_id: invoice.id === undefined || invoice.id === null ? null : String(invoice.id),
        invoice_url: parsedInvoiceUrl.toString(),
        expires_at: expiresAt,
        status: "waiting",
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id);
    if (updateError) {
      console.error("NOWPayments created an invoice but its tracking record could not be updated.");
      return sendError(res, 500, "Invoice tracking could not be completed. Contact support before paying.");
    }
    return res.status(201).json({ invoiceUrl: parsedInvoiceUrl.toString(), status: "waiting" });
  },
);

app.post("/api/payments/nowpayments/webhook", async (req, res) => {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret) return sendError(res, 503, "Payment notifications are not configured.");
  if (!verifyNowPaymentsSignature(req.body, req.get("x-nowpayments-sig"), secret)) {
    return sendError(res, 401, "NOWPayments signature verification failed.");
  }

  const orderId = String(req.body?.order_id ?? "");
  const incomingStatus = String(req.body?.payment_status ?? "").toLowerCase();
  if (!stringValue(orderId, 64) || !stringValue(incomingStatus, 32)) {
    return sendError(res, 400, "The signed payment notification is incomplete.");
  }
  const { data: payment, error } = await supabase
    .from("membership_payments")
    .select("id, status, amount, currency, invoice_id, paid_at")
    .eq("provider", "NOWPayments")
    .eq("provider_reference", orderId)
    .eq("plan_name", copyTradingPlan)
    .maybeSingle();
  if (error) return sendError(res, 500, "Could not locate the payment record.");
  if (!payment) return sendError(res, 404, "No matching payment record was found.");
  if (
    payment.invoice_id &&
    req.body.invoice_id !== undefined &&
    req.body.invoice_id !== null &&
    String(req.body.invoice_id) !== payment.invoice_id
  ) {
    return sendError(res, 409, "The invoice reference does not match the payment record.");
  }

  if (payment.status === "finished" && incomingStatus !== "refunded") {
    return res.json({ received: true, unchanged: true });
  }
  if (payment.status === "refunded" && incomingStatus !== "refunded") {
    return res.json({ received: true, unchanged: true });
  }

  const supportedStatuses = new Set([
    "waiting",
    "confirming",
    "confirmed",
    "sending",
    "partially_paid",
    "finished",
    "failed",
    "refunded",
    "expired",
  ]);
  if (!supportedStatuses.has(incomingStatus)) {
    return sendError(res, 400, "The payment provider sent an unsupported payment status.");
  }

  const needsReview =
    incomingStatus === "finished" &&
    !isCompletedCopyTradingPayment(req.body, copyTradingPrice);
  const nextStatus = needsReview ? "review_required" : incomingStatus;
  const payAmount = Number(req.body.pay_amount);
  const providerPaymentId =
    req.body.payment_id === undefined || req.body.payment_id === null
      ? null
      : String(req.body.payment_id);
  const { error: updateError } = await supabase
    .from("membership_payments")
    .update({
      status: nextStatus,
      provider_payment_id: providerPaymentId,
      pay_currency: typeof req.body.pay_currency === "string"
        ? req.body.pay_currency.slice(0, 24).toLowerCase()
        : null,
      pay_amount: Number.isFinite(payAmount) && payAmount >= 0 ? payAmount : null,
      paid_at: nextStatus === "finished"
        ? payment.paid_at ?? new Date().toISOString()
        : payment.paid_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", payment.id)
    .eq("status", payment.status)
    .select("id")
    .maybeSingle();
  if (updateError) return sendError(res, 500, "Could not record the payment notification.");
  if (!updatedPayment) return res.json({ received: true, unchanged: true });
  return res.json({ received: true, status: nextStatus });
});

app.get("/api/market/quotes", async (_req, res) => {
  const [eodhd, finnhub] = await Promise.all([
    providerResult("EODHD", process.env.EODHD_API_TOKEN, 2 * 60 * 60 * 1000, loadEodhdQuotes),
    providerResult("Finnhub", process.env.FINNHUB_API_KEY, 60 * 1000, loadFinnhubQuotes),
  ]);
  const quotes = quoteInstruments.map((instrument) => {
    const quote = finnhub.data[instrument.symbol] ?? eodhd.data[instrument.symbol];
    return quote
      ? {
          symbol: instrument.symbol,
          price: quote.price,
          changePercent: quote.changePercent,
          observedAt: quote.observedAt,
          provider: finnhub.data[instrument.symbol] ? "Finnhub" : "EODHD",
        }
      : null;
  }).filter(Boolean);
  return res.json({
    quotes,
    providers: {
      EODHD: { status: eodhd.status, message: eodhd.message },
      Finnhub: { status: finnhub.status, message: finnhub.message },
    },
    updatedAt: new Date().toISOString(),
  });
});

app.get("/api/copy/accounts", authenticate, requireCopyTradingAccess, async (req, res) => {
  const query = supabase
    .from("trading_accounts")
    .select("id, account_name, login, server, platform, role, status, created_at")
    .order("created_at", { ascending: false });
  if (req.userRole !== "admin") query.eq("user_id", req.user.id);
  const { data, error } = await query;
  if (error) return sendError(res, 500, "Could not load trading accounts.");
  return res.json({ accounts: (data ?? []).map(publicAccount) });
});

app.get("/api/copy/strategies", authenticate, requireCopyTradingAccess, async (req, res) => {
  let query = supabase
    .from("strategies")
    .select("id, provider_account_id, metaapi_strategy_id, name, description, status, created_at")
    .order("created_at", { ascending: false });
  if (req.userRole !== "admin") query = query.eq("status", "published");
  const { data, error } = await query;
  if (error) return sendError(res, 500, "Could not load copy strategies.");
  return res.json({
    strategies: (data ?? []).map(({ metaapi_strategy_id, ...strategy }) => strategy),
  });
});

app.get("/api/copy/subscriptions", authenticate, requireCopyTradingAccess, async (req, res) => {
  const query = supabase
    .from("subscriptions")
    .select("id, subscriber_account_id, strategy_id, multiplier, is_active, created_at, trading_accounts!inner(user_id, account_name), strategies!inner(name)")
    .order("created_at", { ascending: false });
  if (req.userRole !== "admin") query.eq("user_id", req.user.id);
  const { data, error } = await query;
  if (error) return sendError(res, 500, "Could not load copy subscriptions.");
  return res.json({ subscriptions: data ?? [] });
});

app.post("/api/accounts/connect", authenticate, requireCopyTradingAccess, async (req, res) => {
  const { accountName, login, password, server, platform, role } = req.body ?? {};
  if (
    !stringValue(accountName, 100) ||
    !stringValue(login, 32) ||
    !/^\d+$/.test(login.trim()) ||
    !stringValue(password, 256) ||
    !stringValue(server, 120) ||
    !["mt4", "mt5"].includes(platform) ||
    !["PROVIDER", "SUBSCRIBER"].includes(role)
  ) {
    return sendError(res, 400, "Enter an account name, login, master password, broker server, platform, and valid role.");
  }
  if (role === "PROVIDER" && req.userRole !== "admin") {
    return sendError(res, 403, "Only an administrator can connect the master provider account.");
  }
  if (role === "SUBSCRIBER" && req.userRole === "admin") {
    return sendError(res, 400, "Connect member accounts as followers from a member account.");
  }

  const { data: existingAccount, error: existingError } = await supabase
    .from("trading_accounts")
    .select("id")
    .eq("login", login.trim())
    .eq("server", server.trim())
    .eq("platform", platform)
    .maybeSingle();
  if (existingError) return sendError(res, 500, "Could not check whether this broker account is already connected.");
  if (existingAccount) return sendError(res, 409, "This broker account is already linked. Contact support if it needs to be reconnected.");

  let account;
  try {
    account = await metaApi.metatraderAccountApi.createAccount({
      name: accountName.trim(),
      login: login.trim(),
      password,
      server: server.trim(),
      platform,
      type: "cloud-g2",
      magic: 0,
      manualTrades: role === "PROVIDER",
      application: "CopyFactory",
      copyFactoryRoles: [role],
    });
  } catch (error) {
    const failure = safeMetaApiError(error);
    return sendError(res, failure.status, failure.message);
  }

  try {
    await account.deploy();
    await account.waitConnected(120, 1000);
  } catch (error) {
    const failure = safeMetaApiError(error);
    let cleanupFailed = false;
    try {
      await account.remove();
    } catch {
      console.error("MetaApi account cleanup failed after connection failure.");
      cleanupFailed = true;
    }
    if (cleanupFailed) {
      return sendError(
        res,
        502,
        "The account did not connect and MetaApi could not remove its temporary account. Contact support before retrying.",
      );
    }
    return sendError(res, failure.status, failure.message);
  }

  const { data: connectedAccount, error: saveError } = await supabase
    .from("trading_accounts")
    .insert({
      user_id: req.user.id,
      metaapi_account_id: account.id,
      account_name: accountName.trim(),
      role,
      login: login.trim(),
      server: server.trim(),
      platform,
      status: "connected",
    })
    .select("id, account_name, login, server, platform, role, status, created_at")
    .single();
  if (saveError) {
    try {
      await account.remove();
    } catch {
      console.error("MetaApi account cleanup failed after database insert failure.");
    }
    console.error("Could not save a connected MetaApi account.");
    return sendError(res, 500, "The MetaApi account connected but could not be saved. Contact support before retrying.");
  }
  return res.status(201).json({
    account: publicAccount(connectedAccount),
    metaApiAccountId: account.id,
  });
});

app.post("/api/strategies/create", authenticate, requireAdmin, async (req, res) => {
  const { providerAccountId, strategyName, description } = req.body ?? {};
  if (!stringValue(providerAccountId, 64) || !stringValue(strategyName, 100) || !stringValue(description, 2000)) {
    return sendError(res, 400, "Enter a provider account, strategy name, and description.");
  }
  const { data: provider, error: providerError } = await supabase
    .from("trading_accounts")
    .select("id, metaapi_account_id, role, status")
    .eq("id", providerAccountId)
    .eq("user_id", req.user.id)
    .maybeSingle();
  if (providerError) return sendError(res, 500, "Could not verify the provider account.");
  if (!provider || provider.role !== "PROVIDER") return sendError(res, 404, "Provider account not found.");
  if (provider.status !== "connected") return sendError(res, 409, "Connect the provider account before creating a strategy.");

  let metaapiStrategyId;
  try {
    const generated = await configurationApi.generateStrategyId();
    metaapiStrategyId = generated.id;
    await configurationApi.updateStrategy(metaapiStrategyId, {
      name: strategyName.trim(),
      description: description.trim(),
      accountId: provider.metaapi_account_id,
    });
  } catch {
    return sendError(res, 502, "CopyFactory could not create the strategy. Check the MetaApi connection and try again.");
  }
  const { data: strategy, error: saveError } = await supabase
    .from("strategies")
    .insert({
      provider_account_id: provider.id,
      metaapi_strategy_id: metaapiStrategyId,
      name: strategyName.trim(),
      description: description.trim(),
      status: "published",
    })
    .select("id, provider_account_id, name, description, status, created_at")
    .single();
  if (saveError) {
    try {
      await configurationApi.removeStrategy(metaapiStrategyId);
    } catch {
      console.error("CopyFactory strategy cleanup failed after database insert failure.");
    }
    return sendError(res, 500, "The strategy was created in CopyFactory but could not be saved. Contact support.");
  }
  return res.status(201).json({ strategy, strategyId: metaapiStrategyId });
});

app.post("/api/copy/subscribe", authenticate, requireCopyTradingAccess, async (req, res) => {
  const { subscriberAccountId, strategyId, multiplier } = req.body ?? {};
  if (
    !stringValue(subscriberAccountId, 64) ||
    !stringValue(strategyId, 64) ||
    typeof multiplier !== "number" ||
    !Number.isFinite(multiplier) ||
    multiplier < 0.1 ||
    multiplier > 5
  ) {
    return sendError(res, 400, "Choose a follower account, strategy, and multiplier between 0.1x and 5x.");
  }
  const { data: subscriber, error: subscriberError } = await supabase
    .from("trading_accounts")
    .select("id, user_id, metaapi_account_id, account_name, role, status")
    .eq("id", subscriberAccountId)
    .eq("user_id", req.user.id)
    .maybeSingle();
  if (subscriberError) return sendError(res, 500, "Could not verify the follower account.");
  if (!subscriber || subscriber.role !== "SUBSCRIBER") return sendError(res, 404, "Follower account not found.");
  if (subscriber.status !== "connected") return sendError(res, 409, "Connect the follower account before starting copy trading.");

  const { data: strategy, error: strategyError } = await supabase
    .from("strategies")
    .select("id, metaapi_strategy_id, status")
    .eq("id", strategyId)
    .eq("status", "published")
    .maybeSingle();
  if (strategyError) return sendError(res, 500, "Could not verify the selected strategy.");
  if (!strategy) return sendError(res, 404, "That strategy is not available.");

  const current = await getActiveCopySubscriptions(subscriber.id);
  const next = [...current.filter((row) => row.strategy_id !== strategy.id), { strategy_id: strategy.id, multiplier }];
  const metaapiSubscriptions = await resolveMetaApiSubscriptions(next);
  try {
    await configurationApi.updateSubscriber(subscriber.metaapi_account_id, {
      name: subscriber.account_name,
      subscriptions: metaapiSubscriptions,
    });
  } catch {
    return sendError(res, 502, "CopyFactory could not start this subscription. No active subscription was saved.");
  }

  const { data: savedSubscription, error: saveError } = await supabase
    .from("subscriptions")
    .upsert(
      {
        user_id: req.user.id,
        subscriber_account_id: subscriber.id,
        strategy_id: strategy.id,
        multiplier,
        is_active: true,
      },
      { onConflict: "subscriber_account_id,strategy_id" },
    )
    .select("id, subscriber_account_id, strategy_id, multiplier, is_active, created_at")
    .single();
  if (saveError) return sendError(res, 500, "CopyFactory accepted the subscription, but it could not be saved locally. Contact support.");
  return res.status(200).json({ subscription: savedSubscription });
});

app.post("/api/copy/unsubscribe", authenticate, requireCopyTradingAccess, async (req, res) => {
  const { subscriberAccountId, strategyId } = req.body ?? {};
  if (!stringValue(subscriberAccountId, 64) || !stringValue(strategyId, 64)) {
    return sendError(res, 400, "Choose the follower account and strategy to pause.");
  }
  const { data: subscriber, error: subscriberError } = await supabase
    .from("trading_accounts")
    .select("id, user_id, metaapi_account_id, account_name, role")
    .eq("id", subscriberAccountId)
    .eq("user_id", req.user.id)
    .maybeSingle();
  if (subscriberError) return sendError(res, 500, "Could not verify the follower account.");
  if (!subscriber || subscriber.role !== "SUBSCRIBER") return sendError(res, 404, "Follower account not found.");

  const { data: target, error: targetError } = await supabase
    .from("strategies")
    .select("id")
    .eq("id", strategyId)
    .maybeSingle();
  if (targetError) return sendError(res, 500, "Could not verify the selected strategy.");
  if (!target) return sendError(res, 404, "Strategy not found.");

  const remaining = await getActiveCopySubscriptions(subscriber.id, target.id);
  const metaapiSubscriptions = await resolveMetaApiSubscriptions(remaining);
  try {
    await configurationApi.updateSubscriber(subscriber.metaapi_account_id, {
      name: subscriber.account_name,
      subscriptions: metaapiSubscriptions,
    });
  } catch {
    return sendError(res, 502, "CopyFactory could not pause this subscription. It may still be copying.");
  }

  const { error: updateError } = await supabase
    .from("subscriptions")
    .update({ is_active: false })
    .eq("subscriber_account_id", subscriber.id)
    .eq("strategy_id", target.id);
  if (updateError) return sendError(res, 500, "CopyFactory paused the subscription, but its local status could not be updated.");
  return res.json({ success: true });
});

app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError) return sendError(res, 400, "Request body must be valid JSON.");
  if (error.message === "This origin is not allowed to access the API.") {
    return sendError(res, 403, error.message);
  }
  console.error("Unhandled copy trading API error.");
  return sendError(res, 500, "The request could not be completed.");
});

const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001);
if (process.env.VERCEL !== "1") {
  app.listen(port, () => console.log(`Copy trading API listening on port ${port}.`));
}

export default app;
