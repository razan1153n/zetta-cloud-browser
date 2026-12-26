import { createRemoteJWKSet, jwtVerify } from "jose";

interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
}

interface AccessClaims {
  sub: string;
  email?: string;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

function validHttpUrl(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 4096) return null;
  try {
    const url = new URL(input);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function authenticate(request: Request, env: Env): Promise<AccessClaims | null> {
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || env.ACCESS_TEAM_DOMAIN.startsWith("REPLACE_")) return null;
  const team = env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const issuer = `https://${team}`;
  const jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: env.ACCESS_AUD });
    if (typeof payload.sub !== "string") return null;
    return { sub: payload.sub, email: typeof payload.email === "string" ? payload.email : undefined };
  } catch {
    return null;
  }
}

async function handleApi(request: Request, env: Env, user: AccessClaims): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === "/api/me" && request.method === "GET") {
    return json({ id: user.sub, email: user.email ?? null });
  }

  if (path === "/api/history" && request.method === "GET") {
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 100), 1), 500);
    const result = await env.DB.prepare(
      "SELECT id, url, title, visited_at FROM history WHERE user_sub = ? ORDER BY visited_at DESC LIMIT ?"
    ).bind(user.sub, limit).all();
    return json({ items: result.results ?? [] });
  }

  if (path === "/api/history" && request.method === "POST") {
    const body = await request.json().catch(() => null) as { url?: unknown; title?: unknown } | null;
    const safeUrl = validHttpUrl(body?.url);
    if (!safeUrl) return json({ error: "A valid http or https URL is required." }, 400);
    const title = typeof body?.title === "string" ? body.title.slice(0, 300) : "";
    const id = crypto.randomUUID();
    const visitedAt = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO history (id, user_sub, url, title, visited_at) VALUES (?, ?, ?, ?, ?)"
    ).bind(id, user.sub, safeUrl, title, visitedAt).run();
    return json({ id, url: safeUrl, title, visited_at: visitedAt }, 201);
  }

  const historyDelete = path.match(/^\/api\/history\/([a-f0-9-]{36})$/i);
  if (historyDelete && request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM history WHERE id = ? AND user_sub = ?").bind(historyDelete[1], user.sub).run();
    return json({ ok: true });
  }

  if (path === "/api/bookmarks" && request.method === "GET") {
    const result = await env.DB.prepare(
      "SELECT id, url, title, created_at FROM bookmarks WHERE user_sub = ? ORDER BY created_at DESC"
    ).bind(user.sub).all();
    return json({ items: result.results ?? [] });
  }

  if (path === "/api/bookmarks" && request.method === "POST") {
    const body = await request.json().catch(() => null) as { url?: unknown; title?: unknown } | null;
    const safeUrl = validHttpUrl(body?.url);
    if (!safeUrl) return json({ error: "A valid http or https URL is required." }, 400);
    const title = typeof body?.title === "string" ? body.title.slice(0, 300) : "";
    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO bookmarks (id, user_sub, url, title) VALUES (?, ?, ?, ?) ON CONFLICT(user_sub, url) DO UPDATE SET title = excluded.title"
    ).bind(id, user.sub, safeUrl, title).run();
    return json({ ok: true });
  }

  const bookmarkDelete = path.match(/^\/api\/bookmarks\/([a-f0-9-]{36})$/i);
  if (bookmarkDelete && request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM bookmarks WHERE id = ? AND user_sub = ?").bind(bookmarkDelete[1], user.sub).run();
    return json({ ok: true });
  }

  if (path === "/api/tabs" && request.method === "GET") {
    const row = await env.DB.prepare("SELECT tabs_json, updated_at FROM tabs WHERE user_sub = ?").bind(user.sub).first<{tabs_json:string;updated_at:string}>();
    let tabs: unknown[] = [];
    try { tabs = row ? JSON.parse(row.tabs_json) as unknown[] : []; } catch { tabs = []; }
    return json({ tabs, updated_at: row?.updated_at ?? null });
  }

  if (path === "/api/tabs" && request.method === "PUT") {
    const body = await request.json().catch(() => null) as { tabs?: unknown } | null;
    if (!Array.isArray(body?.tabs) || body.tabs.length > 30) return json({ error: "tabs must be an array of up to 30 items." }, 400);
    const clean = body.tabs.flatMap((tab) => {
      if (!tab || typeof tab !== "object") return [];
      const item = tab as { url?: unknown; title?: unknown; id?: unknown };
      const safeUrl = validHttpUrl(item.url);
      if (!safeUrl) return [];
      return [{ id: typeof item.id === "string" ? item.id.slice(0, 80) : crypto.randomUUID(), url: safeUrl, title: typeof item.title === "string" ? item.title.slice(0, 300) : "" }];
    });
    const updated = new Date().toISOString();
    await env.DB.prepare(
      "INSERT INTO tabs (user_sub, tabs_json, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_sub) DO UPDATE SET tabs_json = excluded.tabs_json, updated_at = excluded.updated_at"
    ).bind(user.sub, JSON.stringify(clean), updated).run();
    return json({ ok: true, updated_at: updated, count: clean.length });
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204 });
    const user = await authenticate(request, env);
    if (!user) return json({ error: "Authentication required. Sign in through your Cloudflare Access application." }, 401);
    try {
      return await handleApi(request, env, user);
    } catch (error) {
      console.error("Zetta API error", error);
      return json({ error: "The request could not be completed." }, 500);
    }
  }
};
