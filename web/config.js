// 研修管理帳 Vercel 版の接続先。ここに書くのは「公開してよい値」だけです。
// データは Supabase 側の権限ルール (RLS) で守られています。秘密の鍵（Claude の API キーなど）は絶対に書かないこと。
self.KK_CONFIG = {
  supabaseUrl: "https://ayoqmiaexajxlcjzfree.supabase.co",
  supabaseKey: "sb_publishable_Ypo9KiG_p68yZdLnWW-Lmw_DepbOf3f",
  bucket: "blobs",
  // Googleカレンダー連携用の OAuth クライアント ID（公開してよい値）。空のときはカレンダー連携を出さない。
  googleClientId: "236515872768-cd9j0a1obejturgu3pe9raj4vumbv1h3.apps.googleusercontent.com",
};
