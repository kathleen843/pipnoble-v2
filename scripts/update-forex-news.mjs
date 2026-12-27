import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const userAgent =
  "PIPNOBLE Forex News Aggregator/1.0 (+https://github.com/kathleen843/pipnoble-v2)";
const sources = [
  {
    name: "Federal Reserve",
    url: "https://www.federalreserve.gov/feeds/press_all.xml",
    type: "rss",
  },
  {
    name: "European Central Bank",
    url: "https://www.ecb.europa.eu/rss/press.html",
    type: "rss",
  },
  {
    name: "U.S. Bureau of Labor Statistics",
    url: "https://www.bls.gov/feed/bls_latest.rss",
    type: "rss",
  },
  { name: "GDELT", url: buildGdeltUrl(), type: "gdelt" },
];

const catalystPattern =
  /\b(?:USD|EUR|GBP|JPY|KES|AUD|CAD|CHF|fed(?:eral reserve)?|FOMC|ECB|BoE|BoJ|CBK|CPI|NFP|nonfarm payrolls?|GDP|PMI|inflation|interest rates?|yields?|DXY|forex|foreign exchange|currencies|currency|shilling|central banks?)\b/i;
const currencyPatterns = [
  ["USD", /\b(?:USD|U\.?S\.? dollar|American dollar|greenback|Fed|Federal Reserve|FOMC|U\.?S\.? CPI|U\.?S\.? GDP|NFP|nonfarm payrolls?)\b/i],
  ["EUR", /\b(?:EUR|euro|ECB|European Central Bank)\b/i],
  ["GBP", /\b(?:GBP|pound sterling|British pound|BoE|Bank of England)\b/i],
  ["JPY", /\b(?:JPY|yen|BoJ|Bank of Japan)\b/i],
  ["KES", /\b(?:KES|Kenya|Kenyan|shilling|CBK|Central Bank of Kenya)\b/i],
  ["AUD", /\b(?:AUD|Australian dollar|Aussie)\b/i],
  ["CAD", /\b(?:CAD|Canadian dollar|BoC|Bank of Canada)\b/i],
  ["CHF", /\b(?:CHF|Swiss franc|SNB|Swiss National Bank)\b/i],
];
const centralBankPattern =
  /\b(?:Fed(?:eral Reserve)?|FOMC|ECB|European Central Bank|BoE|Bank of England|BoJ|Bank of Japan|CBK|Central Bank of Kenya|BoC|Bank of Canada|SNB|central bank)\b/i;
const macroPattern =
  /\b(?:CPI|NFP|nonfarm payrolls?|GDP|PMI|inflation|employment|unemployment|retail sales|industrial production)\b/i;
const ratesPattern = /\b(?:interest rates?|yields?|rate decision|rate cut|rate hike|monetary policy)\b/i;

function buildGdeltUrl() {
  const url = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  url.searchParams.set(
    "query",
    '(forex OR "foreign exchange" OR currency OR currencies OR USD OR EUR OR GBP OR JPY OR KES OR AUD OR CAD OR CHF OR Fed OR FOMC OR ECB OR BoE OR BoJ OR CBK OR CPI OR NFP OR GDP OR PMI OR inflation OR "interest rate" OR yield OR DXY OR shilling) sourcelang:english',
  );
  url.searchParams.set("mode", "ArtList");
  url.searchParams.set("format", "json");
  url.searchParams.set("maxrecords", "250");
  url.searchParams.set("sort", "DateDesc");
  url.searchParams.set("timespan", "24h");
  return url.toString();
}

function decodeXml(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(/&#(\d+);/g, (_match, code) =>
      String.fromCodePoint(Number.parseInt(code, 10)),
    )
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readElement(block, tagNames) {
  for (const tagName of tagNames) {
    const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = block.match(
      new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}\\s*>`, "i"),
    );
    if (match) return decodeXml(match[1]);
  }
  return "";
}

function readLink(block, feedUrl) {
  const href = block.match(
    /<link\b[^>]*\bhref=(?:"([^"]+)"|'([^']+)')[^>]*\/?>/i,
  );
  const text = readElement(block, ["link"]);
  const rawUrl = href?.[1] ?? href?.[2] ?? text;
  if (!rawUrl) return "";
  try {
    const url = new URL(rawUrl, feedUrl);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return "";
  }
}

function parseDate(value) {
  if (!value) return null;
  const gdelt = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  const normalized = gdelt
    ? `${gdelt[1]}-${gdelt[2]}-${gdelt[3]}T${gdelt[4]}:${gdelt[5]}:${gdelt[6]}Z`
    : value;
  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function tagTitle(title) {
  const tags = currencyPatterns
    .filter(([, pattern]) => pattern.test(title))
    .map(([tag]) => tag);
  if (tags.includes("USD") && tags.includes("KES")) tags.push("USD/KES");
  if (centralBankPattern.test(title)) tags.push("CENTRAL BANK");
  if (macroPattern.test(title)) tags.push("MACRO");
  if (ratesPattern.test(title)) tags.push("RATES");
  if (/\b(?:DXY|dollar index)\b/i.test(title)) tags.push("DXY");
  return [...new Set(tags)];
}

function articleFrom(source, titleValue, urlValue, dateValue) {
  const title = titleValue.replace(/\s+/g, " ").trim();
  if (!title || title.length > 300 || !catalystPattern.test(title)) return null;

  let url;
  try {
    url = new URL(urlValue);
    if (!["http:", "https:"].includes(url.protocol)) return null;
  } catch {
    return null;
  }

  return {
    title,
    url: url.toString(),
    source,
    publishedAt: parseDate(dateValue),
    tags: tagTitle(title),
  };
}

function parseFeed(xml, source, feedUrl) {
  const blocks = [...xml.matchAll(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)\s*>/gi)];
  return blocks
    .map(([block]) =>
      articleFrom(
        source,
        readElement(block, ["title"]),
        readLink(block, feedUrl),
        readElement(block, ["pubDate", "published", "updated", "dc:date", "date"]),
      ),
    )
    .filter(Boolean);
}

function parseGdelt(payload) {
  if (!Array.isArray(payload?.articles)) {
    throw new Error("GDELT returned an invalid article list.");
  }
  return payload.articles
    .map((item) =>
      articleFrom(
        typeof item?.domain === "string" ? item.domain : "GDELT",
        typeof item?.title === "string" ? item.title : "",
        typeof item?.url === "string" ? item.url : "",
        typeof item?.seendate === "string" ? item.seendate : "",
      ),
    )
    .filter(Boolean);
}

async function fetchSource(source) {
  const response = await fetch(source.url, {
    headers: {
      "User-Agent": userAgent,
      Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, application/json",
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (source.type === "gdelt") {
    const body = await response.text();
    let payload;
    try {
      payload = JSON.parse(body);
    } catch {
      throw new Error(`expected JSON; received "${body.slice(0, 160).replace(/\s+/g, " ")}"`);
    }
    return parseGdelt(payload);
  }
  return parseFeed(await response.text(), source.name, source.url);
}

function normalizedTitle(title) {
  return title
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
}

function deduplicate(articles) {
  const seenUrls = new Set();
  const seenTitles = new Set();
  return articles.filter((article) => {
    const title = normalizedTitle(article.title);
    const url = article.url.toLowerCase();
    if (seenUrls.has(url) || seenTitles.has(title)) return false;
    seenUrls.add(url);
    seenTitles.add(title);
    return true;
  });
}

async function main() {
  const results = await Promise.allSettled(sources.map(fetchSource));
  const articles = [];
  let successfulSources = 0;
  results.forEach((result, index) => {
    const source = sources[index];
    if (result.status === "rejected") {
      console.warn(`${source.name} feed unavailable: ${result.reason?.message ?? "request failed"}`);
      return;
    }
    successfulSources += 1;
    articles.push(...result.value);
    console.log(`${source.name}: parsed ${result.value.length} relevant headlines`);
  });

  if (successfulSources === 0) {
    throw new Error("Every configured news source failed; existing JSON was not changed.");
  }

  const outputPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    "../public/forex-news.json",
  );
  const output = {
    updatedAt: new Date().toISOString(),
    articles: deduplicate(articles)
      .sort((a, b) => {
        const aTime = a.publishedAt ? Date.parse(a.publishedAt) : 0;
        const bTime = b.publishedAt ? Date.parse(b.publishedAt) : 0;
        return bTime - aTime;
      })
      .slice(0, 30),
  };

  await mkdir(dirname(outputPath), { recursive: true });
  const tempPath = `${outputPath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  await rename(tempPath, outputPath);
  console.log(`Wrote ${output.articles.length} forex headlines to public/forex-news.json`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Forex news update failed.");
  process.exitCode = 1;
});
