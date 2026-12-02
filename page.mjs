/**
 * Serves the app page ("/") with the most recently published snapshot injected,
 * so everyone who opens or refreshes the site sees the latest schedule.
 * The page template itself is the static file /index.html (a request for /index.html is served as a plain file).
 */
import { getStore } from "@netlify/blobs";

export default async (req) => {
  const origin = new URL(req.url).origin;
  const tpl = await fetch(`${origin}/index.html`, { headers: { "cache-control": "no-cache" } });
  let html = await tpl.text();
  try {
    const snap = await getStore({ name: "ppsu", consistency: "strong" }).get("snap");
    if (snap) {
      html = html.replace(/(<script id="snap"[^>]*>)\{[\s\S]*?(<\/script>)/, (_m, a, b) => a + snap + b);
    }
  } catch (e) {
    // no published snapshot yet (or storage unavailable): serve the built-in one
  }
  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
};

export const config = { path: "/" };
