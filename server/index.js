import "dotenv/config";
import { createClient } from "@supabase/supabase-js";
import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import MetaApi, { CopyFactory } from "metaapi.cloud-sdk/esm-node";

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

function normalizeNewsArticle(article, provider) {
  if (!article || typeof article.title !== "string" || typeof article.url !== "string") return null;
  let url;
  try {
    url = new URL(article.url);
    if (!["http:", "https:"].includes(url.protocol)) return null;
  } catch {
    return null;
  }
  const marketaux = provider === "Marketaux";
  const source = marketaux ? article.source : article.source?.name;
  const entities = Array.isArray(article.entities) ? article.entities : [];
  return {
    title: article.title,
    summary: typeof article.description === "string" ? article.description : "",
    url: url.toString(),
    source: typeof source === "string" ? source : provider,
    publishedAt: typeof (marketaux ? article.published_at : article.publishedAt) === "string"
      ? marketaux ? article.published_at : article.publishedAt
      : null,
    provider,
    symbols: marketaux
      ? entities.flatMap((entity) => typeof entity?.symbol === "string" ? [entity.symbol] : [])
      : [],
  };
}

async function loadMarketauxNews() {
  const url = new URL("https://api.marketaux.com/v1/news/all");
  url.searchParams.set("api_token", process.env.MARKETAUX_API_TOKEN);
  url.searchParams.set("language", "en");
  url.searchParams.set("limit", "3");
  const payload = await fetchProviderJson(url);
  return (Array.isArray(payload?.data) ? payload.data : [])
    .map((article) => normalizeNewsArticle(article, "Marketaux"))
    .filter(Boolean);
}

async function loadGnewsNews() {
  const url = new URL("https://gnews.io/api/v4/search");
  url.searchParams.set("apikey", process.env.GNEWS_API_KEY);
  url.searchParams.set("q", "forex OR gold OR cryptocurrency OR stock market");
  url.searchParams.set("lang", "en");
  url.searchParams.set("max", "10");
  url.searchParams.set("sortby", "publishedAt");
  const payload = await fetchProviderJson(url);
  return (Array.isArray(payload?.articles) ? payload.articles : [])
    .map((article) => normalizeNewsArticle(article, "GNews"))
    .filter(Boolean);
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

app.get("/api/market/news", async (_req, res) => {
  const [marketaux, gnews] = await Promise.all([
    providerResult("Marketaux", process.env.MARKETAUX_API_TOKEN, 2 * 60 * 60 * 1000, loadMarketauxNews),
    providerResult("GNews", process.env.GNEWS_API_KEY, 2 * 60 * 60 * 1000, loadGnewsNews),
  ]);
  const seen = new Set();
  const articles = [...marketaux.data, ...gnews.data]
    .filter((article) => {
      if (seen.has(article.url)) return false;
      seen.add(article.url);
      return true;
    })
    .sort((a, b) => Date.parse(b.publishedAt ?? "") - Date.parse(a.publishedAt ?? ""));
  return res.json({
    articles,
    providers: {
      Marketaux: { status: marketaux.status, message: marketaux.message },
      GNews: { status: gnews.status, message: gnews.message },
    },
    updatedAt: new Date().toISOString(),
  });
});

app.get("/api/copy/accounts", authenticate, async (req, res) => {
  const query = supabase
    .from("trading_accounts")
    .select("id, account_name, login, server, platform, role, status, created_at")
    .order("created_at", { ascending: false });
  if (req.userRole !== "admin") query.eq("user_id", req.user.id);
  const { data, error } = await query;
  if (error) return sendError(res, 500, "Could not load trading accounts.");
  return res.json({ accounts: (data ?? []).map(publicAccount) });
});

app.get("/api/copy/strategies", authenticate, async (req, res) => {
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

app.get("/api/copy/subscriptions", authenticate, async (req, res) => {
  const query = supabase
    .from("subscriptions")
    .select("id, subscriber_account_id, strategy_id, multiplier, is_active, created_at, trading_accounts!inner(user_id, account_name), strategies!inner(name)")
    .order("created_at", { ascending: false });
  if (req.userRole !== "admin") query.eq("user_id", req.user.id);
  const { data, error } = await query;
  if (error) return sendError(res, 500, "Could not load copy subscriptions.");
  return res.json({ subscriptions: data ?? [] });
});

app.post("/api/accounts/connect", authenticate, async (req, res) => {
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

app.post("/api/copy/subscribe", authenticate, async (req, res) => {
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

app.post("/api/copy/unsubscribe", authenticate, async (req, res) => {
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
