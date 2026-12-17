/* 研修管理帳 Vercel 版：Claude の機能 (window.claude.use) の代わりを Supabase で用意する部品。
   アプリ本体 (index.html) は Claude 版とほぼ同じプログラムのまま動きます。 */
(function () {
  "use strict";
  const CFG = self.KK_CONFIG;
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" },
  });
  window.kkSupabase = sb;

  /* ---------- 画像係 (sw.js) へログイン情報を渡す ---------- */
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (e) => {
      if (!e.data || e.data.type !== "kk-token" || !e.ports[0]) return;
      sb.auth.getSession().then(({ data }) => e.ports[0].postMessage({ token: data.session ? data.session.access_token : null }));
    });
    navigator.serviceWorker.startMessages && navigator.serviceWorker.startMessages();
  }
  async function swReady() {
    if (!("serviceWorker" in navigator)) return;
    try {
      await navigator.serviceWorker.register("/sw.js");
      if (navigator.serviceWorker.controller) return;
      await Promise.race([
        new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
    } catch (e) { console.warn("service worker", e); }
  }

  /* ---------- ログイン画面 ---------- */
  const css = `
  #kk-login{position:fixed;inset:0;z-index:99999;background:#f3f6f9;display:flex;align-items:center;justify-content:center;font-family:"Noto Sans JP",system-ui,sans-serif;color:#2a3442}
  #kk-login .box{background:#fff;border:1px solid #dde5ee;border-left:4px solid #1f6fb2;border-radius:12px;padding:28px;width:min(420px,92vw);box-shadow:0 4px 18px rgba(0,0,0,.06)}
  #kk-login h1{margin:0 0 6px;font-size:22px}
  #kk-login p{margin:6px 0 14px;font-size:14px;color:#6a7686;line-height:1.7}
  #kk-login input{width:100%;box-sizing:border-box;font-size:16px;padding:10px 12px;border:1px solid #c9d4e0;border-radius:8px}
  #kk-login button{margin-top:12px;width:100%;font-size:15px;font-weight:700;padding:11px;border:0;border-radius:8px;background:#1f6fb2;color:#fff;cursor:pointer}
  #kk-login button.sub{background:#eef3f8;color:#2a3442;font-weight:500}
  #kk-login button:disabled{opacity:.6;cursor:default}
  #kk-login .msg{margin-top:12px;font-size:14px;line-height:1.7}
  #kk-login .msg.err{color:#b3261e} #kk-login .msg.ok{color:#1b7a3d}
  #kk-logout{position:fixed;left:8px;bottom:6px;z-index:9000;font-size:11px;color:#6a7686;background:transparent;border:0;cursor:pointer;padding:4px;opacity:.75}
  #kk-logout:hover{opacity:1;text-decoration:underline}`;
  function onBody(fn) { if (document.body) fn(); else document.addEventListener("DOMContentLoaded", fn, { once: true }); }
  onBody(() => { const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); });

  function overlay(html) {
    onBody(() => {
      let el = document.getElementById("kk-login");
      if (!el) { el = document.createElement("div"); el.id = "kk-login"; document.body.appendChild(el); }
      el.innerHTML = `<div class="box">${html}</div>`;
    });
  }
  function hideOverlay() { const el = document.getElementById("kk-login"); if (el) el.remove(); }
  function showLogin(note) {
    overlay(`<h1>研修管理帳</h1><p>登録されたメールアドレスを入れてください。ログイン用のリンクをメールでお送りします。</p>
      <form id="kk-form"><input id="kk-email" type="email" autocomplete="email" required placeholder="name@example.jp">
      <button type="submit" id="kk-send">ログインのリンクを送る</button></form><div class="msg" id="kk-msg">${note || ""}</div>`);
    onBody(() => {
      const f = document.getElementById("kk-form");
      f.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const email = document.getElementById("kk-email").value.trim().toLowerCase();
        const btn = document.getElementById("kk-send"), msg = document.getElementById("kk-msg");
        btn.disabled = true; msg.className = "msg"; msg.textContent = "送っています…";
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + "/" } });
        btn.disabled = false;
        if (error) {
          msg.className = "msg err";
          const m = String(error.message || "");
          msg.textContent = /database error|登録されていません|not allowed|signups/i.test(m)
            ? "このメールアドレスは登録されていません。管理者に追加を頼んでください。"
            : /rate|too many|security purposes/i.test(m)
              ? "短い間に何度も送ったため、少し時間をおいてからもう一度お試しください。"
              : "送れませんでした：" + m;
          return;
        }
        msg.className = "msg ok";
        msg.textContent = `${email} にメールを送りました。メールの中のリンクを、このパソコンで開いてください。`;
      });
    });
  }
  async function logout() { try { await sb.auth.signOut(); } catch (e) {} location.replace("/"); }
  window.kkLogout = logout;

  /* ---------- 起動：ログインを待つ ---------- */
  let me = null;
  const ready = (async () => {
    let { data: { session } } = await sb.auth.getSession();
    if (!session) {
      showLogin();
      session = await new Promise((res) => {
        const { data } = sb.auth.onAuthStateChange((_ev, s) => { if (s) { data.subscription.unsubscribe(); res(s); } });
      });
    }
    // URL に残ったログイン用の文字を消す
    if (location.hash && /access_token|error_description/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
    const { data, error } = await sb.rpc("whoami");
    if (error || !data) {
      overlay(`<h1>研修管理帳</h1><p>${esc(session.user.email || "")} は、まだ利用者として登録されていません。管理者に追加を頼んでください。</p><button class="sub" onclick="kkLogout()">別のメールアドレスでログインする</button>`);
      return new Promise(() => {});
    }
    me = data;
    hideOverlay();
    onBody(() => {
      const b = document.createElement("button"); b.id = "kk-logout"; b.type = "button";
      b.textContent = `ログアウト（${me.name || me.email}）`; b.onclick = logout; document.body.appendChild(b);
    });
    sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.replace("/"); });
    await swReady();
    startRealtime();
    return me;
  })();
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  /* ---------- db（Claude 版と同じ使い方） ---------- */
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const split = (p) => { const i = p.lastIndexOf("/"); return [p.slice(0, i), p.slice(i + 1)]; };
  const cols = new Map();     // col -> {docs:Map, loaded, loading, listeners:Set}
  const docLs = new Map();    // path -> Set(listener)
  const pending = new Map();  // path -> 書き込み中の数
  function colOf(col) {
    let s = cols.get(col);
    if (!s) { s = { docs: new Map(), loaded: false, loading: null, listeners: new Set() }; cols.set(col, s); }
    return s;
  }
  async function loadCol(col) {
    const s = colOf(col);
    if (s.loaded) return s;
    if (!s.loading) {
      s.loading = (async () => {
        const page = 1000;
        for (let from = 0; ; from += page) {
          const { data, error } = await sb.from("docs").select("id,data").eq("col", col).order("id").range(from, from + page - 1);
          if (error) throw error;
          data.forEach((r) => { if (!s.docs.has(r.id)) s.docs.set(r.id, r.data); });
          if (data.length < page) break;
        }
        s.loaded = true;
      })().catch((e) => { s.loading = null; throw e; });
    }
    await s.loading;
    return s;
  }
  const meta = (pw) => ({ fromCache: false, hasPendingWrites: !!pw });
  function docSnap(id, v, pw) {
    return { id, exists: v !== undefined, data: () => (v === undefined ? undefined : clone(v)), metadata: meta(pw) };
  }
  function colSnap(s, pw) {
    const docs = [...s.docs.entries()].map(([id, v]) => docSnap(id, v, pw));
    return { docs, size: docs.length, empty: !docs.length, metadata: meta(pw), forEach: (f) => docs.forEach(f) };
  }
  function emit(col, pw) {
    const s = cols.get(col); if (!s || !s.loaded) return;
    s.listeners.forEach((l) => { try { l(colSnap(s, pw)); } catch (e) { console.error(e); } });
    docLs.forEach((set, path) => {
      const [c, id] = split(path); if (c !== col) return;
      const v = s.docs.get(id);
      set.forEach((l) => { try { l(docSnap(id, v, pw)); } catch (e) { console.error(e); } });
    });
  }
  function startRealtime() {
    sb.channel("kk-docs")
      .on("postgres_changes", { event: "*", schema: "public", table: "docs" }, (p) => {
        if (p.eventType === "DELETE") {
          const path = p.old && p.old.path; if (!path || pending.get(path)) return;
          const [col, id] = split(path); const s = cols.get(col);
          if (s && s.loaded && s.docs.has(id)) { s.docs.delete(id); emit(col); }
        } else {
          const r = p.new; if (!r || pending.get(r.path)) return;
          const s = cols.get(r.col);
          if (s && s.loaded) { s.docs.set(r.id, r.data); emit(r.col); }
        }
      })
      .subscribe();
  }
  function dbError(e) {
    const m = String((e && e.message) || "");
    const x = new Error(m || "保存できませんでした");
    x.code = (e && e.code === "42501") || /row-level security|permission/i.test(m) ? "invalid_argument" : "unavailable";
    return x;
  }
  async function write(path, applyLocal, remote) {
    const [col, id] = split(path);
    const s = await loadCol(col);
    const had = s.docs.has(id), prev = s.docs.get(id);
    applyLocal(s, id, prev);
    pending.set(path, (pending.get(path) || 0) + 1);
    emit(col, true);
    try {
      const { error } = await remote();
      if (error) throw error;
    } catch (e) {
      if (had) s.docs.set(id, prev); else s.docs.delete(id);
      emit(col);
      throw dbError(e);
    } finally {
      const n = (pending.get(path) || 1) - 1;
      if (n) pending.set(path, n); else pending.delete(path);
    }
    emit(col);
  }
  function docRef(path) {
    const [col, id] = split(path);
    return {
      id, path,
      async get() { const s = await loadCol(col); return docSnap(id, s.docs.get(id)); },
      onSnapshot(cb, err) {
        let set = docLs.get(path); if (!set) { set = new Set(); docLs.set(path, set); }
        set.add(cb);
        loadCol(col).then((s) => { if (set.has(cb)) cb(docSnap(id, s.docs.get(id))); }, (e) => err && err(dbError(e)));
        return () => set.delete(cb);
      },
      set(data) {
        const v = clone(data) || {};
        return write(path, (s) => s.docs.set(id, v), () => sb.from("docs").upsert({ path, col, id, data: v, updated_at: new Date().toISOString() }));
      },
      update(patch) {
        const p = clone(patch) || {};
        return write(path, (s, _id, prev) => s.docs.set(id, { ...(prev || {}), ...p }), () => sb.rpc("doc_update", { p_path: path, p_patch: p }));
      },
      delete() {
        return write(path, (s) => s.docs.delete(id), () => sb.from("docs").delete().eq("path", path));
      },
    };
  }
  function colRef(col) {
    return {
      id: split(col)[1] || col, path: col,
      doc: (id) => docRef(col + "/" + id),
      async get() { return colSnap(await loadCol(col)); },
      onSnapshot(cb, err) {
        const s = colOf(col); s.listeners.add(cb);
        loadCol(col).then(() => { if (s.listeners.has(cb)) cb(colSnap(s)); }, (e) => err && err(dbError(e)));
        return () => s.listeners.delete(cb);
      },
    };
  }
  const db = Object.freeze({ doc: docRef, collection: colRef });

  /* ---------- user ---------- */
  const ROLE_NAMES = { owner: ["owner"], editor: ["editor"], contrib: ["contributor"], viewer: ["viewer"] };
  const user = Object.freeze({
    async id() { return me.id; },
    async me() { return { id: me.id, name: me.name || me.email, email: me.email, isOwner: me.role === "owner", canEdit: me.role === "owner" || me.role === "editor" }; },
    async can(what) { if (what === "data.write" || what === "assets.upload") return me.role !== "viewer"; return true; },
    async profiles(ids) {
      const { data, error } = await sb.from("app_users").select("email,name,role,legacy_id,user_id");
      if (error) throw error;
      const out = {};
      (data || []).forEach((u) => {
        const p = { name: u.name || u.email, roles: ROLE_NAMES[u.role] || [] };
        if (u.legacy_id) out[u.legacy_id] = p;
        if (u.user_id) out[u.user_id] = p;
      });
      const res = {};
      (ids || []).forEach((id) => { res[id] = out[id] || {}; });
      return res;
    },
  });

  /* ---------- assets（画像） ---------- */
  function newId() { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, "0")).join(""); }
  const assets = Object.freeze({
    async upload(blob) {
      const id = newId();
      const type = blob.type || "application/octet-stream";
      const { error } = await sb.storage.from(CFG.bucket).upload(id, blob, { contentType: type, upsert: false });
      if (error) throw dbError(error);
      return { id, url: "/_blob/" + id, sizeBytes: blob.size, contentType: type };
    },
    async delete(id) {
      const { error } = await sb.storage.from(CFG.bucket).remove([id]);
      if (error) throw dbError(error);
    },
    async list() {
      const { data, error } = await sb.storage.from(CFG.bucket).list("", { limit: 1000 });
      if (error) throw dbError(error);
      return { assets: (data || []).map((o) => ({ id: o.name, url: "/_blob/" + o.name, sizeBytes: (o.metadata || {}).size, contentType: (o.metadata || {}).mimetype })), usage: {} };
    },
  });

  /* ---------- downloads（ファイル保存） ---------- */
  const downloads = Object.freeze({
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: /\.csv$/i.test(filename) ? "text/csv;charset=utf-8" : "application/octet-stream" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = filename || "download";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return { saved: true };
    },
  });

  /* ---------- sample（AI 読み取り：/api/sample 経由で Claude を呼ぶ） ---------- */
  const codeErr = (code, message) => { const e = new Error(message || code); e.code = code; return e; };
  function blobToB64(blob) {
    return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(",")[1] || ""); fr.onerror = rej; fr.readAsDataURL(blob); });
  }
  // 送れる大きさ（Vercel は 1 回 4.5MB まで）に収めるため、大きい画像は縮める
  async function shrink(blob) {
    if (blob.size < 1.2e6 && /^image\/(jpeg|png|webp|gif)$/.test(blob.type)) return blob;
    const bmp = await createImageBitmap(blob);
    const s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    return await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.85));
  }
  async function askAI(input, opts) {
    opts = opts || {};
    const { data } = await sb.auth.getSession();
    const token = data.session && data.session.access_token;
    if (!token) throw codeErr("not_granted");
    const images = [];
    for (const b of opts.images || []) { const s = await shrink(b); images.push({ type: s.type || "image/jpeg", b64: await blobToB64(s) }); }
    let r;
    try {
      r = await fetch("/api/sample", {
        method: "POST", signal: opts.signal,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ input, images }),
      });
    } catch (e) {
      if (e && e.name === "AbortError") throw codeErr("cancelled");
      throw codeErr("upstream_error");
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw codeErr(j.code || (r.status === 413 ? "image_rejected" : "upstream_error"));
    return { text: j.text || "", truncated: !!j.truncated };
  }
  function parseJsonText(t) {
    let s = String(t || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try { return JSON.parse(s); } catch (e) {}
    const i = s.search(/[{[]/), j = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
    if (i >= 0 && j > i) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) {} }
    throw codeErr("parse_error", "AIの答えを読み取れませんでした");
  }
  let aiInfo = null;
  async function sampleNs() {
    if (!aiInfo) aiInfo = fetch("/api/sample").then((r) => r.json()).catch(() => ({ configured: false }));
    const info = await aiInfo;
    if (!info.configured || me.role === "viewer") return null;
    const fn = (input, opts) => askAI(input, opts);
    fn.json = async (input, opts) => parseJsonText((await askAI(input, opts)).text);
    fn.limits = async () => ({ images: { maxCount: info.maxImages || 5 } });
    return Object.freeze(fn);
  }

  /* ---------- mcp（Googleカレンダー：Googleアカウントで直接読む） ---------- */
  const GSCOPE = "https://www.googleapis.com/auth/calendar.readonly";
  const GKEY = "kk-gcal-token";
  let gTok = null; try { gTok = JSON.parse(sessionStorage.getItem(GKEY) || "null"); } catch (e) {}
  const gValid = () => !!(gTok && gTok.exp > Date.now() + 60000);
  let gClient = null;
  function requestGoogleToken() {
    return new Promise((res, rej) => {
      const ga = window.google && window.google.accounts && window.google.accounts.oauth2;
      if (!ga) return rej(codeErr("server_unavailable"));
      if (!gClient) gClient = ga.initTokenClient({ client_id: CFG.googleClientId, scope: GSCOPE, callback: () => {} });
      gClient.callback = (r) => {
        if (!r || r.error || !r.access_token) return rej(codeErr("approval_required"));
        gTok = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
        try { sessionStorage.setItem(GKEY, JSON.stringify(gTok)); } catch (e) {}
        res(gTok.token);
      };
      gClient.error_callback = () => rej(codeErr("approval_required"));
      gClient.requestAccessToken({ prompt: "", login_hint: me.email });
    });
  }
  async function listEvents(token, input) {
    const toIso = (s) => (s ? new Date(s).toISOString() : undefined);
    const p = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: String(Math.min(250, input.pageSize || 250)) });
    if (input.startTime) p.set("timeMin", toIso(input.startTime));
    if (input.endTime) p.set("timeMax", toIso(input.endTime));
    if (input.fullText) p.set("q", input.fullText);
    const r = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events?" + p, { headers: { Authorization: "Bearer " + token } });
    if (r.status === 401) { gTok = null; sessionStorage.removeItem(GKEY); throw codeErr("needs_reauth"); }
    if (!r.ok) throw codeErr("tool_error");
    const j = await r.json();
    return { payload: { events: j.items || [] }, cache: { storedAt: Date.now() } };
  }
  const mcp = Object.freeze({
    // ボタンを押したときに呼ばれる（必要なら Google の許可画面を出す）
    callTool(server, tool, input) {
      if (tool !== "list_events") return Promise.reject(codeErr("tool_error"));
      const tok = gValid() ? Promise.resolve(gTok.token) : requestGoogleToken(); // 押した直後に許可画面を出すため await しない
      return tok.then((t) => listEvents(t, input || {}));
    },
    // 画面を開いている間、定期的に読み直す（許可が無いときは「許可が必要」と伝える）
    watchTool(server, tool, input, handler, opts) {
      let stopped = false;
      const run = async () => {
        if (stopped) return;
        if (!gValid()) { handler({ type: "error", error: { code: "approval_required" } }); return; }
        try { handler({ type: "data", result: await listEvents(gTok.token, input || {}) }); }
        catch (e) { handler({ type: "error", error: { code: (e && e.code) || "tool_error" } }); }
      };
      run();
      const t = setInterval(run, (opts && opts.refetchInterval) || 300000);
      return () => { stopped = true; clearInterval(t); };
    },
  });

  /* ---------- window.claude の代わり ---------- */
  window.claude = Object.freeze({
    async use(name) {
      await ready;
      switch (name) {
        case "db": return db;
        case "user": return user;
        case "assets": return assets;
        case "downloads": return downloads;
        case "sample": return sampleNs();
        case "mcp": return CFG.googleClientId ? mcp : null;
        default: return null;
      }
    },
  });
})();
