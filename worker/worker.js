// Do Wizard server: a Cloudflare Worker with two jobs.
//  1. TaskSpell AI proxy (POST /) keeps your Anthropic API key secret.
//  2. Calendar Cat reminders (/push/*, plus a timer that runs every minute) sends web push notifications.
// Setup is in README.md.

// Only your site may call this Worker. Replace with your GitHub Pages address (no path, no trailing slash).
const ALLOWED_ORIGINS = ["https://alinasadat.github.io/DoWizard/", "http://localhost:8000"];
const MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 600;
const DUE_WINDOW = 5; // minutes: a reminder is still sent if the timer ran up to this late

/* ------------------------------------------------------------------ helpers */
const json = (data, origin, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors(origin), "content-type": "application/json" } });
function cors(origin) {
  return { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
}
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function idFor(endpoint) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const toMin = (t) => { const [h, m] = String(t || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };

/* --------------------------------------------------------------- scheduling */
// The user's local date, weekday (0 = Sunday) and minute of the day, in their time zone.
export function localNow(tz, date = new Date()) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(date);
  } catch { return localNow("UTC", date); }
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, dow, min: Number(p.hour) * 60 + Number(p.minute) };
}

// Today's list of reminder times. Random reminders get one random minute in each equal slice of their window.
export function buildPlan(reminders, dow, rand = Math.random) {
  const items = [];
  for (const r of reminders) {
    if (!r.on || !r.days || !r.days[dow]) continue;
    if (r.mode === "once") items.push({ rid: r.id, m: toMin(r.at) });
    else {
      const s = toMin(r.start), e = toMin(r.end);
      if (e <= s) continue;
      if (r.mode === "every") {
        const step = Math.max(15, Number(r.every) || 60);
        for (let m = s; m <= e; m += step) items.push({ rid: r.id, m });
      } else {
        const n = Math.min(10, Math.max(1, Number(r.count) || 1)), slice = (e - s) / n;
        for (let i = 0; i < n; i++) items.push({ rid: r.id, m: Math.floor(s + slice * i + rand() * slice) });
      }
    }
  }
  return items.sort((a, b) => a.m - b.m);
}

// Which reminders should fire now. Marks them as sent. Returns the reminders, or [] if none.
export function takeDue(rec, now, rand) {
  if (!rec.plan || rec.plan.date !== now.date) rec.plan = { date: now.date, items: buildPlan(rec.reminders || [], now.dow, rand) };
  const out = [];
  for (const it of rec.plan.items) {
    if (it.sent || it.m > now.min || it.m <= now.min - DUE_WINDOW) continue;
    it.sent = true;
    const r = (rec.reminders || []).find((x) => x.id === it.rid);
    if (!r || !r.on || (rec.done || {})[r.id] === now.date) continue;
    if (!out.includes(r)) out.push(r);
  }
  return out;
}

export function messageFor(reminders) {
  if (reminders.length === 1) return { title: "The Calendar Cat", body: `Have you completed "${reminders[0].task}" yet?`, url: "cat.html" };
  return { title: "The Calendar Cat", body: `Have you completed these yet? ${reminders.map((r) => r.task).join(", ")}`, url: "cat.html" };
}

// The client's due dates are local dates like "2026-12-7"; the Worker's must match that format.
export function clientDoneToServer(done) { return done && typeof done === "object" ? done : {}; }

/* ---------------------------------------------------------------- web push */
// Sends an empty push (no payload, so no encryption needed). The service worker then asks /push/next for the text.
export async function vapidHeaders(endpoint, env, nowSec = Math.floor(Date.now() / 1000)) {
  const aud = new URL(endpoint).origin;
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ typ: "JWT", alg: "ES256" })}.${enc({ aud, exp: nowSec + 12 * 3600, sub: env.VAPID_SUBJECT || "mailto:you@example.com" })}`;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(env.VAPID_PRIVATE_JWK), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return { Authorization: `vapid t=${unsigned}.${b64url(sig)}, k=${env.VAPID_PUBLIC_KEY}`, TTL: "3600", Urgency: "high", "Content-Length": "0" };
}
async function sendPush(rec, env) {
  const res = await fetch(rec.sub.endpoint, { method: "POST", headers: await vapidHeaders(rec.sub.endpoint, env) });
  return res.status; // 201 = ok; 404/410 = subscription is gone
}

/* ---------------------------------------------------------------- storage */
async function getIndex(env) { return (await env.DW.get("index", "json")) || []; }
async function setIndex(env, ids) { await env.DW.put("index", JSON.stringify([...new Set(ids)])); }
async function removeSub(env, id) {
  await env.DW.delete("sub:" + id);
  await setIndex(env, (await getIndex(env)).filter((x) => x !== id));
}
function cleanReminders(list) {
  return (Array.isArray(list) ? list : []).slice(0, 30).map((r) => ({
    id: String(r.id || "").slice(0, 20), task: String(r.task || "").slice(0, 80), on: !!r.on,
    days: Array.from({ length: 7 }, (_, i) => !!(r.days || [])[i]), mode: ["once", "every", "random"].includes(r.mode) ? r.mode : "once",
    at: String(r.at || "09:00").slice(0, 5), every: Number(r.every) || 60, count: Number(r.count) || 1,
    start: String(r.start || "08:00").slice(0, 5), end: String(r.end || "17:00").slice(0, 5),
  }));
}

/* ---------------------------------------------------------------- routes */
async function handlePush(path, request, env, origin) {
  if (path === "/push/key") return json({ key: env.VAPID_PUBLIC_KEY }, origin);
  const body = await request.json().catch(() => ({}));
  const endpoint = body.endpoint || (body.subscription && body.subscription.endpoint);
  if (!endpoint || !/^https:\/\//.test(endpoint)) return json({ error: "no subscription" }, origin, 400);
  const id = await idFor(endpoint);
  const rec = (await env.DW.get("sub:" + id, "json")) || null;

  if (path === "/push/sync") {
    const s = body.subscription;
    if (!s || !s.keys) return json({ error: "bad subscription" }, origin, 400);
    const next = { ...(rec || {}), sub: { endpoint: s.endpoint, keys: s.keys }, tz: String(body.tz || "UTC").slice(0, 60),
      reminders: cleanReminders(body.reminders), done: clientDoneToServer(body.done) };
    // Rebuild today's plan; anything earlier than now counts as already sent, so edits don't cause a burst.
    const now = localNow(next.tz);
    next.plan = { date: now.date, items: buildPlan(next.reminders, now.dow).map((it) => ({ ...it, sent: it.m < now.min })) };
    await env.DW.put("sub:" + id, JSON.stringify(next));
    if (!rec) await setIndex(env, [...(await getIndex(env)), id]);
    return json({ ok: true, today: next.plan.items.length }, origin);
  }
  if (!rec) return json({ error: "unknown subscription" }, origin, 404);
  if (path === "/push/next") return json(rec.last || {}, origin);
  if (path === "/push/test") {
    rec.last = { title: "The Calendar Cat", body: "Meow! This is a test. Reminders are working.", url: "cat.html" };
    await env.DW.put("sub:" + id, JSON.stringify(rec));
    const status = await sendPush(rec, env);
    return json({ ok: status < 300, status }, origin, status < 300 ? 200 : 502);
  }
  if (path === "/push/unsubscribe") { await removeSub(env, id); return json({ ok: true }, origin); }
  return json({ error: "not found" }, origin, 404);
}

async function handleAI(request, origin, env) {
  let body;
  try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors(origin) }); }
  // Only the last message's text is passed on; the model and token cap are fixed here so nobody can run up your bill.
  const messages = Array.isArray(body.messages) ? body.messages.slice(-1) : [];
  const text = String(messages[0]?.content || "").slice(0, 2000);
  if (!text) return new Response("Empty prompt", { status: 400, headers: cors(origin) });
  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS), messages: [{ role: "user", content: text }] }),
  });
  return new Response(upstream.body, { status: upstream.status, headers: { ...cors(origin), "content-type": "application/json" } });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response("Forbidden", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    const path = new URL(request.url).pathname.replace(/\/$/, "") || "/";
    if (path.startsWith("/push/")) return handlePush(path, request, env, origin);
    if (request.method === "POST" && (path === "/" || path === "/ai")) return handleAI(request, origin, env);
    return new Response("Not found", { status: 404, headers: cors(origin) });
  },

  // Runs every minute (see wrangler.toml): sends any reminders that are due.
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      for (const id of await getIndex(env)) {
        const rec = await env.DW.get("sub:" + id, "json");
        if (!rec) continue;
        const now = localNow(rec.tz);
        const planDate = rec.plan && rec.plan.date;
        const due = takeDue(rec, now);
        if (!due.length) { if (planDate !== rec.plan.date) await env.DW.put("sub:" + id, JSON.stringify(rec)); continue; }
        rec.last = messageFor(due);
        await env.DW.put("sub:" + id, JSON.stringify(rec));
        const status = await sendPush(rec, env).catch(() => 0);
        if (status === 404 || status === 410) await removeSub(env, id);
      }
    })());
  },
};
