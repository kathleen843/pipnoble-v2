import type { ReactNode } from "react";

type PublishedContentLink = {
  id: string;
  content_type: "course" | "bot";
  title: string;
  url: string;
  description: string;
};

type PublishedPool = {
  id: string;
  name: string;
  manager: string;
  markets: string;
  minimum_contribution: number;
  maximum_contribution: number;
  lock_days: number;
  terms: string;
};

type Props = {
  route: string;
  go: (path: string) => void;
  title: (label: string, title: string, description?: string) => ReactNode;
  databaseConfigured: boolean;
  contentLinks: PublishedContentLink[];
  contentLinksError: string;
  contentLinksLoading: boolean;
  livePools: PublishedPool[];
  poolsError: string;
  poolsLoading: boolean;
};

const panel = "panel p-4 sm:p-5";
const grid = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3";

export const isTradingFeature = (route: string) =>
  /^member\/(trading-bots|my-bots|pooled-trading|my-investments)(\/|$)/.test(route);

function safeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function EmptyState({ children }: { children: ReactNode }) {
  return <p className={`${panel} muted`}>{children}</p>;
}

export function TradingFeatures({
  route,
  go,
  title,
  databaseConfigured,
  contentLinks,
  contentLinksError,
  contentLinksLoading,
  livePools,
  poolsError,
  poolsLoading,
}: Props) {
  const [, section, sub, id] = route.split("/");

  if (section === "trading-bots") {
    const bots = contentLinks.filter((link) => link.content_type === "bot");
    const selected = bots.find((bot) => bot.id === id);
    return (
      <>
        {title(
          "PUBLISHED RESOURCES",
          selected ? selected.title : "Trading bot resources",
          "Only administrator-published resources are listed. No unverified prices, performance figures, or purchase actions are shown.",
        )}
        {contentLinksError && <p role="alert" className="mb-4 text-loss">{contentLinksError}</p>}
        {contentLinksLoading ? (
          <p role="status" className="muted">Loading published bot resources…</p>
        ) : selected ? (
          <article className={panel}>
            <p className="muted mb-4">{selected.description}</p>
            {safeHttpUrl(selected.url) ? (
              <a className="btn inline-flex" href={safeHttpUrl(selected.url)!} target="_blank" rel="noopener noreferrer">
                Open publisher resource ↗
              </a>
            ) : (
              <p role="alert" className="text-loss">This resource has an invalid web address.</p>
            )}
          </article>
        ) : bots.length ? (
          <div className={grid}>
            {bots.map((bot) => (
              <article className={`${panel} grid content-start gap-3`} key={bot.id}>
                <h2 className="text-xl">{bot.title}</h2>
                <p className="muted">{bot.description}</p>
                {safeHttpUrl(bot.url) ? (
                  <a className="btn inline-flex justify-self-start" href={safeHttpUrl(bot.url)!} target="_blank" rel="noopener noreferrer">
                    Open publisher resource ↗
                  </a>
                ) : (
                  <p role="alert" className="text-loss">This resource has an invalid web address.</p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <EmptyState>
            {databaseConfigured
              ? "No bot resources have been published."
              : "Published bot resources are unavailable because the content database is not configured."}
          </EmptyState>
        )}
      </>
    );
  }

  if (section === "my-bots") {
    return (
      <>
        {title(
          "BOT LIBRARY",
          "My Bots",
          "Your licensed bot downloads will appear here when a verified purchase and delivery service is connected.",
        )}
        <EmptyState>No purchase or download records are available in this workspace.</EmptyState>
        <button className="btn" type="button" onClick={() => go("member/trading-bots")}>
          Browse published resources
        </button>
      </>
    );
  }

  if (section === "pooled-trading") {
    const pool = livePools.find((item) => item.id === id);
    if (sub && pool) {
      return (
        <>
          {title("PUBLISHED POOL", pool.name, pool.terms)}
          <dl className={`${panel} grid gap-4 sm:grid-cols-2`}>
            <div><dt className="muted">Manager</dt><dd>{pool.manager}</dd></div>
            <div><dt className="muted">Markets</dt><dd>{pool.markets}</dd></div>
            <div><dt className="muted">Minimum contribution</dt><dd>{pool.minimum_contribution.toLocaleString("en-US", { style: "currency", currency: "USD" })}</dd></div>
            <div><dt className="muted">Maximum contribution</dt><dd>{pool.maximum_contribution.toLocaleString("en-US", { style: "currency", currency: "USD" })}</dd></div>
            <div><dt className="muted">Lock-up</dt><dd>{pool.lock_days} days</dd></div>
            <div className="sm:col-span-2"><dt className="muted">Terms</dt><dd className="mt-1">{pool.terms}</dd></div>
          </dl>
          <p className="muted mt-4">Online investment enrollment, valuation, and payment processing are not connected. No contributions can be made here.</p>
          <button className="btn mt-4" type="button" onClick={() => go("member/pooled-trading")}>Back to published pools</button>
        </>
      );
    }

    return (
      <>
        {title(
          "PUBLISHED POOLS",
          "Pooled trading",
          "This list contains only open pools published in the production database. Investment enrollment is unavailable until its legal, valuation, and payment workflows are connected.",
        )}
        {poolsError && <p role="alert" className="mb-4 text-loss">{poolsError}</p>}
        {poolsLoading ? (
          <p role="status" className="muted">Loading published pools…</p>
        ) : livePools.length ? (
          <div className={grid}>
            {livePools.map((pool) => (
              <article className={`${panel} grid content-start gap-3`} key={pool.id}>
                <p className="eyebrow">{pool.markets}</p>
                <h2 className="display text-3xl">{pool.name}</h2>
                <p className="muted">{pool.terms}</p>
                <button className="btn justify-self-start" type="button" onClick={() => go(`member/pooled-trading/details/${pool.id}`)}>
                  View published terms
                </button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState>
            {poolsError
              ? "Published pools could not be loaded."
              : "No open pools are currently published."}
          </EmptyState>
        )}
      </>
    );
  }

  if (section === "my-investments") {
    return (
      <>
        {title(
          "INVESTOR RECORDS",
          "My investments",
          "Balances and performance are displayed only when verified investor records are available.",
        )}
        <EmptyState>
          Investor records are not connected to this workspace. No balances, valuations, returns, or transaction history are being estimated.
        </EmptyState>
      </>
    );
  }

  return <EmptyState>This page is not available.</EmptyState>;
}
