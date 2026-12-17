// Claude 版 (kenshu-kanri.html) から Vercel 版 (web/index.html) を作るスクリプト。
// 使い方: node build-web.js
// Claude 版を直したら、これを実行してから Vercel に公開し直します。
const fs = require("fs");
const path = require("path");

let src = fs.readFileSync(path.join(__dirname, "kenshu-kanri.html"), "utf8");

// Vercel 版では Claude の共有メニューなどが無いので、説明文を差し替える。
// [置き換え前, 置き換え後, 何か所あるはずか]
const REPLACE = [
  ["画面上部の「共有」から相手を招待します。", "持ち主に、使う人のメールアドレスと権限を伝えて、利用者名簿に追加してもらいます。", 2],
  ["\"招待された人は、届いたリンクから同じアプリを開けます。\"", "\"追加された人は、研修管理帳のURLを開いて自分のメールアドレスでログインします（届いたメールのリンクを押すだけです）。\"", 1],
  ["名前は、それぞれのClaudeのアカウントから自動で表示されます。", "名前は、利用者名簿に登録された名前で表示されます。", 2],
  ["人の招待や権限の変更（画面上部の「共有」メニューから）", "人の追加や権限の変更（利用者名簿で）", 1],
  ["人を招待したり権限を変えたりするのは、画面上部の「共有」メニューから行います。", "人を追加したり権限を変えたりするのは、持ち主が利用者名簿（Supabase）で行います。", 1],
  ["閲覧のみの人はアプリに記録が残らないため、ここには表示されません。「共有」メニューで確認してください", "閲覧のみの人はアプリに記録が残らないため、ここには表示されません。利用者名簿で確認してください", 1],
  ["などは、権限が分からないことがあります。「共有」メニューで確認してください。", "などは、権限が分からないことがあります。利用者名簿で確認してください。", 1],
  ["招待されてまだ開いていない人と、閲覧のみの人は「共有」メニューで確認してください。", "名簿に追加されてまだ開いていない人と、閲覧のみの人は利用者名簿で確認してください。", 1],
  ["実際にできるかどうかは、Claudeの共有設定で決まります。", "実際にできるかどうかは、利用者名簿の権限で決まります。", 1],
  ["q:\"「Claudeによる読み取りが許可されていません」と出ます\",a:\"このページでClaudeの読み取りを使う許可が切れています。ページの権限（Permissions）の画面で、読み取りを許可してください。\"",
   "q:\"「Claudeによる読み取りが使えません」と出ます\",a:\"AIによる読み取りの設定（APIキー）がまだ済んでいないか、使える量の上限に達しています。持ち主に確認してください。\"", 1],
  ["not_granted:\"Claudeによる読み取りが許可されていません。\"", "not_granted:\"Claudeによる読み取りが使えません（AIの設定がまだ済んでいません）。持ち主に確認してください。\"", 1],
  ["（Claudeアプリが開いているときに作成）", "", 1],
  // Googleカレンダー（Vercel 版は Google アカウントで直接つなぐ）
  ["needs_reauth:\"Googleカレンダーの接続が切れています。claude.ai の 設定 → コネクタ から Google Calendar を接続し直してください。\"",
   "needs_reauth:\"Googleカレンダーの許可が切れました。「許可して読み込む」を押してください。\"", 1],
  ["server_not_connected:\"Googleカレンダーが接続されていません。claude.ai の 設定 → コネクタ で Google Calendar を追加すると、研修の予定を自動で取り込めます。\"",
   "server_not_connected:\"Googleカレンダー連携の設定がまだ済んでいません。\"", 1],
  ["approval_required:\"Googleカレンダーを読むには許可が必要です。\"",
   "approval_required:\"Googleカレンダーの研修予定を取り込むには、Googleアカウントでの許可が必要です（1時間ごとに確認します）。\"", 1],
];
for (const [from, to, n] of REPLACE) {
  const count = src.split(from).length - 1;
  if (count !== n) { console.error(`置き換えの数が違います（${count}件／予定${n}件）: ${from.slice(0, 40)}…`); process.exit(1); }
  src = src.split(from).join(to);
}

// 地図：Claude 版は自動作成した地図画像を使う。Vercel 版では、まだ画像が無いときに Google マップを埋め込む。
const MAP_WAIT = 'return `<div class="mm-wait"><span>地図を準備中です</span><small>住所を登録・変更すると、1時間ほどで自動で地図が出ます。</small></div>`;';
if (!src.includes(MAP_WAIT)) { console.error("地図の部分が見つかりません"); process.exit(1); }
src = src.replace(MAP_WAIT,
  'return `<div class="minimap"><iframe title="${esc(c.name)}の地図" src="https://maps.google.com/maps?q=${encodeURIComponent(a)}&z=15&output=embed" style="border:0;width:100%;height:100%" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>`;');

const head = [
  "<!doctype html>",
  '<html lang="ja"><head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
  '<script src="/config.js"></script>',
  '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js"></script>',
  '<script src="https://accounts.google.com/gsi/client" async defer></script>',
  '<script src="/shim.js"></script>',
  "</head><body>",
].join("\n");

const out = head + "\n" + src + "\n</body></html>\n";
fs.writeFileSync(path.join(__dirname, "web", "index.html"), out);
console.log("web/index.html を作りました (" + out.length + " 文字)");
