// Deep Time Publisher — creator publishing workspace for TikTok.
// Single-file Cloudflare Worker. Env: TIKTOK_CLIENT_KEY, TIKTOK_CLIENT_SECRET,
// APP_SECRET (random 32+ chars), MODE ("sandbox" shows a badge; else production),
// VERIFY_FILE_NAME / VERIFY_FILE_CONTENT (TikTok URL-ownership signature file, optional).
const SCOPES = "user.info.basic,video.publish,video.upload";
const API = "https://open.tiktokapis.com/v2";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uDec = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function key(env) {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.APP_SECRET || "dev-secret-change-me"));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(env), new TextEncoder().encode(JSON.stringify(obj)));
  return b64u(iv) + "." + b64u(ct);
}
async function unseal(env, token) {
  try {
    const [iv, ct] = token.split(".");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64uDec(iv) }, await key(env), b64uDec(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch { return null; }
}
function cookies(req) {
  const out = {};
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("="); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const html = (body, status = 200, extra = {}) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", ...extra } });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });

function page(env, title, main) {
  const badge = env.MODE === "sandbox" ? `<span class="badge">Sandbox environment</span>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — Deep Time Publisher</title><style>
body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;color:#14161a;background:#fafafa}
header,footer{background:#0d1020;color:#fff;padding:16px 24px}header a,footer a{color:#fff;text-decoration:none;margin-right:18px}
header .brand{font-weight:700;font-size:20px}.badge{background:#ffb020;color:#14161a;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:600}
main{max-width:860px;margin:0 auto;padding:28px 24px 48px;line-height:1.55}h1{font-size:32px;line-height:1.2}
.btn{display:inline-block;background:#fe2c55;color:#fff;border:0;border-radius:8px;padding:13px 22px;font-size:17px;font-weight:600;cursor:pointer;text-decoration:none}
.btn.secondary{background:#14161a}.card{background:#fff;border:1px solid #e3e5ea;border-radius:12px;padding:20px;margin:18px 0}
label{display:block;font-weight:600;margin:16px 0 6px}input[type=text],textarea,select{width:100%;padding:10px;border:1px solid #c9ccd4;border-radius:8px;font-size:16px;box-sizing:border-box}
.check{font-weight:400;display:flex;gap:8px;align-items:flex-start;margin:10px 0}.check input{margin-top:4px}
.profile{display:flex;gap:16px;align-items:center}.profile img{width:72px;height:72px;border-radius:50%}
.muted{color:#5a5f6a;font-size:14px}#status{white-space:pre-wrap;background:#0d1020;color:#d7ffd7;border-radius:8px;padding:14px;display:none}
</style></head><body>
<header><a class="brand" href="/">Deep Time Publisher</a> ${badge}
<nav style="margin-top:8px"><a href="/">Home</a><a href="/workspace">Workspace</a><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a></nav></header>
<main>${main}</main>
<footer><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><span>Operated by Deep Time. Contact: message <a href="https://www.tiktok.com/@deeptimescale">@deeptimescale</a> on TikTok.</span></footer>
</body></html>`;
}

function home(env, origin) {
  return page(env, "Publish your videos to TikTok with review", `
<h1>Deep Time Publisher — publish your videos to TikTok with review</h1>
<p class="muted">Website: ${esc(origin)}/</p>
<h2>Who it is for</h2>
<p>Deep Time Publisher is for creators who prepare their videos outside the TikTok app — editors, educators, and media teams — and want a careful review step before anything goes public. It is operated by Deep Time, a media brand publishing original short-form videos as <a href="https://www.tiktok.com/@deeptimescale">@deeptimescale</a>, and the same workspace is offered to other creators.</p>
<p><a class="btn" href="/auth/start">Sign in with TikTok</a></p>
<h2>How it works</h2>
<ol>
<li><strong>Sign in with TikTok.</strong> You authorize Deep Time Publisher through TikTok's official Login Kit. We see only your basic profile information so the workspace can show which account you are publishing to.</li>
<li><strong>Review your video.</strong> You check the finished video and its caption, then choose the privacy level yourself — public, friends, or private. There is no default privacy level; nothing is preselected for you.</li>
<li><strong>Choose interaction settings.</strong> You decide whether comments, Duet, and Stitch are allowed on the post, and you declare any commercial content.</li>
<li><strong>Publish or draft.</strong> Publish directly to your TikTok account through the Content Posting API, or send the video to your inbox drafts and finish in the TikTok app. Nothing is posted until you press publish.</li>
</ol>
<h2>How we use TikTok for Developers products</h2>
<ul>
<li><strong>Login Kit (user.info.basic):</strong> identifies your TikTok account after you sign in, so the workspace can confirm where your video will be published.</li>
<li><strong>Content Posting API — Direct Post (video.publish):</strong> publishes the video you reviewed, with the caption, privacy level, and interaction settings you chose.</li>
<li><strong>Content Posting API — Upload (video.upload):</strong> sends your reviewed video to your TikTok inbox drafts when you prefer to finish posting in the app.</li>
</ul>
<h2>Your control</h2>
<p>You can revoke Deep Time Publisher's access at any time in TikTok's settings (Settings → Security → Apps and websites). We never post without your review, never change your chosen privacy level, and never access other creators' data.</p>
<p><a class="btn" href="/auth/start">Sign in with TikTok</a></p>`);
}

const privacy = (env) => page(env, "Privacy Policy", `
<h1>Privacy Policy</h1><p class="muted">Deep Time Publisher, operated by Deep Time. Last updated 2026-12-23.</p>
<h2>What we access</h2><p>When you sign in with TikTok we receive your basic profile information (display name, avatar, and account identifiers) and, when you publish, the creator information TikTok requires for the posting screen (username, available privacy levels, and interaction settings). We receive the video file and caption you submit in the workspace.</p>
<h2>How we use it</h2><p>Only to show which account you are publishing to and to publish or draft the video you reviewed, with the settings you chose, through TikTok's Content Posting API.</p>
<h2>Storage</h2><p>Your TikTok authorization token is stored only in an encrypted, HttpOnly cookie in your own browser session; it is not stored in a database on our servers. Video files pass through our server to TikTok during upload and are not retained afterwards.</p>
<h2>Sharing</h2><p>We do not sell personal data and do not share it with third parties other than TikTok, as needed to perform the publishing you request.</p>
<h2>Your choices</h2><p>Sign out in the workspace to clear your session, and revoke access any time in TikTok under Settings → Security → Apps and websites.</p>
<h2>Contact</h2><p>Message <a href="https://www.tiktok.com/@deeptimescale">@deeptimescale</a> on TikTok.</p>`);

const terms = (env) => page(env, "Terms of Service", `
<h1>Terms of Service</h1><p class="muted">Deep Time Publisher, operated by Deep Time. Last updated 2026-12-23.</p>
<p>Deep Time Publisher is a publishing workspace for creators. By using it you agree to publish only content you own or have the rights to publish, to follow TikTok's Terms of Service and Community Guidelines, and to choose accurate privacy, interaction, and commercial-content settings for every post.</p>
<p>You remain responsible for your content and captions. Nothing is published until you press publish or send a draft. We may suspend access for misuse. The service is provided as-is without warranties.</p>
<p>Contact: message <a href="https://www.tiktok.com/@deeptimescale">@deeptimescale</a> on TikTok.</p>`);

async function tiktok(env, path, token, opts = {}) {
  const r = await fetch(API + path, {
    method: opts.method || "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=UTF-8" },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

async function session(env, req) {
  const c = cookies(req);
  if (!c.dtp_session) return null;
  const s = await unseal(env, c.dtp_session);
  if (!s || !s.access_token || (s.expires_at && Date.now() > s.expires_at)) return null;
  return s;
}

async function workspace(env, req, origin) {
  const s = await session(env, req);
  if (!s) return html(page(env, "Workspace", `<h1>Creator workspace</h1><p>You are not signed in yet.</p><p><a class="btn" href="/auth/start">Sign in with TikTok</a></p>`));
  const info = await tiktok(env, "/user/info/?fields=open_id,avatar_url,display_name", s.access_token, { method: "GET" });
  const user = info.data?.data?.user || {};
  const ci = await tiktok(env, "/post/publish/creator_info/query/", s.access_token, { body: {} });
  const creator = ci.data?.data || {};
  const privacyOptions = (creator.privacy_level_options || ["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "SELF_ONLY"])
    .map((p) => `<option value="${esc(p)}">${esc(p.replaceAll("_", " ").toLowerCase())}</option>`).join("");
  const dis = (flag) => (flag ? "disabled" : "");
  return html(page(env, "Workspace", `
<h1>Creator workspace</h1>
<p class="muted">Website: ${esc(origin)}/workspace</p>
<div class="card profile">${user.avatar_url ? `<img src="${esc(user.avatar_url)}" alt="TikTok avatar">` : ""}
<div><div style="font-size:22px;font-weight:700">${esc(user.display_name || creator.creator_nickname || "")}</div>
<div>@${esc(creator.creator_username || "")}</div>
<div class="muted">Signed in with TikTok. This is the account your video will be published to.</div></div></div>
<form id="post-form" class="card">
<h2>Review and publish your video</h2>
<label for="video">Video file (MP4, up to 100 MB)</label>
<input id="video" name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required>
<label for="caption">Caption</label>
<textarea id="caption" name="caption" rows="3" maxlength="2200" placeholder="Write your caption"></textarea>
<label for="privacy">Privacy level (you must choose — no default)</label>
<select id="privacy" name="privacy" required><option value="" selected>Choose privacy level…</option>${privacyOptions}</select>
<label>Interaction settings</label>
<label class="check"><input type="checkbox" name="allow_comment" ${dis(creator.comment_disabled)}> Allow comments</label>
<label class="check"><input type="checkbox" name="allow_duet" ${dis(creator.duet_disabled)}> Allow Duet</label>
<label class="check"><input type="checkbox" name="allow_stitch" ${dis(creator.stitch_disabled)}> Allow Stitch</label>
<label>Commercial content disclosure</label>
<label class="check"><input type="checkbox" name="brand_organic"> This video promotes my own brand or business</label>
<label class="check"><input type="checkbox" name="brand_content"> This video promotes another brand or a third party (branded content)</label>
<label class="check"><input type="checkbox" name="music_confirmed" required> By posting, I agree to TikTok's Music Usage Confirmation and confirm I have the rights to the audio in this video.</label>
<p><button class="btn" type="submit" name="mode" value="direct">Publish directly to TikTok</button>
<button class="btn secondary" type="submit" name="mode" value="draft">Send to TikTok inbox drafts</button></p>
<div id="status"></div>
</form>
<form method="post" action="/auth/logout"><button class="btn secondary" type="submit">Sign out</button></form>
<script>
const form=document.getElementById('post-form'),box=document.getElementById('status');
form.addEventListener('submit',async(e)=>{e.preventDefault();const mode=e.submitter.value;
const fd=new FormData(form);fd.set('mode',mode);box.style.display='block';box.textContent='Uploading to TikTok…';
try{const r=await fetch('/api/post',{method:'POST',body:fd});const d=await r.json();
if(!r.ok){box.textContent='Error: '+JSON.stringify(d);return;}
box.textContent='Sent to TikTok. Publish ID: '+d.publish_id+'\nChecking status…';
for(let i=0;i<30;i++){await new Promise(s=>setTimeout(s,3000));
const sr=await fetch('/api/status?publish_id='+encodeURIComponent(d.publish_id));const sd=await sr.json();
box.textContent='Publish ID: '+d.publish_id+'\nStatus: '+JSON.stringify(sd);
const st=sd.data&&sd.data.status;if(st==='PUBLISH_COMPLETE'||st==='SEND_TO_USER_INBOX'||st==='FAILED')break;}
}catch(err){box.textContent='Error: '+err.message;}});
</script>`));
}

async function apiPost(env, req) {
  const s = await session(env, req);
  if (!s) return json({ error: "not_signed_in" }, 401);
  const fd = await req.formData();
  const file = fd.get("video");
  const mode = fd.get("mode") === "draft" ? "draft" : "direct";
  if (!file || typeof file === "string" || file.size === 0) return json({ error: "video_required" }, 400);
  if (file.size > 100 * 1024 * 1024) return json({ error: "video_over_100mb" }, 400);
  const privacy = fd.get("privacy");
  if (mode === "direct" && !privacy) return json({ error: "privacy_required" }, 400);
  const size = file.size;
  const chunkSize = size < 5 * 1024 * 1024 ? size : 10 * 1024 * 1024;
  const totalChunks = Math.floor(size / chunkSize) || 1;
  const source = { source: "FILE_UPLOAD", video_size: size, chunk_size: chunkSize, total_chunk_count: totalChunks };
  let init;
  if (mode === "direct") {
    const brandOrganic = fd.get("brand_organic") === "on";
    const brandContent = fd.get("brand_content") === "on";
    init = await tiktok(env, "/post/publish/video/init/", s.access_token, { body: {
      post_info: {
        title: String(fd.get("caption") || "").slice(0, 2200),
        privacy_level: privacy,
        disable_comment: fd.get("allow_comment") !== "on",
        disable_duet: fd.get("allow_duet") !== "on",
        disable_stitch: fd.get("allow_stitch") !== "on",
        brand_content_toggle: brandContent,
        brand_organic_toggle: brandOrganic,
      },
      source_info: source,
    }});
  } else {
    init = await tiktok(env, "/post/publish/inbox/video/init/", s.access_token, { body: { source_info: source } });
  }
  const publishId = init.data?.data?.publish_id;
  const uploadUrl = init.data?.data?.upload_url;
  if (!publishId || !uploadUrl) return json({ error: "tiktok_init_failed", detail: init.data }, 502);
  const buf = await file.arrayBuffer();
  for (let i = 0; i < totalChunks; i++) {
    const start = i * chunkSize;
    const end = i === totalChunks - 1 ? size : start + chunkSize;
    const r = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": file.type || "video/mp4",
        "Content-Length": String(end - start),
        "Content-Range": `bytes ${start}-${end - 1}/${size}`,
      },
      body: buf.slice(start, end),
    });
    if (!r.ok && r.status !== 201 && r.status !== 206) return json({ error: "upload_failed", chunk: i, status: r.status }, 502);
  }
  return json({ publish_id: publishId, mode });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = url.origin;
    try {
      if (env.VERIFY_FILE_NAME && url.pathname === "/" + env.VERIFY_FILE_NAME)
        return new Response(env.VERIFY_FILE_CONTENT || "", { headers: { "content-type": "text/plain" } });
      if (url.pathname === "/" ) return html(home(env, origin));
      if (url.pathname === "/privacy" || url.pathname === "/privacy.html") return html(privacy(env));
      if (url.pathname === "/terms" || url.pathname === "/terms.html") return html(terms(env));
      if (url.pathname === "/healthz") return json({ ok: true, mode: env.MODE || "production", configured: Boolean(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET && env.APP_SECRET) });
      if (url.pathname === "/auth/start") {
        const state = b64u(crypto.getRandomValues(new Uint8Array(18)));
        const auth = new URL("https://www.tiktok.com/v2/auth/authorize/");
        auth.searchParams.set("client_key", env.TIKTOK_CLIENT_KEY || "");
        auth.searchParams.set("scope", SCOPES);
        auth.searchParams.set("response_type", "code");
        auth.searchParams.set("redirect_uri", origin + "/auth/callback");
        auth.searchParams.set("state", state);
        return new Response(null, { status: 302, headers: {
          Location: auth.toString(),
          "Set-Cookie": `dtp_state=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
        }});
      }
      if (url.pathname === "/auth/callback" || url.pathname === "/callback.html") {
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state || cookies(req).dtp_state !== state)
          return html(page(env, "Sign-in failed", `<h1>Sign-in did not complete</h1><p>TikTok did not return a valid authorization. <a href="/auth/start">Try again</a>.</p>`), 400);
        const body = new URLSearchParams({
          client_key: env.TIKTOK_CLIENT_KEY || "",
          client_secret: env.TIKTOK_CLIENT_SECRET || "",
          code: decodeURIComponent(code),
          grant_type: "authorization_code",
          redirect_uri: origin + "/auth/callback",
        });
        const r = await fetch(API + "/oauth/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
        const tok = await r.json().catch(() => ({}));
        if (!tok.access_token)
          return html(page(env, "Sign-in failed", `<h1>Sign-in did not complete</h1><p>TikTok rejected the authorization exchange (${esc(tok.error_description || tok.error || r.status)}). <a href="/auth/start">Try again</a>.</p>`), 502);
        const sealed = await seal(env, {
          access_token: tok.access_token, refresh_token: tok.refresh_token, open_id: tok.open_id,
          scope: tok.scope, expires_at: Date.now() + (tok.expires_in || 86400) * 1000,
        });
        return new Response(null, { status: 302, headers: {
          Location: "/workspace",
          "Set-Cookie": `dtp_session=${encodeURIComponent(sealed)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400`,
        }});
      }
      if (url.pathname === "/auth/logout" && req.method === "POST")
        return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": "dtp_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" } });
      if (url.pathname === "/workspace") return workspace(env, req, origin);
      if (url.pathname === "/api/post" && req.method === "POST") return apiPost(env, req);
      if (url.pathname === "/api/status") {
        const s = await session(env, req);
        if (!s) return json({ error: "not_signed_in" }, 401);
        const r = await tiktok(env, "/post/publish/status/fetch/", s.access_token, { body: { publish_id: url.searchParams.get("publish_id") || "" } });
        return json(r.data, r.status);
      }
      return html(page(env, "Not found", `<h1>Not found</h1><p><a href="/">Go to Deep Time Publisher home</a>.</p>`), 404);
    } catch (e) {
      return json({ error: "server_error", detail: String(e && e.message || e) }, 500);
    }
  },
};
