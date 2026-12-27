import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "./supabase";

type TradingAccount = {
  id: string;
  accountName: string;
  login: string;
  server: string;
  platform: "mt4" | "mt5";
  role: "PROVIDER" | "SUBSCRIBER";
  status: "connected" | "disconnected";
  createdAt: string;
};

type Strategy = {
  id: string;
  provider_account_id: string;
  name: string;
  description: string;
  status: "draft" | "published" | "archived";
  created_at: string;
};

type CopySubscription = {
  id: string;
  subscriber_account_id: string;
  strategy_id: string;
  multiplier: number;
  is_active: boolean;
  trading_accounts: { user_id: string; account_name: string };
  strategies: { name: string };
};

type Props = { isAdmin?: boolean };
const panelClass = "panel min-w-0 p-4 sm:p-5";

export function CopyTradingPanel({ isAdmin = false }: Props) {
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [subscriptions, setSubscriptions] = useState<CopySubscription[]>([]);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const apiRequest = useCallback(async <T,>(path: string, options?: RequestInit): Promise<T> => {
    if (!supabase) throw new Error("Supabase is not configured.");
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw new Error(`Could not restore your sign-in: ${sessionError.message}`);
    if (!data.session) throw new Error("Sign in before managing copy trading.");
    const response = await fetch(`${import.meta.env.VITE_API_URL ?? ""}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session.access_token}`,
        ...options?.headers,
      },
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(result.error ?? `API request failed (${response.status}).`);
    }
    return result as T;
  }, []);

  const refresh = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setError("");
    try {
      const [accountResult, strategyResult, subscriptionResult] = await Promise.all([
        apiRequest<{ accounts: TradingAccount[] }>("/api/copy/accounts"),
        apiRequest<{ strategies: Strategy[] }>("/api/copy/strategies"),
        apiRequest<{ subscriptions: CopySubscription[] }>("/api/copy/subscriptions"),
      ]);
      setAccounts(accountResult.accounts);
      setStrategies(strategyResult.strategies);
      setSubscriptions(subscriptionResult.subscriptions);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load copy-trading data.",
      );
    } finally {
      setLoading(false);
    }
  }, [apiRequest, isSignedIn]);

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      if (sessionError) setError(`Could not restore your sign-in: ${sessionError.message}`);
      setIsSignedIn(Boolean(data.session));
      setCheckingSession(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(Boolean(session));
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const connectAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const passwordField = form.elements.namedItem("password");
    const password = String(values.get("password") ?? "");
    if (passwordField instanceof HTMLInputElement) passwordField.value = "";
    setBusy("connect");
    setNotice("");
    setError("");
    try {
      const result = await apiRequest<{ account: TradingAccount }>("/api/accounts/connect", {
        method: "POST",
        body: JSON.stringify({
          accountName: values.get("accountName"),
          login: values.get("login"),
          password,
          server: values.get("server"),
          platform: values.get("platform"),
          role: isAdmin ? "PROVIDER" : "SUBSCRIBER",
        }),
      });
      setNotice(`${result.account.accountName} is connected.`);
      form.reset();
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The trading account could not be connected.",
      );
    } finally {
      setBusy("");
    }
  };

  const createStrategy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy("strategy");
    setNotice("");
    setError("");
    try {
      await apiRequest("/api/strategies/create", {
        method: "POST",
        body: JSON.stringify({
          providerAccountId: values.get("providerAccountId"),
          strategyName: values.get("strategyName"),
          description: values.get("description"),
        }),
      });
      setNotice("Strategy created and published for followers.");
      form.reset();
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "The strategy could not be created.",
      );
    } finally {
      setBusy("");
    }
  };

  const startCopying = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy("subscribe");
    setNotice("");
    setError("");
    try {
      await apiRequest("/api/copy/subscribe", {
        method: "POST",
        body: JSON.stringify({
          subscriberAccountId: values.get("subscriberAccountId"),
          strategyId: values.get("strategyId"),
          multiplier: Number(values.get("multiplier")),
        }),
      });
      setNotice("Copy subscription started.");
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not start copying this strategy.",
      );
    } finally {
      setBusy("");
    }
  };

  const pauseCopying = async (subscription: CopySubscription) => {
    setBusy(subscription.id);
    setNotice("");
    setError("");
    try {
      await apiRequest("/api/copy/unsubscribe", {
        method: "POST",
        body: JSON.stringify({
          subscriberAccountId: subscription.subscriber_account_id,
          strategyId: subscription.strategy_id,
        }),
      });
      setNotice("Copying paused. Existing positions may remain or close according to CopyFactory settings.");
      await refresh();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not pause this subscription.",
      );
    } finally {
      setBusy("");
    }
  };

  if (checkingSession) {
    return <p role="status" className="muted">Checking your sign-in…</p>;
  }

  if (!isSignedIn) {
    return (
      <section className={panelClass}>
        <p className="eyebrow">Sign-in required</p>
        <h2 className="display my-2 text-3xl">Connect to copy trading</h2>
        <p className="muted mb-4">Sign in with your PIPNOBLE account to manage MetaTrader connections.</p>
        <a className="btn btn-gold inline-flex" href="/#/auth/login">Sign in</a>
      </section>
    );
  }

  const availableAccounts = accounts.filter((account) =>
    isAdmin
      ? account.role === "PROVIDER" && account.status === "connected"
      : account.role === "SUBSCRIBER" && account.status === "connected",
  );
  const availableStrategies = strategies.filter((strategy) => strategy.status === "published");

  return (
    <div className="grid gap-5">
      <header>
        <p className="eyebrow">{isAdmin ? "ADMIN / MASTER TRADER" : "MEMBER / FOLLOWER"}</p>
        <h1 className="display mt-2 text-4xl sm:text-5xl">Copy trading</h1>
        <p className="muted mt-3 max-w-3xl">
          {isAdmin
            ? "Connect the master account, publish its strategy, then place trades from the broker's MetaTrader terminal. CopyFactory distributes eligible provider trades; this dashboard does not send orders."
            : "Connect a follower account, choose an administrator-published strategy, and select a copy multiplier."}
        </p>
      </header>

      {error && <p role="alert" className="panel border-loss p-4 text-loss">{error}</p>}
      {notice && <p role="status" className="panel border-gold p-4 text-gold">{notice}</p>}
      {loading && <p role="status" className="muted">Loading copy-trading data…</p>}

      <section className={panelClass}>
        <h2 className="display mb-2 text-2xl">{isAdmin ? "Connect master account" : "Connect follower account"}</h2>
        <p className="muted mb-4">Your broker password is sent to the secured backend for account setup and is never stored by this app.</p>
        <p role="note" className="mb-2 text-gold">Only MT4 and MT5 Hedging accounts are supported (MT5 Netting accounts will fail).</p>
        <p role="note" className="muted mb-4">Followers must enter their Master (Trading) Password—Investor passwords cannot execute copied trades.</p>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={connectAccount}>
          <label className="grid gap-2">Account name<input className="field" name="accountName" maxLength={100} required /></label>
          <label className="grid gap-2">Login<input className="field" name="login" autoComplete="username" required /></label>
          <label className="grid gap-2">Master password<input className="field" name="password" type="password" autoComplete="off" required /></label>
          <label className="grid gap-2">Broker server<input className="field" name="server" required /></label>
          <label className="grid gap-2">Platform<select className="field" name="platform" defaultValue="mt5"><option value="mt4">MT4</option><option value="mt5">MT5</option></select></label>
          <div className="flex items-end">
            <button className="btn btn-gold" type="submit" disabled={busy === "connect"}>
              {busy === "connect" ? "Connecting to broker…" : "Connect account"}
            </button>
          </div>
        </form>
        {busy === "connect" && <p role="status" className="muted mt-3">Connection can take 10–30 seconds; please keep this page open.</p>}
      </section>

      <section className={panelClass}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="display text-2xl">Trading accounts</h2>
          <button className="btn" type="button" onClick={() => void refresh()} disabled={loading}>Refresh</button>
        </div>
        {accounts.length ? (
          <div className="overflow-x-auto">
            <table>
              <thead><tr><th>Account</th><th>Login</th><th>Broker server</th><th>Platform</th><th>Role</th><th>Status</th></tr></thead>
              <tbody>{accounts.map((account) => (
                <tr key={account.id}>
                  <td>{account.accountName}</td><td>{account.login}</td><td>{account.server}</td>
                  <td>{account.platform.toUpperCase()}</td>
                  <td>{account.role === "PROVIDER" ? "Master" : "Follower"}</td>
                  <td>{account.status}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="muted">No accounts connected yet.</p>}
      </section>

      {isAdmin ? (
        <section className={panelClass}>
          <h2 className="display mb-2 text-2xl">Publish a master strategy</h2>
          <p className="muted mb-4">Only connected admin provider accounts can publish a strategy.</p>
          <form className="grid gap-3" onSubmit={createStrategy}>
            <label className="grid gap-2">Provider account
              <select className="field" name="providerAccountId" required defaultValue="">
                <option value="" disabled>Select connected provider</option>
                {availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.accountName} · {account.platform.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="grid gap-2">Strategy name<input className="field" name="strategyName" maxLength={100} required /></label>
            <label className="grid gap-2">Description<textarea className="field min-h-24" name="description" maxLength={2000} required /></label>
            <div><button className="btn btn-gold" type="submit" disabled={busy === "strategy" || !availableAccounts.length}>{busy === "strategy" ? "Publishing…" : "Create and publish strategy"}</button></div>
          </form>
        </section>
      ) : (
        <section className={panelClass}>
          <h2 className="display mb-2 text-2xl">Start copying</h2>
          <p className="muted mb-4">Copying can result in losses. A multiplier above 1x increases copied trade size relative to the strategy setting.</p>
          {!availableAccounts.length && <p className="muted mb-3">Connect a follower account before subscribing.</p>}
          {!availableStrategies.length && <p className="muted mb-3">No administrator strategies are currently published.</p>}
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={startCopying}>
            <label className="grid gap-2">Follower account
              <select className="field" name="subscriberAccountId" required defaultValue="">
                <option value="" disabled>Select connected follower</option>
                {availableAccounts.map((account) => <option key={account.id} value={account.id}>{account.accountName} · {account.platform.toUpperCase()}</option>)}
              </select>
            </label>
            <label className="grid gap-2">Strategy
              <select className="field" name="strategyId" required defaultValue="">
                <option value="" disabled>Select strategy</option>
                {availableStrategies.map((strategy) => <option key={strategy.id} value={strategy.id}>{strategy.name}</option>)}
              </select>
            </label>
            <label className="grid gap-2">Risk multiplier
              <select className="field" name="multiplier" defaultValue="1">
                <option value="0.5">0.5x</option><option value="1">1x</option><option value="2">2x</option>
              </select>
            </label>
            <div className="sm:col-span-3">
              <button className="btn btn-gold" type="submit" disabled={busy === "subscribe" || !availableAccounts.length || !availableStrategies.length}>
                {busy === "subscribe" ? "Starting copy…" : "Start copying"}
              </button>
            </div>
          </form>
        </section>
      )}

      {!isAdmin && (
        <section className={panelClass}>
          <h2 className="display mb-3 text-2xl">Your subscriptions</h2>
          {subscriptions.length ? (
            <div className="overflow-x-auto">
              <table>
                <thead><tr><th>Strategy</th><th>Follower account</th><th>Multiplier</th><th>Status</th><th>Control</th></tr></thead>
                <tbody>{subscriptions.map((subscription) => (
                  <tr key={subscription.id}>
                    <td>{subscription.strategies.name}</td>
                    <td>{subscription.trading_accounts.account_name}</td>
                    <td>{subscription.multiplier}x</td>
                    <td>{subscription.is_active ? "Copying" : "Paused"}</td>
                    <td>{subscription.is_active
                      ? <button className="btn" type="button" disabled={busy === subscription.id} onClick={() => void pauseCopying(subscription)}>{busy === subscription.id ? "Pausing…" : "Pause"}</button>
                      : "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="muted">No copy subscriptions yet.</p>}
        </section>
      )}

      {isAdmin && (
        <section className={panelClass}>
          <h2 className="display mb-3 text-2xl">Published strategies</h2>
          {strategies.length ? (
            <div className="grid gap-3">
              {strategies.map((strategy) => (
                <article className="rounded-md border border-line p-4" key={strategy.id}>
                  <div className="flex flex-wrap justify-between gap-2"><h3 className="text-lg font-semibold">{strategy.name}</h3><span className="badge">{strategy.status}</span></div>
                  <p className="muted mt-2">{strategy.description}</p>
                </article>
              ))}
            </div>
          ) : <p className="muted">No strategies have been created.</p>}
        </section>
      )}

      <p className="muted text-sm">Copy trading is not guaranteed to reproduce provider results. Monitor connected accounts and open positions directly with your broker.</p>
    </div>
  );
}
