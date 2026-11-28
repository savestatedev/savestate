// Generated from agent-search.ts. Serves /.well-known/search (Search for Agents contract).
// Agent search: serves /.well-known/search in the format Cloudflare's Search for Agents uses.
// GET /.well-known/search?q=...  or  QUERY/POST with a text/plain or JSON {"q": "..."} body.
// Returns retrieved content in Markdown (no generated answer). Index: agent-search-index.json.
export const AGENT_SEARCH_INSTRUCTIONS = "Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.";
export const AGENT_SEARCH_DOCS = "https://developers.cloudflare.com/ai-search/how-to/search-for-agents/";
const STOP = new Set("a an and are as at be but by can do does for from how i in into is it its me my of on or our so that the their them then there these this to us was we what when where which who why will with you your about have has had not no yes any all more most should would could".split(" "));
function tokens(s) {
    return (s.toLowerCase().normalize("NFKD").match(/[a-z0-9][a-z0-9.+#-]*/g) || [])
        .map((t) => t.replace(/[.-]+$/, ""))
        .filter((t) => t.length > 1 && !STOP.has(t))
        .map((t) => (t.length > 4 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t));
}
const SYN = {
    cost: ["price", "pricing"],
    price: ["pricing", "cost"],
    pricing: ["price", "plan"],
    plan: ["pricing"],
    cheap: ["price", "free"],
    install: ["setup", "quickstart"],
    setup: ["install", "quickstart"],
    signup: ["register", "trial"],
    alternative: ["compare", "vs"],
    compare: ["vs", "alternative"],
};
const cache = new WeakMap();
function prepared(index) {
    let p = cache.get(index);
    if (!p) {
        const docs = index.docs;
        const toks = docs.map((d) => tokens(`${d.t} ${d.s} ${d.c}`));
        p = {
            toks,
            head: docs.map((d) => new Set(tokens(`${d.t} ${d.s}`))),
            path: docs.map((d) => new Set(tokens(d.u.replace(/^https?:\/\/[^/]+/, "").replace(/[\/_.-]+/g, " ")))),
            avg: toks.reduce((a, t) => a + t.length, 0) / (docs.length || 1) || 1,
        };
        cache.set(index, p);
    }
    return p;
}
export function agentSearch(index, query, limit = 10) {
    const q = query.trim().slice(0, 500);
    const base = tokens(q);
    const qt = [...new Set([...base, ...base.flatMap((t) => SYN[t] || [])])];
    const weight = (t) => (base.includes(t) ? 1 : 0.6);
    const docs = index.docs;
    const N = docs.length || 1;
    const df = new Map();
    const { toks, head, path, avg } = prepared(index);
    for (const t of qt)
        df.set(t, toks.reduce((n, ts) => n + (ts.includes(t) ? 1 : 0), 0));
    const phrase = q.toLowerCase();
    const scored = docs
        .map((d, i) => {
        let score = 0;
        const len = toks[i].length;
        for (const t of qt) {
            const f = toks[i].filter((x) => x === t).length;
            if (!f) {
                if (head[i].has(t))
                    score += weight(t) * Math.log(1 + N / (df.get(t) + 1)) * 0.8;
                continue;
            }
            const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
            score += weight(t) * idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (Math.max(len, avg * 0.5) / avg))));
            if (head[i].has(t))
                score += weight(t) * idf * 0.8;
        }
        for (const t of qt)
            if (path[i].has(t))
                score += weight(t) * Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5)) * 1.2;
        if (phrase.length > 3 && d.c.toLowerCase().includes(phrase))
            score *= 1.5;
        const depth = d.u.replace(/^https?:\/\/[^/]+/, "").split("/").filter(Boolean).length;
        if (depth <= 1)
            score *= depth === 0 || d.u.endsWith("/llms.txt") ? 1.25 : 1.15;
        return { d, score };
    })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
    const seen = new Set();
    const perUrl = new Map();
    const picked = [];
    for (const x of scored) {
        const key = x.d.c.slice(0, 200);
        if (seen.has(key) || (perUrl.get(x.d.u) || 0) >= 2)
            continue;
        seen.add(key);
        perUrl.set(x.d.u, (perUrl.get(x.d.u) || 0) + 1);
        picked.push(x);
        if (picked.length >= limit)
            break;
    }
    const top = picked[0]?.score || 1;
    let md = `# Search results for: "${q.replace(/"/g, "'")}"\n\n`;
    if (!q)
        return md + "Add a query with ?q=your+question\n";
    if (!picked.length)
        return md + `No results. Browse ${index.origin}/llms.txt for an overview of this site.\n`;
    md += picked
        .map(({ d, score }) => `## ${d.u} (score: ${(score / top).toFixed(3)})\n\n# ${d.t}${d.s && d.s !== d.t ? `\nSection: ${d.s}` : ""}\n\n${d.c
        .slice(0, 1600)
        .replace(/^#{1,6} (.+)$/gm, "**$1**")}\n`)
        .join("\n---\n\n");
    return md + "\n";
}
export async function readAgentQuery(req) {
    if (req.method === "GET" || req.method === "HEAD")
        return new URL(req.url).searchParams.get("q") || "";
    const body = (await req.text()).slice(0, 4000);
    if ((req.headers.get("content-type") || "").includes("json")) {
        try {
            const j = JSON.parse(body);
            return typeof j?.q === "string" ? j.q : typeof j?.query === "string" ? j.query : "";
        }
        catch {
            return "";
        }
    }
    return body;
}
export async function agentSearchResponse(req, index) {
    const q = await readAgentQuery(req);
    return new Response(req.method === "HEAD" ? null : agentSearch(index, q), {
        headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "public, max-age=300, s-maxage=3600",
            "access-control-allow-origin": "*",
            "x-robots-tag": "noindex",
        },
    });
}
