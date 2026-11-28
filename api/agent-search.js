// Search for Agents endpoint, served at /.well-known/search via a rewrite.
// Rebuild the index: node scripts/build-agent-search-index.mjs --origin https://savestate.dev --out /tmp/i.json, then wrap it as api/_agent-search/index-data.js
import { agentSearch } from "./_agent-search/lib.js";
import index from "./_agent-search/index-data.js";

async function readQuery(req) {
  if (req.method === "GET" || req.method === "HEAD") {
    const q = req.query && req.query.q;
    if (q) return String(Array.isArray(q) ? q[0] : q);
    return new URL(req.url, "http://localhost").searchParams.get("q") || "";
  }
  let body = req.body;
  if (body === undefined || body === null) {
    body = await new Promise((resolve) => {
      let raw = "";
      req.on("data", (c) => { if (raw.length < 4000) raw += c; });
      req.on("end", () => resolve(raw));
      req.on("error", () => resolve(""));
    });
  }
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body === "object") return String(body.q || body.query || "");
  const text = String(body).slice(0, 4000);
  if ((req.headers["content-type"] || "").includes("json")) {
    try { const j = JSON.parse(text); return String(j.q || j.query || ""); } catch { return ""; }
  }
  return text;
}

async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, QUERY, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type");
    res.statusCode = 204;
    return res.end();
  }
  const q = await readQuery(req);
  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=3600");
  res.setHeader("X-Robots-Tag", "noindex");
  res.statusCode = 200;
  res.end(req.method === "HEAD" ? "" : agentSearch(index, q));
}

export default handler;
