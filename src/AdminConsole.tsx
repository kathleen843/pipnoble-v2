import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "./supabase";
import type { Database } from "./supabase.types";
import { CopyTradingPanel } from "./CopyTrading";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type ContentLink = Database["public"]["Tables"]["content_links"]["Row"];
type Pool = Database["public"]["Tables"]["trading_pools"]["Row"];
type Signal = Database["public"]["Tables"]["trading_signals"]["Row"];
type Membership = Database["public"]["Tables"]["memberships"]["Row"];
type Payment = Database["public"]["Tables"]["membership_payments"]["Row"];

const sections = [
  ["overview", "Overview"],
  ["content-links", "Content links"],
  ["pool-management", "Trading pools"],
  ["trading-signals", "Signal moderation"],
  ["copy-trading", "Copy trading"],
  ["users", "Members"],
  ["membership-payments", "Membership payments"],
] as const;

const inputClass = "field";
const buttonClass = "btn";
const primaryClass = "btn btn-gold";
const panelClass = "panel min-w-0 p-4 sm:p-5";
const money = (amount: number, currency = "USD") =>
  amount.toLocaleString("en-US", { style: "currency", currency });
const date = (value: string | null) => (value ? new Date(value).toLocaleString() : "—");
const paymentInvoiceUrl = (value: string | null) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "nowpayments.io" || url.hostname.endsWith(".nowpayments.io"))
      ? url.toString()
      : null;
  } catch {
    return null;
  }
};

function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`${panelClass} ${className}`}>{children}</section>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="muted p-4">{children}</p>;
}

function AdminTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="panel overflow-x-auto">
      <table>
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function SetupRequired() {
  return (
    <Panel>
      <p className="eyebrow">Admin setup required</p>
      <h1 className="display mt-2 text-4xl">Connect the production workspace.</h1>
      <p className="muted mt-3 max-w-2xl">
        The admin console is locked until Supabase is configured. Add the project URL and public
        anon key to the deployment environment, then apply the migration in{" "}
        <code>supabase/migrations</code>. Never add a service-role key to browser configuration.
      </p>
      <p className="mono mt-4 text-sm text-gold">VITE_SUPABASE_URL · VITE_SUPABASE_ANON_KEY</p>
    </Panel>
  );
}

export default function AdminConsole({
  route,
  navigate,
}: {
  route: string;
  navigate: (path: string) => void;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [paymentSearch, setPaymentSearch] = useState("");
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [editingPool, setEditingPool] = useState<Pool | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [links, setLinks] = useState<ContentLink[]>([]);
  const [pools, setPools] = useState<Pool[]>([]);
  const [signals, setSignals] = useState<Signal[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const activeSection = route.split("/")[1] || "overview";
  const memberById = useMemo(
    () => new Map(profiles.map((profile) => [profile.id, profile])),
    [profiles],
  );

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAuthLoading(false);
      return;
    }
    let active = true;
    const verify = async (nextSession: Session | null) => {
      if (!active) return;
      setSession(nextSession);
      setAuthError("");
      setIsAdmin(false);
      if (!nextSession) {
        setAuthLoading(false);
        return;
      }
      setAuthLoading(true);
      const { data, error } = await client
        .from("profiles")
        .select("role")
        .eq("id", nextSession.user.id)
        .maybeSingle();
      if (!active) return;
      if (error) setAuthError(`Could not verify admin access: ${error.message}`);
      else setIsAdmin(data?.role === "admin");
      setAuthLoading(false);
    };
    void client.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAuthError(`Could not restore sign-in: ${error.message}`);
        setAuthLoading(false);
        return;
      }
      return verify(data.session);
    });
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, nextSession) => {
      void verify(nextSession);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!supabase || !isAdmin) return;
    setDataLoading(true);
    setDataError("");
    const results = await Promise.all([
      supabase.from("profiles").select("*").order("created_at", { ascending: false }),
      supabase.from("content_links").select("*").order("created_at", { ascending: false }),
      supabase.from("trading_pools").select("*").order("created_at", { ascending: false }),
      supabase.from("trading_signals").select("*").order("created_at", { ascending: false }),
      supabase.from("memberships").select("*").order("created_at", { ascending: false }),
      supabase.from("membership_payments").select("*").order("created_at", { ascending: false }),
    ]);
    const failed = results.find((result) => result.error)?.error;
    if (failed) {
      setDataError(`Could not load admin records: ${failed.message}`);
    } else {
      setProfiles(results[0].data ?? []);
      setLinks(results[1].data ?? []);
      setPools(results[2].data ?? []);
      setSignals(results[3].data ?? []);
      setMemberships(results[4].data ?? []);
      setPayments(results[5].data ?? []);
    }
    setDataLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    void refresh();
  }, [refresh, reloadKey]);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setSigningIn(true);
    setAuthError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError(error.message);
    setSigningIn(false);
  };

  const signOut = async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setAuthError(`Could not sign out: ${error.message}`);
  };

  const saveContentLink = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session) return;
    setDataError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const url = String(form.get("url") ?? "").trim();
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:")
        throw new Error("Use an http or https link.");
    } catch (error) {
      setDataError(
        error instanceof Error
          ? `Invalid content URL: ${error.message}`
          : "Enter a valid content URL.",
      );
      return;
    }
    const { error } = await supabase.from("content_links").insert({
      content_type: String(form.get("content_type")) as "course" | "bot",
      title: String(form.get("title")).trim(),
      url,
      description: String(form.get("description")).trim(),
      status: String(form.get("status")) as "draft" | "published",
      created_by: session.user.id,
    });
    if (error) setDataError(`Could not add content link: ${error.message}`);
    else {
      formElement.reset();
      setNotice("Content link added.");
      setReloadKey((key) => key + 1);
    }
  };

  const setLinkStatus = async (link: ContentLink, status: ContentLink["status"]) => {
    if (!supabase) return;
    setDataError("");
    const { error } = await supabase.from("content_links").update({ status }).eq("id", link.id);
    if (error) setDataError(`Could not update ${link.title}: ${error.message}`);
    else setReloadKey((key) => key + 1);
  };

  const savePool = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session) return;
    setDataError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const minimum = Number(form.get("minimum"));
    const maximum = Number(form.get("maximum"));
    const capacity = Number(form.get("capacity"));
    if (!(minimum > 0 && maximum >= minimum && capacity >= maximum)) {
      setDataError(
        "Pool limits must satisfy: minimum > 0, maximum ≥ minimum, and capacity ≥ maximum.",
      );
      return;
    }
    const values = {
      name: String(form.get("name")).trim(),
      manager: String(form.get("manager")).trim(),
      markets: String(form.get("markets")).trim(),
      minimum_contribution: minimum,
      maximum_contribution: maximum,
      capacity,
      lock_days: Number(form.get("lock_days")),
      terms: String(form.get("terms")).trim(),
      status: String(form.get("status")) as Pool["status"],
    };
    const { error } = editingPool
      ? await supabase.from("trading_pools").update(values).eq("id", editingPool.id)
      : await supabase.from("trading_pools").insert({ ...values, created_by: session.user.id });
    if (error) setDataError(`Could not save pool: ${error.message}`);
    else {
      formElement.reset();
      setNotice(editingPool ? "Trading pool updated." : "Trading pool created.");
      setEditingPool(null);
      setReloadKey((key) => key + 1);
    }
  };

  const changePoolStatus = async (pool: Pool, status: Pool["status"]) => {
    if (!supabase) return;
    setDataError("");
    const { error } = await supabase.from("trading_pools").update({ status }).eq("id", pool.id);
    if (error) setDataError(`Could not update pool status: ${error.message}`);
    else setReloadKey((key) => key + 1);
  };

  const createSignal = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !session) return;
    setDataError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const side = String(form.get("side")) as "buy" | "sell";
    const entry = Number(form.get("entry"));
    const stopLoss = Number(form.get("stop_loss"));
    const takeProfit = Number(form.get("take_profit"));
    const validLevels =
      side === "buy"
        ? stopLoss < entry && entry < takeProfit
        : takeProfit < entry && entry < stopLoss;
    if (!validLevels) {
      setDataError(
        `For a ${side} signal, levels must be ordered ${side === "buy" ? "stop loss < entry < take profit" : "take profit < entry < stop loss"}.`,
      );
      return;
    }
    const { error } = await supabase.from("trading_signals").insert({
      instrument: String(form.get("instrument")).trim(),
      side,
      entry,
      stop_loss: stopLoss,
      take_profit: takeProfit,
      commentary: String(form.get("commentary")).trim(),
      submitted_by: session.user.id,
      status: "pending",
    });
    if (error) setDataError(`Could not submit signal for moderation: ${error.message}`);
    else {
      formElement.reset();
      setNotice("Signal submitted to the moderation queue.");
      setReloadKey((key) => key + 1);
    }
  };

  const moderateSignal = async (signal: Signal, status: "published" | "rejected") => {
    if (!supabase || !session) return;
    setDataError("");
    const { error } = await supabase
      .from("trading_signals")
      .update({
        status,
        moderated_by: session.user.id,
        moderated_at: new Date().toISOString(),
      })
      .eq("id", signal.id);
    if (error) setDataError(`Could not moderate signal: ${error.message}`);
    else {
      setNotice(`Signal ${status}.`);
      setReloadKey((key) => key + 1);
    }
  };

  if (!supabaseConfigured || !supabase) return <SetupRequired />;
  if (authLoading)
    return (
      <Panel>
        <p role="status" className="muted">
          Checking administrator access…
        </p>
      </Panel>
    );
  if (!session)
    return (
      <Panel className="max-w-xl">
        <p className="eyebrow">Secure administrator sign-in</p>
        <h1 className="display mt-2 text-4xl">Admin console</h1>
        <p className="muted my-4">
          Sign in with an administrator account. Admin access is assigned in Supabase and cannot be
          granted from this page.
        </p>
        <form className="grid gap-3" onSubmit={signIn}>
          <label className="grid gap-1.5">
            Email
            <input
              className={inputClass}
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="grid gap-1.5">
            Password
            <input
              className={inputClass}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {authError && (
            <p role="alert" className="text-loss">
              {authError}
            </p>
          )}
          <button className={primaryClass} disabled={signingIn}>
            {signingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </Panel>
    );
  if (authError || !isAdmin)
    return (
      <Panel className="max-w-xl">
        <p className="eyebrow">Restricted area</p>
        <h1 className="display mt-2 text-4xl">
          {authError ? "Access check failed." : "Administrator access required."}
        </h1>
        <p role={authError ? "alert" : undefined} className="muted my-4">
          {authError ||
            `Signed in as ${session.user.email ?? "a member"}, but this account does not have the admin role.`}
        </p>
        <button className={buttonClass} onClick={() => void signOut()}>
          Sign out
        </button>
      </Panel>
    );

  const pageTitle = sections.find(([key]) => key === activeSection)?.[1] ?? "Overview";
  const memberCount = profiles.filter((profile) => profile.role === "member").length;
  const activeMemberships = memberships.filter(
    (membership) => membership.status === "active",
  ).length;
  const pendingSignals = signals.filter((signal) => signal.status === "pending").length;
  const paidCount = payments.filter(
    (payment) =>
      payment.status === "finished" ||
      (payment.provider !== "NOWPayments" && payment.status === "confirmed"),
  ).length;
  const visibleMembers = profiles.filter(
    (profile) =>
      profile.role === "member" &&
      `${profile.full_name} ${profile.email}`
        .toLowerCase()
        .includes(memberSearch.trim().toLowerCase()),
  );
  const visiblePayments = payments.filter((payment) => {
    const profile = memberById.get(payment.user_id);
    return `${profile?.full_name ?? ""} ${profile?.email ?? ""} ${payment.plan_name} ${payment.provider} ${payment.provider_reference} ${payment.invoice_id ?? ""} ${payment.provider_payment_id ?? ""} ${payment.pay_currency ?? ""} ${payment.status}`
      .toLowerCase()
      .includes(paymentSearch.trim().toLowerCase());
  });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Administration / Production data</p>
          <h1 className="display mt-2 text-4xl sm:text-5xl">{pageTitle}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className={buttonClass}
            onClick={() => setReloadKey((key) => key + 1)}
            disabled={dataLoading}
          >
            {dataLoading ? "Refreshing…" : "Refresh data"}
          </button>
          <button className={buttonClass} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
        {sections.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-current={activeSection === key ? "page" : undefined}
            className={`${buttonClass} ${activeSection === key ? "selected" : ""}`}
            onClick={() => navigate(`admin/${key}`)}
          >
            {label}
          </button>
        ))}
      </nav>
      {dataError && (
        <p role="alert" className="panel border-loss p-4 text-loss">
          {dataError}
          <button className="ml-3 underline" onClick={() => setDataError("")}>
            Dismiss
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="panel border-gold p-4 text-gold">
          {notice}
          <button className="ml-3 underline" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </p>
      )}
      {dataLoading && (
        <p role="status" className="muted">
          Loading protected records…
        </p>
      )}
      {activeSection === "overview" && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Members", memberCount],
            ["Active memberships", activeMemberships],
            ["Payments recorded", payments.length],
            ["Signals awaiting review", pendingSignals],
          ].map(([label, value]) => (
            <Panel key={label}>
              <p className="muted">{label}</p>
              <p className="mono mt-2 text-2xl text-gold">{value}</p>
            </Panel>
          ))}
          <Panel className="sm:col-span-2 xl:col-span-4">
            <h2 className="text-xl">Admin workspace</h2>
            <p className="muted mt-2">
              Manage course and bot links, pool listings and signal publication. Member and payment
              records are read-only here; payment records must be written by a verified server-side
              provider webhook.
            </p>
          </Panel>
        </div>
      )}
      {activeSection === "copy-trading" && <CopyTradingPanel isAdmin />}
      {activeSection === "content-links" && (
        <div className="grid gap-5">
          <Panel>
            <h2 className="text-xl">Add a course or bot link</h2>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => void saveContentLink(event)}
            >
              <label className="grid gap-1.5">
                Content type
                <select className={inputClass} name="content_type">
                  <option value="course">Course</option>
                  <option value="bot">Trading bot</option>
                </select>
              </label>
              <label className="grid gap-1.5">
                Title
                <input className={inputClass} name="title" required maxLength={120} />
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                Content URL
                <input
                  className={inputClass}
                  name="url"
                  type="url"
                  required
                  placeholder="https://…"
                />
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                Description
                <textarea
                  className={`${inputClass} min-h-20`}
                  name="description"
                  maxLength={1000}
                />
              </label>
              <label className="grid gap-1.5">
                Visibility
                <select className={inputClass} name="status">
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </label>
              <div className="flex items-end">
                <button className={primaryClass}>Add link</button>
              </div>
            </form>
          </Panel>
          {links.length ? (
            <AdminTable headers={["Type", "Title", "URL", "Status", "Added", "Actions"]}>
              {links.map((link) => (
                <tr key={link.id}>
                  <td className="capitalize">{link.content_type}</td>
                  <td>{link.title}</td>
                  <td>
                    <a className="link" href={link.url} target="_blank" rel="noreferrer">
                      {link.url}
                    </a>
                  </td>
                  <td>
                    <span className="badge">{link.status}</span>
                  </td>
                  <td>{date(link.created_at)}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {link.status !== "published" && (
                        <button
                          className={buttonClass}
                          onClick={() => void setLinkStatus(link, "published")}
                        >
                          Publish
                        </button>
                      )}
                      {link.status !== "archived" && (
                        <button
                          className={buttonClass}
                          onClick={() => void setLinkStatus(link, "archived")}
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </AdminTable>
          ) : (
            <Panel>
              <Empty>No course or bot links have been added.</Empty>
            </Panel>
          )}
        </div>
      )}
      {activeSection === "pool-management" && (
        <div className="grid gap-5">
          <Panel>
            <h2 className="text-xl">
              {editingPool ? `Edit ${editingPool.name}` : "Create a trading pool"}
            </h2>
            <form
              key={editingPool?.id ?? "new-pool"}
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => void savePool(event)}
            >
              <label className="grid gap-1.5">
                Pool name
                <input
                  className={inputClass}
                  name="name"
                  required
                  maxLength={120}
                  defaultValue={editingPool?.name}
                />
              </label>
              <label className="grid gap-1.5">
                Manager
                <input
                  className={inputClass}
                  name="manager"
                  required
                  maxLength={120}
                  defaultValue={editingPool?.manager}
                />
              </label>
              <label className="grid gap-1.5">
                Markets
                <input
                  className={inputClass}
                  name="markets"
                  required
                  placeholder="Forex, Gold"
                  defaultValue={editingPool?.markets}
                />
              </label>
              <label className="grid gap-1.5">
                Lock-up (days)
                <input
                  className={inputClass}
                  name="lock_days"
                  type="number"
                  min="0"
                  step="1"
                  defaultValue={editingPool?.lock_days ?? 0}
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Minimum contribution (USD)
                <input
                  className={inputClass}
                  name="minimum"
                  type="number"
                  min=".01"
                  step=".01"
                  defaultValue={editingPool?.minimum_contribution}
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Maximum contribution (USD)
                <input
                  className={inputClass}
                  name="maximum"
                  type="number"
                  min=".01"
                  step=".01"
                  defaultValue={editingPool?.maximum_contribution}
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Capacity (USD)
                <input
                  className={inputClass}
                  name="capacity"
                  type="number"
                  min=".01"
                  step=".01"
                  defaultValue={editingPool?.capacity}
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Initial status
                <select
                  className={inputClass}
                  name="status"
                  defaultValue={editingPool?.status ?? "draft"}
                >
                  {["draft", "open", "paused", "closed"].map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 sm:col-span-2">
                Terms
                <textarea
                  className={`${inputClass} min-h-20`}
                  name="terms"
                  maxLength={5000}
                  defaultValue={editingPool?.terms}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button className={primaryClass}>
                  {editingPool ? "Save changes" : "Create pool"}
                </button>
                {editingPool && (
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => setEditingPool(null)}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </Panel>
          {pools.length ? (
            <AdminTable
              headers={["Pool", "Manager", "Min / max", "Capacity", "Lock-up", "Status", "Actions"]}
            >
              {pools.map((pool) => (
                <tr key={pool.id}>
                  <td>
                    {pool.name}
                    <span className="muted block">{pool.markets}</span>
                  </td>
                  <td>{pool.manager}</td>
                  <td>
                    {money(pool.minimum_contribution)} / {money(pool.maximum_contribution)}
                  </td>
                  <td>{money(pool.capacity)}</td>
                  <td>{pool.lock_days} days</td>
                  <td>
                    <select
                      className={inputClass}
                      aria-label={`Set ${pool.name} status`}
                      value={pool.status}
                      onChange={(event) =>
                        void changePoolStatus(pool, event.target.value as Pool["status"])
                      }
                    >
                      {["draft", "open", "paused", "closed"].map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button className={buttonClass} onClick={() => setEditingPool(pool)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </AdminTable>
          ) : (
            <Panel>
              <Empty>No pools have been created.</Empty>
            </Panel>
          )}
          <p className="muted">
            Opening a pool here only changes its listing status. Real contributions require
            separately approved legal terms, eligibility and payment operations.
          </p>
        </div>
      )}
      {activeSection === "trading-signals" && (
        <div className="grid gap-5">
          <Panel>
            <h2 className="text-xl">Submit a signal for review</h2>
            <form
              className="mt-4 grid gap-3 sm:grid-cols-2"
              onSubmit={(event) => void createSignal(event)}
            >
              <label className="grid gap-1.5">
                Instrument
                <input
                  className={inputClass}
                  name="instrument"
                  required
                  maxLength={30}
                  placeholder="EUR/USD"
                />
              </label>
              <label className="grid gap-1.5">
                Side
                <select className={inputClass} name="side">
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </select>
              </label>
              <label className="grid gap-1.5">
                Entry
                <input
                  className={inputClass}
                  name="entry"
                  type="number"
                  min="0.00000001"
                  step="any"
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Stop loss
                <input
                  className={inputClass}
                  name="stop_loss"
                  type="number"
                  min="0.00000001"
                  step="any"
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Take profit
                <input
                  className={inputClass}
                  name="take_profit"
                  type="number"
                  min="0.00000001"
                  step="any"
                  required
                />
              </label>
              <label className="grid gap-1.5">
                Commentary
                <textarea className={`${inputClass} min-h-12`} name="commentary" maxLength={2000} />
              </label>
              <div>
                <button className={primaryClass}>Submit for moderation</button>
              </div>
            </form>
          </Panel>
          <p className="muted">
            Only published signals are visible on the public site. Review accuracy and required
            disclosures before publishing.
          </p>
          {signals.length ? (
            <AdminTable
              headers={[
                "Instrument",
                "Side",
                "Entry",
                "Stop",
                "Target",
                "Submitted",
                "Status",
                "Moderation",
              ]}
            >
              {signals.map((signal) => (
                <tr key={signal.id}>
                  <td>{signal.instrument}</td>
                  <td className="uppercase">{signal.side}</td>
                  <td className="mono">{signal.entry}</td>
                  <td className="mono">{signal.stop_loss}</td>
                  <td className="mono">{signal.take_profit}</td>
                  <td>{date(signal.created_at)}</td>
                  <td>
                    <span className="badge">{signal.status}</span>
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {signal.status !== "published" && (
                        <button
                          className={buttonClass}
                          onClick={() => void moderateSignal(signal, "published")}
                        >
                          Publish
                        </button>
                      )}
                      {signal.status !== "rejected" && (
                        <button
                          className={buttonClass}
                          onClick={() => void moderateSignal(signal, "rejected")}
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </AdminTable>
          ) : (
            <Panel>
              <Empty>There are no signals to review.</Empty>
            </Panel>
          )}
        </div>
      )}
      {activeSection === "users" && (
        <div className="grid gap-4">
          <Panel>
            <p className="muted">
              {profiles.length} registered accounts · {memberCount} members
            </p>
          </Panel>
          <label className="grid max-w-md gap-1.5">
            Search members
            <input
              className={inputClass}
              type="search"
              value={memberSearch}
              onChange={(event) => setMemberSearch(event.target.value)}
              placeholder="Name or email"
            />
          </label>
          {visibleMembers.length ? (
            <AdminTable headers={["Member", "Email", "Joined", "Memberships"]}>
              {visibleMembers.map((profile) => (
                <tr key={profile.id}>
                  <td>{profile.full_name || "—"}</td>
                  <td>{profile.email}</td>
                  <td>{date(profile.created_at)}</td>
                  <td>
                    {memberships
                      .filter((membership) => membership.user_id === profile.id)
                      .map((membership) => `${membership.plan_name} · ${membership.status}`)
                      .join(", ") || "None"}
                  </td>
                </tr>
              ))}
            </AdminTable>
          ) : (
            <Panel>
              <Empty>
                {profiles.length
                  ? "No members match this search."
                  : "No member accounts are available."}
              </Empty>
            </Panel>
          )}
        </div>
      )}
      {activeSection === "membership-payments" && (
        <div className="grid gap-4">
          <Panel>
            <p className="muted">
              {paidCount} completed payments · {payments.length} total records
            </p>
          </Panel>
          <label className="grid max-w-md gap-1.5">
            Search payments
            <input
              className={inputClass}
              type="search"
              value={paymentSearch}
              onChange={(event) => setPaymentSearch(event.target.value)}
              placeholder="Member, plan, provider, or payment reference"
            />
          </label>
          {visiblePayments.length ? (
            <AdminTable
              headers={[
                "Member",
                "Email",
                "Package",
                "Provider",
                "Order / invoice ID",
                "Provider payment ID",
                "Price",
                "Crypto received",
                "Status",
                "Invoice",
                "Created / updated",
              ]}
            >
              {visiblePayments.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    {memberById.get(payment.user_id)?.full_name || payment.user_id.slice(0, 8)}
                  </td>
                  <td>{memberById.get(payment.user_id)?.email || "—"}</td>
                  <td>{payment.plan_name}</td>
                  <td>{payment.provider}</td>
                  <td className="mono">
                    {payment.provider_reference}
                    <span className="muted block">Invoice: {payment.invoice_id || "—"}</span>
                  </td>
                  <td className="mono">{payment.provider_payment_id || "—"}</td>
                  <td className="mono">{money(Number(payment.amount), payment.currency)}</td>
                  <td className="mono">
                    {payment.pay_amount !== null && payment.pay_currency
                      ? `${payment.pay_amount} ${payment.pay_currency.toUpperCase()}`
                      : "—"}
                  </td>
                  <td>
                    <span className="badge">{payment.status}</span>
                  </td>
                  <td>
                    {paymentInvoiceUrl(payment.invoice_url) ? (
                      <a
                        className="link"
                        href={paymentInvoiceUrl(payment.invoice_url) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open invoice ↗
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    {date(payment.created_at)}
                    <span className="muted block">Updated {date(payment.updated_at)}</span>
                  </td>
                </tr>
              ))}
            </AdminTable>
          ) : (
            <Panel>
              <Empty>
                {payments.length
                  ? "No payments match this search."
                  : "No payment records have been received. Payments appear only after a trusted provider webhook records them."}
              </Empty>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
