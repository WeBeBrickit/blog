// Cloudflare Worker for webebrickit.com live-editable ranked lists.
// Public visitors get fast read-only lists (served from KV with static fallback).
// Only the owner (authenticated via EDIT_SECRET cookie) can write to KV.

const SLUGS = ["games", "albums", "ghibli", "anime", "cartoons", "manga"];
const ALLOWED_SLUGS = new Set(SLUGS);
const PUBLIC_LIMITS = { anime: 50 };
const COOKIE_NAME = "postops_owner";
const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MAX_COVER_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

const enc = new TextEncoder();

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

function toBase64Url(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function timingSafeEqual(a, b) {
  const ba = enc.encode(String(a));
  const bb = enc.encode(String(b));
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

async function signValue(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return toBase64Url(sig);
}

async function createSessionToken(secret) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = String(exp);
  const sig = await signValue(secret, payload);
  return `${payload}.${sig}`;
}

async function verifySessionToken(secret, token) {
  if (!secret || !token || typeof token !== "string") return false;
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = await signValue(secret, payload);
  return timingSafeEqual(sig, expected);
}

function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return "";
}

function sessionCookieHeader(request, value, maxAge) {
  const isHttps = new URL(request.url).protocol === "https:";
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

async function isOwner(request, env) {
  if (!env.EDIT_SECRET) return false;
  const token = getCookie(request, COOKIE_NAME);
  return verifySessionToken(env.EDIT_SECRET, token);
}

async function loadStaticList(request, env, slug) {
  const url = new URL(`/lists/${slug}/items.json`, request.url);
  const res = await env.ASSETS.fetch(new Request(url.toString(), { method: "GET" }));
  if (!res.ok) return null;
  return res.json();
}

async function loadList(request, env, slug) {
  if (env.LISTS_KV) {
    const kvDoc = await env.LISTS_KV.get(`list:${slug}`, "json");
    if (kvDoc && Array.isArray(kvDoc.items)) return kvDoc;
  }
  return loadStaticList(request, env, slug);
}

function sanitizeItems(raw) {
  if (!Array.isArray(raw)) return null;
  if (raw.length > 500) return null;
  return raw
    .map((it) => {
      const title = String(it?.title ?? "").trim().slice(0, 140);
      if (!title) return null;
      const meta = String(it?.meta ?? "").trim().slice(0, 140);
      let link = String(it?.link ?? "").trim().slice(0, 500);
      if (link && !/^https?:\/\//i.test(link)) link = "";
      let cover = String(it?.cover ?? "").trim().slice(0, 500);
      if (cover && !/^(\/|https?:\/\/)/i.test(cover)) cover = "";
      return { title, meta, link, cover };
    })
    .filter(Boolean);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    // ---- Auth endpoints ----
    if (pathname === "/api/me" && request.method === "GET") {
      const owner = await isOwner(request, env);
      return json({
        isOwner: owner,
        configured: Boolean(env.EDIT_SECRET),
        storageReady: Boolean(env.LISTS_KV),
      });
    }

    if (pathname === "/api/auth" && request.method === "POST") {
      if (!env.EDIT_SECRET) {
        return json({ error: "EDIT_SECRET is not configured in Cloudflare Workers yet." }, 503);
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Invalid JSON body." }, 400);
      }
      const secret = String(body?.secret ?? "");
      if (!secret || !timingSafeEqual(secret, env.EDIT_SECRET)) {
        return json({ error: "Wrong passphrase." }, 401);
      }
      const token = await createSessionToken(env.EDIT_SECRET);
      return json(
        { ok: true, storageReady: Boolean(env.LISTS_KV) },
        200,
        { "set-cookie": sessionCookieHeader(request, token, SESSION_SECONDS) }
      );
    }

    if (pathname === "/api/logout" && request.method === "POST") {
      return json(
        { ok: true },
        200,
        { "set-cookie": sessionCookieHeader(request, "", 0) }
      );
    }

    // ---- List summaries for /lists/ index ----
    if (pathname === "/api/lists" && request.method === "GET") {
      const summaries = {};
      await Promise.all(
        SLUGS.map(async (slug) => {
          const doc = await loadList(request, env, slug);
          if (!doc) return;
          const items = Array.isArray(doc.items) ? doc.items : [];
          const limit = PUBLIC_LIMITS[slug];
          const publicCount = limit ? Math.min(items.length, limit) : items.length;
          summaries[slug] = {
            count: publicCount,
            topTitle: items[0]?.title || "",
            synced: doc.synced || "",
            covers: items.slice(0, 6).map((it) => it.cover).filter(Boolean),
          };
        })
      );
      return json({ lists: summaries });
    }

    // ---- Single list GET / PUT ----
    const listMatch = pathname.match(/^\/api\/lists\/([a-z0-9-]+)$/);
    if (listMatch) {
      const slug = listMatch[1];
      if (!ALLOWED_SLUGS.has(slug)) return json({ error: "Unknown list." }, 404);

      if (request.method === "GET") {
        const doc = await loadList(request, env, slug);
        if (!doc) return json({ error: "List not found." }, 404);
        const limit = PUBLIC_LIMITS[slug];
        if (limit && !(await isOwner(request, env))) {
          return json({ ...doc, items: (doc.items || []).slice(0, limit) });
        }
        return json(doc);
      }

      if (request.method === "PUT") {
        if (!(await isOwner(request, env))) {
          return json({ error: "Owner login required." }, 401);
        }
        if (!env.LISTS_KV) {
          return json({ error: "LISTS_KV binding is not configured in Cloudflare Workers yet." }, 503);
        }
        let body;
        try {
          body = await request.json();
        } catch {
          return json({ error: "Invalid JSON body." }, 400);
        }
        const items = sanitizeItems(body?.items);
        if (!items) return json({ error: "Invalid items array." }, 400);

        const existing = (await loadList(request, env, slug)) || {};
        const synced = new Date().toISOString().slice(0, 10);
        const doc = {
          title: existing.title || slug,
          description: existing.description || "",
          synced,
          items,
        };
        await env.LISTS_KV.put(`list:${slug}`, JSON.stringify(doc));
        return json({ ok: true, synced, count: items.length });
      }

      return json({ error: "Method not allowed." }, 405);
    }

    // ---- Cover art upload (owner) & serve (public) ----
    const uploadMatch = pathname.match(/^\/api\/covers\/([a-z0-9-]+)$/);
    if (uploadMatch && request.method === "POST") {
      const slug = uploadMatch[1];
      if (!ALLOWED_SLUGS.has(slug)) return json({ error: "Unknown list." }, 404);
      if (!(await isOwner(request, env))) return json({ error: "Owner login required." }, 401);
      if (!env.LISTS_KV) return json({ error: "LISTS_KV binding is not configured yet." }, 503);

      const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
        return json({ error: "Unsupported image type. Use JPEG, PNG, WebP, or GIF." }, 415);
      }
      const buf = await request.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > MAX_COVER_BYTES) {
        return json({ error: "Image must be under 2 MB." }, 413);
      }

      const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      await env.LISTS_KV.put(`cover:${slug}:${id}`, buf, { metadata: { contentType } });
      return json({ url: `/api/covers/${slug}/${id}` });
    }

    const coverMatch = pathname.match(/^\/api\/covers\/([a-z0-9-]+)\/([a-f0-9]+)$/);
    if (coverMatch && request.method === "GET") {
      const [, slug, id] = coverMatch;
      if (!ALLOWED_SLUGS.has(slug) || !env.LISTS_KV) return new Response("Not found", { status: 404 });
      const { value, metadata } = await env.LISTS_KV.getWithMetadata(`cover:${slug}:${id}`, "arrayBuffer");
      if (!value) return new Response("Not found", { status: 404 });
      return new Response(value, {
        headers: {
          "content-type": metadata?.contentType || "image/jpeg",
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    }

    return json({ error: "Not found." }, 404);
  },
};
