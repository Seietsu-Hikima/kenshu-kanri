// Claude 版 (kenshu-kanri.html) から Vercel 版 (web/index.html) を作るスクリプト。
// 使い方: node build-web.js
// Claude 版を直したら、これを実行してから Vercel に公開し直します。
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "kenshu-kanri.html"), "utf8");

const head = [
  "<!doctype html>",
  '<html lang="ja"><head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
  '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
  '<script src="/config.js"></script>',
  '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js"></script>',
  '<script src="/shim.js"></script>',
  "</head><body>",
].join("\n");

const out = head + "\n" + src + "\n</body></html>\n";
fs.writeFileSync(path.join(__dirname, "web", "index.html"), out);
console.log("web/index.html を作りました (" + out.length + " 文字)");
