import { useEffect, useState } from "react";

type Article = {
  title: string;
  url: string;
  source: string;
  publishedAt: string | null;
  tags: string[];
};

type Feed = { updatedAt: string; articles: Article[] };

function isArticle(value: unknown): value is Article {
  if (!value || typeof value !== "object") return false;
  const article = value as Record<string, unknown>;
  return (
    typeof article.title === "string" &&
    typeof article.url === "string" &&
    typeof article.source === "string" &&
    (article.publishedAt === null || typeof article.publishedAt === "string") &&
    Array.isArray(article.tags) &&
    article.tags.every((tag) => typeof tag === "string")
  );
}

function formatDate(value: string | null) {
  if (!value) return "Publication time unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Publication time unavailable" : date.toLocaleString();
}

export default function ForexNewsWidget({ limit }: { limit?: number }) {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const cacheKey = Math.floor(Date.now() / 600_000);

    setFeed(null);
    setError("");
    setLoading(true);
    void fetch(`/forex-news.json?v=${cacheKey}`, {
      cache: "no-cache",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Forex news returned HTTP ${response.status}.`);
        return response.json() as Promise<{ updatedAt?: unknown; articles?: unknown }>;
      })
      .then((payload) => {
        if (!active) return;
        if (
          typeof payload.updatedAt !== "string" ||
          !Array.isArray(payload.articles) ||
          !payload.articles.every(isArticle)
        ) {
          throw new Error("Forex news feed has an invalid format.");
        }
        setFeed({ updatedAt: payload.updatedAt, articles: payload.articles });
      })
      .catch((cause) => {
        if (!active || (cause instanceof Error && cause.name === "AbortError")) return;
        setError(cause instanceof Error ? cause.message : "Could not load forex news.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const articles = feed?.articles.slice(0, limit ?? feed.articles.length);
  const updatedAt = feed ? formatDate(feed.updatedAt) : "";

  return (
    <section
      className="grid gap-4"
      aria-labelledby={limit === undefined ? "forex-news-heading" : undefined}
      aria-label={limit !== undefined ? "Latest forex headlines" : undefined}
    >
      {limit === undefined && (
        <header className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <h2 id="forex-news-heading" className="text-xl">
              Forex headlines
            </h2>
            <p className="muted mt-1">Public macro and central-bank releases, updated three times daily.</p>
          </div>
          <p className="muted text-sm">
            Last updated:{" "}
            {loading ? "Loading…" : updatedAt || (error ? "Unavailable" : "Not available")}
          </p>
        </header>
      )}

      {loading && <p role="status" className="muted">Loading forex headlines…</p>}
      {error && <p role="alert" className="panel p-4 text-loss">{error}</p>}

      {!loading && !error && articles?.length === 0 && (
        <p className="panel p-4 muted">No recent forex headlines matched the catalyst filters.</p>
      )}

      {!!articles?.length && (
        <div className="grid gap-3 md:grid-cols-2">
          {articles.map((article) => (
            <article className="panel grid content-start gap-3 p-4" key={`${article.url}:${article.title}`}>
              <a
                className="text-lg font-medium text-(--ivory) hover:text-gold"
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {article.title}
              </a>
              <div className="flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <span className="badge" key={tag}>{tag}</span>
                ))}
              </div>
              <p className="muted text-sm">
                {article.source} · {formatDate(article.publishedAt)}
              </p>
            </article>
          ))}
        </div>
      )}

      {limit !== undefined && feed && (
        <p className="muted text-sm">Last updated: {updatedAt}</p>
      )}
      {limit === undefined && (
        <p className="muted text-sm">
          Headlines: Federal Reserve, ECB, BLS, and{" "}
          <a
            className="underline hover:text-gold"
            href="https://www.gdeltproject.org/"
            target="_blank"
            rel="noopener noreferrer"
          >
            GDELT
          </a>
          . Original publishers are linked above.
        </p>
      )}
    </section>
  );
}
