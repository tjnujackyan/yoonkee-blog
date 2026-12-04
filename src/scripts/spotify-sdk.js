// Spotify Web Playback SDK + 纯前端 PKCE OAuth 2.0 控制器（按需懒加载，零首屏负担）

const TOKEN_STORE_KEY = "yoonkee.spotify.tokens";
const PKCE_VERIFIER_KEY = "yoonkee.spotify.pkce_verifier";
const OAUTH_STATE_KEY = "yoonkee.spotify.oauth_state";
const CLIENT_ID_FALLBACK_KEY = "yoonkee.spotify.client_id";
const PENDING_OPEN_KEY = "yoonkee.spotify.open_after_auth";

const SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-recently-played",
].join(" ");

let sdkLoadPromise = null;

function randomString(length) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (x) => chars[x % chars.length]).join("");
}

async function sha256(text) {
  const data = new TextEncoder().encode(text);
  return crypto.subtle.digest("SHA-256", data);
}

function base64UrlEncode(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function getStoredClientId() {
  try {
    return (localStorage.getItem(CLIENT_ID_FALLBACK_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function setStoredClientId(id) {
  try {
    const clean = String(id || "").trim();
    if (clean) localStorage.setItem(CLIENT_ID_FALLBACK_KEY, clean);
    else localStorage.removeItem(CLIENT_ID_FALLBACK_KEY);
  } catch {}
}

export function getSpotifyRedirectUri() {
  if (location.hostname === "localhost") {
    const port = location.port ? `:${location.port}` : "";
    return `${location.protocol}//127.0.0.1${port}/`;
  }
  return `${location.origin}/`;
}

function readTokens() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_STORE_KEY) || "null");
  } catch {
    return null;
  }
}

function saveTokens(data, prev = null) {
  const existing = prev || readTokens() || {};
  const next = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || existing.refresh_token || "",
    expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
  };
  try {
    localStorage.setItem(TOKEN_STORE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export function clearSpotifyTokens() {
  try {
    localStorage.removeItem(TOKEN_STORE_KEY);
    localStorage.removeItem(PKCE_VERIFIER_KEY);
    localStorage.removeItem(OAUTH_STATE_KEY);
    localStorage.removeItem(PENDING_OPEN_KEY);
  } catch {}
}

export function hasSpotifyTokens() {
  const t = readTokens();
  return Boolean(t?.access_token || t?.refresh_token);
}

function loadSpotifySdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (typeof prevReady === "function") prevReady();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://sdk.scdn.co/spotify-player.js";
    script.async = true;
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error("Spotify SDK 脚本加载失败，请检查网络连接"));
    };
    document.body.appendChild(script);
  });

  return sdkLoadPromise;
}

function normalizeSpotifyTrack(t) {
  if (!t) return null;
  const images = t.album?.images || [];
  // 优先取中等高清封面（300px）兼顾清晰度与加载速度
  const cover = images[1]?.url || images[0]?.url || images[2]?.url || "";
  return {
    id: t.id || t.uri,
    uri: t.uri,
    title: t.name || "未知曲目",
    artist: (t.artists || []).map((a) => a.name).filter(Boolean).join(" / "),
    cover,
    durationMs: Number(t.duration_ms || 0),
  };
}

export function createSpotifyController({ getClientId, initialVolume = 0.65, onStatus, onReady, onState, onError }) {
  let player = null;
  let deviceId = null;
  let connecting = false;

  const resolveClientId = () => (getClientId?.() || getStoredClientId() || "").trim();

  async function startLogin(overrideClientId = "") {
    if (overrideClientId) setStoredClientId(overrideClientId);
    const clientId = resolveClientId();
    if (!clientId) {
      throw new Error("请先填入 Spotify Client ID");
    }

    // Spotify 本地回调要求使用 127.0.0.1 而非 localhost，自动在同端口切换至 127.0.0.1 发起授权
    if (location.hostname === "localhost") {
      const target = new URL(getSpotifyRedirectUri());
      target.searchParams.set("sp_start_login", "1");
      target.searchParams.set("sp_cid", clientId);
      location.href = target.href;
      return;
    }

    const verifier = randomString(64);
    const state = randomString(24);
    const challenge = base64UrlEncode(await sha256(verifier));

    localStorage.setItem(PKCE_VERIFIER_KEY, verifier);
    localStorage.setItem(OAUTH_STATE_KEY, state);
    localStorage.setItem(PENDING_OPEN_KEY, "1");

    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      scope: SCOPES,
      redirect_uri: getSpotifyRedirectUri(),
      state,
      code_challenge_method: "S256",
      code_challenge: challenge,
    });

    location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
  }

  async function handleUrlCallback() {
    const params = new URLSearchParams(location.search);

    // 从 localhost 自动跳转至 127.0.0.1 后接力发起 PKCE
    if (params.get("sp_start_login") === "1") {
      const cid = params.get("sp_cid") || "";
      if (cid) setStoredClientId(cid);
      params.delete("sp_start_login");
      params.delete("sp_cid");
      const cleanQ = params.toString();
      history.replaceState(null, "", `${location.pathname}${cleanQ ? `?${cleanQ}` : ""}${location.hash}`);
      await startLogin(cid);
      return { handled: true, shouldOpen: false };
    }

    const errParam = params.get("error");
    const stateParam = params.get("state");
    const expectedState = localStorage.getItem(OAUTH_STATE_KEY);
    if (errParam && stateParam && stateParam === expectedState) {
      localStorage.removeItem(OAUTH_STATE_KEY);
      params.delete("error");
      params.delete("state");
      const cleanQ = params.toString();
      history.replaceState(null, "", `${location.pathname}${cleanQ ? `?${cleanQ}` : ""}${location.hash}`);
      throw new Error(`Spotify 授权未完成：${errParam}`);
    }

    const code = params.get("code");
    if (!code || !expectedState || stateParam !== expectedState) {
      return { handled: false, shouldOpen: false };
    }

    const verifier = localStorage.getItem(PKCE_VERIFIER_KEY) || "";
    const clientId = resolveClientId();
    localStorage.removeItem(OAUTH_STATE_KEY);
    localStorage.removeItem(PKCE_VERIFIER_KEY);

    // 立即清理地址栏中的一次性授权参数
    params.delete("code");
    params.delete("state");
    const cleanQ = params.toString();
    history.replaceState(null, "", `${location.pathname}${cleanQ ? `?${cleanQ}` : ""}${location.hash}`);

    if (!clientId || !verifier) {
      throw new Error("缺少 PKCE 校验信息，请重新点击连接 Spotify");
    }

    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: "authorization_code",
      code,
      redirect_uri: getSpotifyRedirectUri(),
      code_verifier: verifier,
    });

    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!res.ok) {
      const msg = await res.text();
      throw new Error(`Token 获取失败（请核对 Redirect URI）：${msg.slice(0, 120)}`);
    }

    saveTokens(await res.json());
    const shouldOpen = localStorage.getItem(PENDING_OPEN_KEY) === "1";
    localStorage.removeItem(PENDING_OPEN_KEY);
    return { handled: true, shouldOpen };
  }

  async function getValidToken() {
    const tokens = readTokens();
    if (!tokens) throw new Error("尚未登录 Spotify");

    if (tokens.access_token && Date.now() < Number(tokens.expires_at || 0) - 60_000) {
      return tokens.access_token;
    }

    if (!tokens.refresh_token) {
      clearSpotifyTokens();
      throw new Error("Spotify 会话已过期，请重新连接");
    }

    const clientId = resolveClientId();
    if (!clientId) throw new Error("缺少 Spotify Client ID");

    const body = new URLSearchParams({
      client_id: clientId,
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
    });

    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    if (!res.ok) {
      clearSpotifyTokens();
      throw new Error("Spotify 登录已失效，请重新连接");
    }

    const next = saveTokens(await res.json(), tokens);
    return next.access_token;
  }

  async function connectPlayer() {
    if (player && deviceId) return deviceId;
    if (connecting) return null;
    connecting = true;
    onStatus?.("正在连接 Spotify 播放器…");

    try {
      await getValidToken();
      await loadSpotifySdk();

      if (player) {
        try { player.disconnect(); } catch {}
      }

      player = new window.Spotify.Player({
        name: "Yoonkee Blog Player",
        volume: Math.max(0.01, Math.min(1, initialVolume)),
        getOAuthToken: async (cb) => {
          try {
            cb(await getValidToken());
          } catch (err) {
            onError?.(err?.message || "认证过期");
          }
        },
      });

      player.addListener("ready", ({ device_id }) => {
        deviceId = device_id;
        connecting = false;
        onStatus?.("Spotify 已就绪");
        onReady?.(device_id);
      });

      player.addListener("not_ready", () => {
        deviceId = null;
        onStatus?.("Spotify 设备离线");
      });

      player.addListener("player_state_changed", (st) => {
        if (!st) return;
        const cur = normalizeSpotifyTrack(st.track_window?.current_track);
        onState?.({
          paused: Boolean(st.paused),
          positionMs: Number(st.position || 0),
          durationMs: Number(st.duration || cur?.durationMs || 0),
          track: cur,
        });
      });

      player.addListener("initialization_error", ({ message }) => {
        connecting = false;
        onError?.(`浏览器不支持加密媒体播放：${message}`);
      });

      player.addListener("authentication_error", ({ message }) => {
        connecting = false;
        clearSpotifyTokens();
        deviceId = null;
        onError?.(`Spotify 认证失效，请重新登录（${message}）`);
      });

      player.addListener("account_error", () => {
        connecting = false;
        onError?.("需要 Spotify Premium 会员账号才能网页端完整播放");
      });

      const ok = await player.connect();
      if (!ok) {
        connecting = false;
        throw new Error("Spotify Player 连接失败");
      }
      return deviceId;
    } catch (err) {
      connecting = false;
      onError?.(err?.message || String(err));
      throw err;
    }
  }

  async function fetchRecentTracks() {
    const token = await getValidToken();
    const res = await fetch("https://api.spotify.com/v1/me/player/recently-played?limit=10", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const seen = new Set();
    const list = [];
    for (const item of data.items || []) {
      const norm = normalizeSpotifyTrack(item.track);
      if (norm?.uri && !seen.has(norm.uri)) {
        seen.add(norm.uri);
        list.push(norm);
      }
    }
    return list.slice(0, 10);
  }

  async function searchTracks(keyword) {
    const q = String(keyword || "").trim();
    if (!q) return [];
    const token = await getValidToken();
    // Spotify 2026 Web API 规范：开发模式下 /v1/search 的 limit 上限为 10（超过 10 会直接返回 400 Invalid limit）
    const params = new URLSearchParams({
      q,
      type: "track",
      limit: "10",
    });
    let res = await fetch(`https://api.spotify.com/v1/search?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errBody = await res.json();
        detail = errBody?.error?.message || detail;
      } catch {}
      if (res.status === 403) {
        throw new Error(`无访问权限 (${detail})：请确认当前登录的 Spotify 账号是该 App 创建者或已加入 Dashboard -> User Management 白名单`);
      }
      throw new Error(`Spotify 搜索失败：${detail}`);
    }
    const data = await res.json();
    return (data.tracks?.items || []).map(normalizeSpotifyTrack).filter(Boolean);
  }

  async function playUris(uris, offsetIndex = 0) {
    if (!deviceId) {
      await connectPlayer();
    }
    if (!deviceId) {
      throw new Error("Spotify 播放器正在连接中，请稍候一秒再点");
    }
    try { await player?.activateElement?.(); } catch {}
    const token = await getValidToken();
    const res = await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        uris,
        offset: { position: Math.max(0, offsetIndex) },
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`播放请求失败：${txt.slice(0, 90)}`);
    }
  }

  function disconnect() {
    try { player?.disconnect(); } catch {}
    player = null;
    deviceId = null;
    connecting = false;
    clearSpotifyTokens();
  }

  return {
    resolveClientId,
    hasSession: hasSpotifyTokens,
    isReady: () => Boolean(player && deviceId),
    startLogin,
    handleUrlCallback,
    connectPlayer,
    disconnect,
    fetchRecentTracks,
    searchTracks,
    playUris,
    activate: () => player?.activateElement?.(),
    togglePlay: () => player?.togglePlay(),
    pause: () => player?.pause(),
    resume: () => player?.resume(),
    previousTrack: () => player?.previousTrack(),
    nextTrack: () => player?.nextTrack(),
    seek: (ms) => player?.seek(Math.max(0, Math.round(ms))),
    setVolume: (v) => player?.setVolume(Math.max(0, Math.min(1, v))),
  };
}
