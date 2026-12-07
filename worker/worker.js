// Do Wizard AI proxy — a Cloudflare Worker that keeps your Anthropic API key secret.
// Deploy steps are in README.md. Set the key with:  npx wrangler secret put ANTHROPIC_API_KEY

// Only your site may call this proxy. Replace with your GitHub Pages address.
const ALLOWED_ORIGINS = ["https://YOUR-USERNAME.github.io", "http://localhost:8000"];
const MODEL = "claude-haiku-5-5";
const MAX_TOKENS = 600;

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response("Forbidden", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors(origin) });

    let body;
    try { body = await request.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors(origin) }); }

    // Only pass on the user's message text; the model and token cap are fixed here so nobody can run up your bill.
    const messages = Array.isArray(body.messages) ? body.messages.slice(-1) : [];
    const text = String(messages[0]?.content || "").slice(0, 2000);
    if (!text) return new Response("Empty prompt", { status: 400, headers: cors(origin) });

    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS),
        messages: [{ role: "user", content: text }],
      }),
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: { ...cors(origin), "content-type": "application/json" },
    });
  },
};
