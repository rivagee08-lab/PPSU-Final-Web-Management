/**
 * PPSU Game Management - API (Netlify Function, v2)
 * Handles /api/* : shared database, publishing, admin check, umpire sign-in.
 * Data lives in Netlify Blobs (no extra service to set up).
 */
import { getStore } from "@netlify/blobs";
import { timingSafeEqual } from "node:crypto";

// Hash the app uses for the built-in "PPSU" umpire-manager login.
const DEFH = "c95b691ed7ecb9c3362c4f441cc9374c181d347e6750a9daf8a3cc5ba1e33863";
const COLLECTIONS = new Set(["pbmatch", "pbump", "pbck"]); // live matches, umpire accounts, check-ins
const MAX_BODY = 6 * 1024 * 1024;

const store = () => getStore({ name: "ppsu", consistency: "strong" });

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const adminKey = () => process.env.ADMIN_KEY || "";
const isAdmin = (req) => {
  const k = adminKey();
  return !!k && same(req.headers.get("x-admin-key") || "", k);
};
const isManager = (req) => same(req.headers.get("x-pb-mgr") || "", DEFH);

const docKey = (col, id) => `db/${col}/${encodeURIComponent(id)}`;

async function listDocs(s, col) {
  const prefix = `db/${col}/`;
  const { blobs } = await s.list({ prefix });
  const docs = await Promise.all(
    blobs.map(async (b) => {
      const data = await s.get(b.key, { type: "json" });
      return data === null ? null : { id: decodeURIComponent(b.key.slice(prefix.length)), data };
    })
  );
  return docs.filter(Boolean);
}

const stripHash = (data) => {
  if (!data || typeof data !== "object") return data;
  const { h, ...rest } = data; // eslint-disable-line no-unused-vars
  return rest;
};

async function readBody(req) {
  const txt = await req.text();
  if (txt.length > MAX_BODY) throw Object.assign(new Error("Request too large."), { status: 413 });
  try { return txt ? JSON.parse(txt) : {}; } catch { throw Object.assign(new Error("Invalid JSON."), { status: 400 }); }
}

export default async (req) => {
  try {
    const url = new URL(req.url);
    const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    const route = parts[0] || "";
    const method = req.method.toUpperCase();
    const s = store();

    if (route === "version" && method === "GET") {
      const meta = (await s.get("meta", { type: "json" })) || {};
      return json({ ts: meta.ts || 0 });
    }

    if (route === "auth" && method === "POST") {
      if (!adminKey()) return json({ ok: false, error: "ADMIN_KEY is not set for this site." }, 503);
      return isAdmin(req) ? json({ ok: true }) : json({ ok: false, error: "Wrong key." }, 401);
    }

    if (route === "publish" && method === "POST") {
      if (!adminKey()) return json({ error: "ADMIN_KEY is not set for this site." }, 503);
      if (!isAdmin(req)) return json({ error: "Administrator key required." }, 401);
      const body = await readBody(req);
      if (typeof body.snap !== "string") return json({ error: "No snapshot received." }, 400);
      let parsed;
      try { parsed = JSON.parse(body.snap); } catch { return json({ error: "Snapshot is not valid." }, 400); }
      const ts = Number(parsed && parsed.ts) || Date.now();
      await s.set("snap", body.snap);
      await s.setJSON("meta", { ts });
      return json({ ok: true, ts });
    }

    if (route === "ump-login" && method === "POST") {
      const { key, h } = await readBody(req);
      if (typeof key !== "string" || typeof h !== "string") return json({ ok: false }, 400);
      const docs = await listDocs(s, "pbump");
      const hit = docs.find((d) => d.data && d.data.key === key && d.data.h === h);
      if (!hit) return json({ ok: false }, 200);
      return json({ ok: true, user: { id: hit.id, name: hit.data.name, court: hit.data.court || 0 } });
    }

    if (route === "db") {
      const col = parts[1];
      const id = parts[2];
      if (!COLLECTIONS.has(col)) return json({ error: "Unknown collection." }, 404);
      const privileged = isAdmin(req) || isManager(req);
      const canWrite = col !== "pbump" || privileged; // umpire accounts: organizer or umpire manager only

      if (!id) {
        if (method !== "GET") return json({ error: "Method not allowed." }, 405);
        let docs = await listDocs(s, col);
        if (col === "pbump" && !privileged) docs = docs.map((d) => ({ id: d.id, data: stripHash(d.data) }));
        return json({ docs });
      }

      const key = docKey(col, id);
      if (method === "GET") {
        const data = await s.get(key, { type: "json" });
        if (data === null) return json({ exists: false, data: null });
        return json({ exists: true, data: col === "pbump" && !privileged ? stripHash(data) : data });
      }
      if (!canWrite) return json({ error: "Not allowed." }, 403);
      if (method === "PUT") {
        const { data } = await readBody(req);
        if (!data || typeof data !== "object") return json({ error: "Missing data." }, 400);
        await s.setJSON(key, data);
        return json({ ok: true });
      }
      if (method === "PATCH") {
        const { data } = await readBody(req);
        if (!data || typeof data !== "object") return json({ error: "Missing data." }, 400);
        const old = (await s.get(key, { type: "json" })) || {};
        await s.setJSON(key, { ...old, ...data });
        return json({ ok: true });
      }
      if (method === "DELETE") {
        await s.delete(key);
        return json({ ok: true });
      }
      return json({ error: "Method not allowed." }, 405);
    }

    return json({ error: "Not found." }, 404);
  } catch (e) {
    return json({ error: e && e.message ? e.message : "Server error." }, (e && e.status) || 500);
  }
};

export const config = { path: "/api/*" };
