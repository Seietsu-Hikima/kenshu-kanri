// 画像（/_blob/<id>）を、ログイン中の人の権限で Supabase の非公開置き場から取り出す係。
importScripts("/config.js");
const CFG = self.KK_CONFIG;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.startsWith("/_blob/")) return;
  const id = u.pathname.slice("/_blob/".length);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) { e.respondWith(new Response("not found", { status: 404 })); return; }
  e.respondWith(getBlob(e, id));
});

async function askToken(e) {
  let c = e.clientId ? await self.clients.get(e.clientId) : null;
  if (!c) { const all = await self.clients.matchAll({ type: "window" }); c = all[0]; }
  if (!c) return null;
  return new Promise((res) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => res(null), 5000);
    ch.port1.onmessage = (ev) => { clearTimeout(t); res(ev.data && ev.data.token); };
    c.postMessage({ type: "kk-token" }, [ch.port2]);
  });
}

async function getBlob(e, id) {
  const token = await askToken(e);
  if (!token) return new Response("unauthorized", { status: 401 });
  const r = await fetch(`${CFG.supabaseUrl}/storage/v1/object/authenticated/${CFG.bucket}/${id}`, {
    headers: { Authorization: "Bearer " + token, apikey: CFG.supabaseKey },
  });
  return new Response(r.body, {
    status: r.status,
    headers: {
      "Content-Type": r.headers.get("Content-Type") || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
