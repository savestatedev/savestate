#!/usr/bin/env node
// Builds the agent search index used by /.well-known/search.
// Usage: node scripts/build-agent-search-index.mjs --origin https://example.com --out path/agent-search-index.json [--max 300]
// Crawls the live sitemap (and llms.txt), extracts page text, and writes chunked Markdown-ish records.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, [])
);
const origin = (args.origin || "").replace(/\/$/, "");
const out = args.out;
const max = Number(args.max || 300);
if (!origin || !out) {
  console.error("Usage: --origin https://example.com --out path/to/agent-search-index.json [--max 300]");
  process.exit(1);
}
const host = new URL(origin).host.replace(/^www\./, "");
const UA = "Mozilla/5.0 (compatible; AgentSearchIndexer/1.0)";

async function get(url, accept = "text/html") {
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    if (!r.ok) return null;
    return { text: await r.text(), type: r.headers.get("content-type") || "", url: r.url };
  } catch {
    return null;
  }
}

const decode = (s) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

async function sitemapUrls(url, seen = new Set(), depth = 0) {
  if (depth > 2 || seen.has(url)) return [];
  seen.add(url);
  const res = await get(url, "application/xml,text/xml");
  if (!res) return [];
  const locs = [...res.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1]));
  if (/<sitemapindex/i.test(res.text)) {
    const all = [];
    for (const l of locs) all.push(...(await sitemapUrls(l, seen, depth + 1)));
    return all;
  }
  return locs;
}

function htmlToText(html) {
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
  const desc = decode(
    (html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*name=["']description["']/i) ||
      [])[1] || ""
  ).trim();
  let body = (html.match(/<main[\s\S]*?<\/main>/i) || html.match(/<body[\s\S]*<\/body>/i) || [html])[0];
  body = body
    .replace(/<(script|style|noscript|svg|template|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  body = body
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${"#".repeat(Number(n))} ${t.replace(/<[^>]+>/g, " ").trim()}\n\n`)
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/section|\/article|\/blockquote|\/pre)[^>]*>/gi, "\n")
    .replace(/<\/t[dh]>/gi, " | ")
    .replace(/<[^>]+>/g, " ");
  const text = decode(body)
    .split("\n")
    .map((l) => l.replace(/[ \t]+/g, " ").trim())
    .filter((l, i, a) => l && !(l === "-" ))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { title, desc, text };
}

function chunk(text, size = 1400) {
  const parts = text.split(/\n(?=#{1,3} )/);
  const chunks = [];
  for (const p of parts) {
    const heading = (p.match(/^#{1,3} (.+)/) || [])[1] || "";
    if (p.length <= size) {
      chunks.push({ heading, body: p.trim() });
      continue;
    }
    let buf = "";
    for (const para of p.split(/\n/)) {
      if ((buf + "\n" + para).length > size && buf) {
        chunks.push({ heading, body: buf.trim() });
        buf = "";
      }
      buf += "\n" + para;
    }
    if (buf.trim()) chunks.push({ heading, body: buf.trim() });
  }
  return chunks.filter((c) => c.body.replace(/^#+ .*$/m, "").trim().length > 40 || chunks.length === 1);
}

const urls = new Set();
for (const u of await sitemapUrls(`${origin}/sitemap.xml`)) {
  try {
    const h = new URL(u).host.replace(/^www\./, "");
    if (h === host) urls.add(u);
  } catch {}
}
urls.add(`${origin}/`);
const list = [...urls].slice(0, max);
console.error(`Indexing ${list.length} pages from ${origin}`);

const docs = [];
const llms = await get(`${origin}/llms.txt`, "text/plain");
if (llms && /text\/(plain|markdown)/.test(llms.type)) {
  for (const c of chunk(llms.text)) docs.push({ u: `${origin}/llms.txt`, t: "llms.txt", s: c.heading, c: c.body });
}

let i = 0;
async function worker() {
  while (i < list.length) {
    const url = list[i++];
    const res = await get(url);
    if (!res || !/html/.test(res.type)) continue;
    if (/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(res.text)) continue;
    const { title, desc, text } = htmlToText(res.text);
    const path = new URL(url).pathname;
    const body = (desc && !text.includes(desc) ? desc + "\n\n" : "") + text;
    for (const c of chunk(body)) docs.push({ u: `${origin}${path}`, t: title, s: c.heading, c: c.body });
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
docs.sort((a, b) => (a.u < b.u ? -1 : a.u > b.u ? 1 : 0));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ origin, generatedAt: new Date().toISOString(), docs }));
console.error(`Wrote ${docs.length} chunks to ${out}`);
