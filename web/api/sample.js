// AI 読み取りの窓口（Vercel のサーバー側で動く）。
// Claude の API キーは Vercel の環境変数 ANTHROPIC_API_KEY にだけ置き、画面には出さない。
// 研修管理帳にログインしていて、閲覧のみ以外の権限がある人だけが使える。
import Anthropic from "@anthropic-ai/sdk";

const SB_URL = "https://ayoqmiaexajxlcjzfree.supabase.co";
const SB_KEY = "sb_publishable_Ypo9KiG_p68yZdLnWW-Lmw_DepbOf3f"; // 公開してよい鍵
const MODEL = "claude-opus-5-5";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGES = 5;

const fail = (res, status, code) => res.status(status).json({ code });

async function whoami(authHeader) {
  const r = await fetch(`${SB_URL}/rest/v1/rpc/whoami`, {
    method: "POST",
    headers: { apikey: SB_KEY, Authorization: authHeader, "Content-Type": "application/json" },
    body: "{}",
  });
  if (!r.ok) return null;
  return r.json();
}

function buildMessages(input, images) {
  const imageBlocks = images.map((im) => ({
    type: "image",
    source: { type: "base64", media_type: im.type, data: im.b64 },
  }));
  if (typeof input === "string") {
    return [{ role: "user", content: [...imageBlocks, { type: "text", text: input }] }];
  }
  if (!Array.isArray(input) || !input.length) return null;
  const msgs = input
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content }));
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") return null;
  const last = msgs[msgs.length - 1];
  last.content = [...imageBlocks, { type: "text", text: last.content }];
  return msgs;
}

export default async function handler(req, res) {
  const configured = !!process.env.ANTHROPIC_API_KEY;
  if (req.method === "GET") return res.status(200).json({ configured, maxImages: MAX_IMAGES });
  if (req.method !== "POST") return fail(res, 405, "method_not_allowed");
  if (!configured) return fail(res, 503, "not_granted");

  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return fail(res, 401, "not_granted");
  const me = await whoami(auth).catch(() => null);
  if (!me || me.role === "viewer") return fail(res, 403, "not_granted");

  const body = req.body || {};
  const images = Array.isArray(body.images) ? body.images : [];
  if (images.length > MAX_IMAGES) return fail(res, 400, "image_rejected");
  for (const im of images) {
    if (!im || !IMAGE_TYPES.has(im.type) || typeof im.b64 !== "string" || !im.b64) return fail(res, 400, "image_rejected");
  }
  const messages = buildMessages(body.input, images);
  if (!messages) return fail(res, 400, "bad_input");

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      messages,
    });
    if (response.stop_reason === "refusal") return fail(res, 422, "refused");
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    return res.status(200).json({ text, truncated: response.stop_reason === "max_tokens" });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return fail(res, 429, "rate_limited");
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return fail(res, 503, "not_granted");
    if (e instanceof Anthropic.BadRequestError) { console.error(e.message); return fail(res, 400, "image_rejected"); }
    if (e instanceof Anthropic.APIError) { console.error(e.status, e.message); return fail(res, 502, "upstream_error"); }
    console.error(e);
    return fail(res, 500, "upstream_error");
  }
}
