// catalog.mjs
function extract(html) {
  const chunks = [...html.matchAll(/streamController\.enqueue\(("(?:[^"\\]|\\.)*")\)/g)];
  const a = JSON.parse(chunks.map((m) => JSON.parse(m[1])).join("").trim().split("\n")[0]);
  const get = (obj, name) => a[obj?.["_" + a.indexOf(name)]];
  const refs = get(get(get(a[0], "loaderData"), "prompts-frame"), "prompts");
  if (!Array.isArray(refs) || refs.length < 28 || refs.length > 1500) throw Error("catalog");
  const groups = { learn: "\u5B66\u4E60", think: "\u601D\u8FA8", self: "\u8BA4\u8BC6\u81EA\u5DF1", coding: "Coding" };
  const seen = /* @__PURE__ */ new Set();
  return refs.map((i) => {
    const field = (name) => get(a[i], name);
    const slug = field("slug"), title = field("title"), body = field("text"), category = field("category");
    if (![slug, title, body, category].every((v) => typeof v === "string" && v.trim()) || !/^[\w-]{1,120}$/.test(slug) || seen.has(slug) || body.length > 1e5) throw Error("invalid entry");
    seen.add(slug);
    return { slug, title, body, group: Object.hasOwn(groups, category) ? groups[category] : category, what: field("what") || "", keywords: field("keywords") || "" };
  });
}
async function readCatalog() {
  const r = await fetch("https://aihot.news/prompts", { redirect: "manual", headers: { Accept: "text/html", "User-Agent": "ShuiyuAI/1.0 (+https://shuiyuai.com)" }, ...typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(15e3) } : {} });
  if (!r.ok) throw Error(String(r.status));
  return { at: Date.now(), data: extract(await r.text()) };
}

// data.mjs
var products = { codex: "Codex", claude: "Claude", antigravity: "Antigravity", "grok-bot": "Grok Bot", minimax: "MiniMax" };
var boards = { overall: "\u7EFC\u5408", coding: "\u7F16\u7A0B", agentic: "\u667A\u80FD\u4F53", reasoning: "\u63A8\u7406", math: "\u6570\u5B66", knowledge: "\u77E5\u8BC6", design: "\u8BBE\u8BA1" };
var endpoints = { hot: "hot-topics", news: "items", daily: "dailies/latest", weekly: "weeklies/latest", monthly: "monthlies/latest", ...Object.fromEntries(Object.keys(products).map((k) => [k, k + "-resets"])) };
var ttl = (k) => k === "prompts" ? 1800 : k.startsWith("story-") ? 600 : Object.hasOwn(boards, k) ? 21600 : Object.hasOwn(products, k) ? 120 : k === "hot" ? 180 : k === "news" ? 300 : 1800;
function story(i) {
  return { id: i.storyPublicId, title: i.title, summary: i.summary, reason: i.reason, source: i.source?.name, date: i.publishedAt || i.latestAt, sources: i.sourceNames, count: i.sourceCount, link: i.links?.aihot };
}
function adapt(k, v) {
  if (k.startsWith("story-")) return { id: v.story.publicId, digest: v.story.digest || v.story.reports[0]?.summary || v.story.latest, reports: v.story.reports.slice(0, 6).map(story) };
  if (Object.hasOwn(boards, k)) {
    let b = JSON.parse(v.result.content[0].text);
    if (!b.leaderboard?.length || b.category !== k) throw Error("board");
    return b.leaderboard.map((m) => [m.rank, m.model, m.maker, m.category_score, m.context_tokens, m.input_price_per_m, m.output_price_per_m, m.category_score_unit]);
  }
  if (Object.hasOwn(products, k)) {
    return { today: v.today, verified: v.monitor?.lastVerifiedAt || v.checkedAt, events: v.events.map((e) => {
      let p = e.presentation || {}, done = !!(p.startedAt || e.status === "confirmed"), time = e.occurredOn || p.startedAt || e.confirmedAt || e.schedule?.through || e.schedule?.from || p.reportedAt || e.createdAt;
      return { time, done, credit: e.type === "reset_credit", title: e.title, expired: p.expired, scope: [p.audienceZh || p.scopeLabel || e.scope, p.exceptionsZh].filter(Boolean).join(" \xB7 "), when: e.schedule?.label || e.estimate?.label, note: e.estimate?.reason, posts: (e.posts || []).map((a) => ({ by: a.author, date: a.publishedAt, zh: a.fullText || a.text, en: a.fullOriginalText || a.originalText })) };
    }) };
  }
  if (k === "news" || k === "hot") return v.items.slice(0, 50).map(story);
  const r = v.report;
  return { issue: r.date || r.month || r.week, title: r.headline || r.lead?.title, summary: r.overview || r.lead?.leadParagraph, link: r.attribution?.url || r.links?.aihot, sections: r.sections.map((s) => ({ title: s.label, items: s.items.map(story) })) };
}
async function pull(k, storyId) {
  const board = Object.hasOwn(boards, k);
  const r = await fetch(board ? "https://api.llmbenchmark.ai/mcp" : "https://aihot.news/api/v1/" + (storyId ? "stories/" + storyId : endpoints[k]), { redirect: "manual", ...typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(15e3) } : {}, headers: { "User-Agent": "ShuiyuAI/1.0 (+https://shuiyuai.com)", Accept: "application/json" + (board ? ", text/event-stream" : ""), ...board ? { "Content-Type": "application/json" } : {} }, ...board ? { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_leaderboard", arguments: { category: k, limit: 50 } } }) } : {} });
  if (!r.ok) throw Error(String(r.status));
  const raw = await r.text();
  const payload = raw.startsWith("event:") || raw.startsWith("data:") ? raw.split(/\r?\n/).find((x) => x.startsWith("data:") && x.includes("result")).slice(5) : raw;
  return { at: Date.now(), data: adapt(k, JSON.parse(payload)) };
}
async function onRequestGet({ params, request, waitUntil }) {
  const k = params.key;
  const rank = /^story-([1-9]|10)$/.exec(k);
  const story2 = /^story-([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.exec(k);
  const missing = () => Response.json({ unavailable: true }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!rank && !story2 && k !== "prompts" && !Object.hasOwn(endpoints, k) && !Object.hasOwn(boards, k)) return missing();
  let id = story2?.[1];
  const hotList = async () => await (await onRequestGet({ request, params: { key: "hot" }, waitUntil })).json();
  if (rank) {
    id = (await hotList()).data?.[Number(rank[1]) - 1]?.id;
    if (!id || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) return missing();
  }
  const cache = caches.default;
  const keyFor = (name) => new Request(new URL("/sy-data/" + name + "?v=1", request.url));
  const key = keyFor(id ? "story-" + id : k);
  const saved = await cache.match(key).catch(() => null);
  const previous = saved && await saved.json();
  const old = id && previous?.data?.id !== id ? null : previous;
  const send = (v) => Response.json(v, { headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  const age = old ? Date.now() - old.at : Infinity;
  const limit = ttl(k) * 1e3;
  const currentDay = !Object.hasOwn(products, k) || !old || Math.floor((old.at + 288e5) / 864e5) === Math.floor((Date.now() + 288e5) / 864e5);
  if (old && age < limit && currentDay) {
    if (age > limit * 0.8 && !id && k !== "prompts" && !Object.hasOwn(boards, k)) {
      waitUntil(update().catch(() => {
      }));
    }
    return send(old);
  }
  async function update() {
    const v = k === "prompts" ? await readCatalog() : await pull(k, id);
    if (id && v.data?.id !== id) throw Error("mismatched story");
    if (k === "hot" && old?.data) {
      const ids = old.data.map((x) => x.id);
      await cache.put(keyFor("previous-hot-ids"), Response.json(ids, { headers: { "Cache-Control": "public,max-age=3600" } })).catch(() => {
      });
    }
    waitUntil(cache.put(key, Response.json(v, { headers: { "Cache-Control": "public,max-age=86400" } })).catch(() => {
    }));
    return v;
  }
  try {
    if (story2 && !old) {
      const latest = await hotList();
      if (!latest.data?.some((x) => x.id === id)) {
        const recent = await cache.match(keyFor("previous-hot-ids"));
        if (!recent || !(await recent.json()).includes(id)) return missing();
      }
    }
    return send(await update());
  } catch (e) {
    return old ? send({ ...old, stale: true }) : Response.json({ unavailable: true, reason: /^\d{3}$/.test(e.message) ? "source-" + e.message : e.name }, { status: 503 });
  }
}
export {
  adapt,
  boards,
  endpoints,
  onRequestGet,
  products,
  pull,
  ttl
};
