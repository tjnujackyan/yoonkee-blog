/**
 * Yoonkee Blog 同域 GitHub OAuth 认证网关（内置于现有 Cloudflare Worker yoonkee-blog）
 *
 * 静态资源（./dist）由 Cloudflare Assets 边缘直出；
 * 仅 /api/auth 与 /api/callback 进入本脚本完成 Sveltia CMS 的 GitHub 登录授权。
 *
 * 需在 Cloudflare Dashboard -> Workers & Pages -> yoonkee-blog -> Settings -> Variables and Secrets 配置：
 * - GITHUB_CLIENT_ID
 * - GITHUB_CLIENT_SECRET
 */
function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. 发起 GitHub OAuth 授权跳转
    if (url.pathname === "/api/auth" || url.pathname === "/auth") {
      if (!env.GITHUB_CLIENT_ID) {
        return new Response("未配置环境变量 GITHUB_CLIENT_ID，请在 Cloudflare Worker Settings -> Variables and Secrets 中添加。", {
          status: 500,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }
      const scope = url.searchParams.get("scope") || "repo";
      const state = crypto.randomUUID();
      const callbackPath = url.pathname.startsWith("/api/") ? "/api/callback" : "/callback";
      const authUrl = new URL("https://github.com/login/oauth/authorize");
      authUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", `${url.origin}${callbackPath}`);
      authUrl.searchParams.set("scope", scope);
      authUrl.searchParams.set("state", state);

      return new Response(null, {
        status: 302,
        headers: {
          Location: authUrl.toString(),
          "Set-Cookie": `cms_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
        },
      });
    }

    // 2. 接收 GitHub 回调并通过 postMessage 将 Token 传回 /admin 窗口
    if (url.pathname === "/api/callback" || url.pathname === "/callback") {
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      const cookies = parseCookies(request.headers.get("Cookie"));

      if (!code) {
        return new Response("缺少 GitHub 授权参数 code", { status: 400 });
      }
      if (cookies.cms_oauth_state && state !== cookies.cms_oauth_state) {
        return new Response("OAuth state 校验不匹配，请关闭窗口重试", { status: 403 });
      }

      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": "Yoonkee-Blog-CMS",
        },
        body: JSON.stringify({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
        }),
      });
      const data = await tokenRes.json();
      const status = data.access_token ? "success" : "error";
      const payload = data.access_token
        ? { token: data.access_token, provider: "github" }
        : { error: data.error_description || data.error || "OAuth 换取 Token 失败" };

      const message = `authorization:github:${status}:${JSON.stringify(payload)}`;
      const html = `<!doctype html><meta charset="utf-8"><title>正在完成登录…</title><p style="font:14px/1.6 system-ui,sans-serif;padding:24px;color:#555">正在返回管理后台…</p><script>
        (function() {
          const msg = ${JSON.stringify(message)};
          function onMessage(e) {
            if (e.origin !== window.location.origin) return;
            window.removeEventListener("message", onMessage, false);
            window.opener.postMessage(msg, e.origin);
            setTimeout(function() { window.close(); }, 600);
          }
          window.addEventListener("message", onMessage, false);
          if (window.opener) {
            window.opener.postMessage("authorizing:github", window.location.origin);
          }
        })();
      </script>`;

      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Set-Cookie": "cms_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
        },
      });
    }

    // 3. 推文卡片图片与视频同域加速代理（仅限 twimg.com 官方媒体域名，支持 Range 视频流拖动）
    if (url.pathname === "/api/media") {
      const targetRaw = url.searchParams.get("u");
      if (!targetRaw) return new Response("Missing media url", { status: 400 });
      let target;
      try {
        target = new URL(targetRaw);
      } catch {
        return new Response("Invalid media url", { status: 400 });
      }
      const allowedHosts = ["video.twimg.com", "pbs.twimg.com", "abs.twimg.com"];
      if (target.protocol !== "https:" || !allowedHosts.includes(target.hostname)) {
        return new Response("Forbidden media host", { status: 403 });
      }

      const fwdHeaders = new Headers({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: request.headers.get("Accept") || "*/*",
      });
      const range = request.headers.get("Range");
      if (range) fwdHeaders.set("Range", range);

      const upstream = await fetch(target.toString(), { headers: fwdHeaders });
      const resHeaders = new Headers();
      for (const key of ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag"]) {
        const val = upstream.headers.get(key);
        if (val) resHeaders.set(key, val);
      }
      resHeaders.set("Cache-Control", "public, max-age=86400");
      resHeaders.set("Access-Control-Allow-Origin", url.origin);

      return new Response(upstream.body, {
        status: upstream.status,
        headers: resHeaders,
      });
    }

    // 4. 其余未命中静态文件的路径交回 Assets 层（按 not_found_handling 返回 404.html）
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  },
};
