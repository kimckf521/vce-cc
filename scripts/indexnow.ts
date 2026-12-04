/**
 * Tell IndexNow search engines (Bing, Yandex, Seznam, Naver...) that pages
 * changed, so they recrawl now instead of on their own schedule. Bing feeds
 * Copilot answers, so this also speeds up AI-answer freshness there.
 *
 *   npm run indexnow                          # every URL in the live sitemap
 *   npm run indexnow -- /vce/methods/exams    # only these paths or full URLs
 *
 * Run it after publishing new or changed content (new solutions, a new
 * year's papers). Prefer listing the changed pages: IndexNow is for changes,
 * and resubmitting the whole sitemap every time adds nothing.
 *
 * The key is public by design: search engines verify it by fetching
 * public/<key>.txt from our own domain, which proves we own the site.
 */

const SITE = "https://www.atarhero.com.au";
const HOST = new URL(SITE).host;
const KEY = "a8020bf11e4dbf45d5763c44124d07e9";
const KEY_LOCATION = `${SITE}/${KEY}.txt`;
const ENDPOINT = "https://api.indexnow.org/indexnow";
const MAX_URLS_PER_REQUEST = 10_000; // IndexNow protocol limit

async function locs(url: string): Promise<{ xml: string; locs: string[] }> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const xml = await res.text();
  return { xml, locs: [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()) };
}

// /sitemap.xml is an index of sitemap files (lib/sitemap.ts): read each file.
async function sitemapUrls(): Promise<string[]> {
  const index = await locs(`${SITE}/sitemap.xml`);
  if (!index.xml.includes("<sitemapindex")) return index.locs;
  const files = await Promise.all(index.locs.map(locs));
  return files.flatMap((f) => f.locs);
}

function toUrl(arg: string): string {
  const url = new URL(arg, SITE);
  if (url.host !== HOST) throw new Error(`${arg} is not on ${HOST}`);
  return url.toString();
}

async function main() {
  const args = process.argv.slice(2);
  const urls = [...new Set(args.length ? args.map(toUrl) : await sitemapUrls())];
  if (urls.length === 0) throw new Error("no URLs to submit");

  // The key file must be live first, or every engine rejects the request.
  const keyRes = await fetch(KEY_LOCATION);
  const keyBody = keyRes.ok ? (await keyRes.text()).trim() : "";
  if (keyBody !== KEY) {
    throw new Error(`${KEY_LOCATION} is not serving the key (status ${keyRes.status}); deploy first`);
  }

  for (let i = 0; i < urls.length; i += MAX_URLS_PER_REQUEST) {
    const urlList = urls.slice(i, i + MAX_URLS_PER_REQUEST);
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList }),
    });
    // 200 = accepted, 202 = accepted while the key is being verified.
    const detail = res.ok ? "" : ` ${await res.text()}`;
    console.log(`IndexNow: ${urlList.length} URL(s) -> ${res.status}${detail}`);
    if (!res.ok) process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
