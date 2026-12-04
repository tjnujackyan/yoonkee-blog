import { trackLight } from "./glass.js";

const LANG_COLORS = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Rust: "#dea584",
  Go: "#00ADD8",
  Astro: "#ff5a03",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Shell: "#89e051",
  Vue: "#41b883",
  Svelte: "#ff3e00",
};

function esc(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );
}

function compactNum(n) {
  if (n == null || !Number.isFinite(n)) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function shortDate(input) {
  if (!input) return "";
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return String(input);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isLocalDev() {
  return location.hostname === "localhost" || location.hostname === "127.0.0.1";
}

// 线上环境自动通过同域 Cloudflare Worker /api/media 代理 twimg 媒体，解决防追踪拦截与跨境连接问题
function proxyMediaUrl(rawUrl) {
  if (!rawUrl || isLocalDev()) return rawUrl;
  try {
    const u = new URL(rawUrl);
    if (["video.twimg.com", "pbs.twimg.com", "abs.twimg.com"].includes(u.hostname)) {
      return `/api/media?u=${encodeURIComponent(rawUrl)}`;
    }
  } catch {
    /* ignore */
  }
  return rawUrl;
}

// 优选 720p H.264 MP4 流，避免 25Mbps 4K 原片缓冲卡顿
function pickBestVideoUrl(v) {
  const candidates = [];
  if (Array.isArray(v?.variants)) {
    for (const item of v.variants) {
      if (item?.content_type === "video/mp4" && typeof item.url === "string") {
        candidates.push({ url: item.url, bitrate: Number(item.bitrate) || 0 });
      }
    }
  } else if (Array.isArray(v?.formats)) {
    for (const item of v.formats) {
      if (item?.container === "mp4" && typeof item.url === "string") {
        candidates.push({ url: item.url, bitrate: Number(item.bitrate) || 0 });
      }
    }
  }
  if (candidates.length > 0) {
    const mid = candidates
      .filter((c) => c.bitrate > 0 && c.bitrate <= 3_600_000)
      .sort((a, b) => b.bitrate - a.bitrate);
    if (mid.length > 0) return mid[0].url;
    candidates.sort((a, b) => a.bitrate - b.bitrate);
    return candidates[0].url;
  }
  return v?.url || "";
}

function parseFxMedia(rawMedia) {
  const list = [];
  if (Array.isArray(rawMedia?.videos) && rawMedia.videos.length > 0) {
    const v = rawMedia.videos[0];
    list.push({
      kind: v.type === "gif" ? "gif" : "video",
      url: pickBestVideoUrl(v),
      poster: v.thumbnail_url,
    });
  } else if (Array.isArray(rawMedia?.photos)) {
    for (const p of rawMedia.photos.slice(0, 4)) {
      list.push({ kind: "photo", url: p.url });
    }
  }
  return list;
}

function renderMediaHtml(media) {
  if (!Array.isArray(media) || !media.length) return "";
  const first = media[0];
  if (first.kind === "gif" || first.kind === "video") {
    const isGif = first.kind === "gif";
    const posterSrc = proxyMediaUrl(first.poster || "");
    return `<div class="unfurl-x-media is-video" data-inline-video="${esc(first.url)}"${isGif ? ' data-is-gif="1"' : ""}>
      ${posterSrc ? `<img src="${esc(posterSrc)}" data-raw-src="${esc(first.poster || "")}" alt="" loading="lazy" decoding="async" />` : ""}
      <button type="button" class="unfurl-x-play" aria-label="${isGif ? "播放 GIF" : "播放视频"}">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5L8 5.5z"></path></svg>
      </button>
      ${isGif ? '<span class="unfurl-gif-tag">GIF</span>' : ""}
    </div>`;
  }
  const cols = Math.min(media.length, 2);
  return `<div class="unfurl-x-media is-grid cols-${cols}">
    ${media.map((m) => `<img src="${esc(proxyMediaUrl(m.url))}" data-raw-src="${esc(m.url)}" alt="" loading="lazy" decoding="async" />`).join("")}
  </div>`;
}

export function renderCardHtml(data) {
  if (data.kind === "x") {
    const lines = String(data.description || "")
      .split(/\n+/)
      .filter(Boolean)
      .map((line) => `<p class="unfurl-x-line">${esc(line)}</p>`)
      .join("");

    let quoteHtml = "";
    if (data.quote) {
      const q = data.quote;
      const qLines = String(q.description || "")
        .split(/\n+/)
        .filter(Boolean)
        .map((line) => `<p class="unfurl-x-line">${esc(line)}</p>`)
        .join("");
      const qAvatar = proxyMediaUrl(q.authorAvatar || "");
      quoteHtml = `<div class="unfurl-x-quote">
        <a class="unfurl-x-quote-head" href="${esc(q.url)}" target="_blank" rel="noopener noreferrer">
          ${
            qAvatar
              ? `<img class="unfurl-x-quote-avatar" src="${esc(qAvatar)}" data-raw-src="${esc(q.authorAvatar || "")}" alt="" width="20" height="20" loading="lazy" />`
              : `<span class="unfurl-x-quote-avatar is-fallback">${esc((q.authorName || "X").slice(0, 1))}</span>`
          }
          <strong>${esc(q.authorName || q.authorHandle || "X")}</strong>
          ${q.verified !== false ? '<span class="unfurl-x-verified" aria-hidden="true">✓</span>' : ""}
          <span class="unfurl-x-handle">@${esc(q.authorHandle || "")}${q.publishedAt ? ` · ${esc(q.publishedAt)}` : ""}</span>
        </a>
        ${qLines ? `<a class="unfurl-x-quote-body" href="${esc(q.url)}" target="_blank" rel="noopener noreferrer">${qLines}</a>` : ""}
        ${renderMediaHtml(q.media)}
      </div>`;
    }

    const stats = [];
    if (data.stats?.replies != null) {
      stats.push(
        `<span class="unfurl-stat"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>${esc(compactNum(data.stats.replies))}</span>`,
      );
    }
    if (data.stats?.retweets != null) {
      stats.push(
        `<span class="unfurl-stat"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"></path></svg>${esc(compactNum(data.stats.retweets))}</span>`,
      );
    }
    if (data.stats?.likes != null) {
      stats.push(
        `<span class="unfurl-stat"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>${esc(compactNum(data.stats.likes))}</span>`,
      );
    }
    if (data.stats?.views != null) {
      stats.push(
        `<span class="unfurl-stat"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 20V10M12 20V4M6 20v-6"></path></svg>${esc(compactNum(data.stats.views))}</span>`,
      );
    }

    const avatarSrc = proxyMediaUrl(data.authorAvatar || "");
    return `<div class="unfurl-card unfurl-x glass">
      <a class="unfurl-x-head" href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">
        ${
          avatarSrc
            ? `<img class="unfurl-x-avatar" src="${esc(avatarSrc)}" data-raw-src="${esc(data.authorAvatar || "")}" alt="" width="40" height="40" loading="lazy" />`
            : `<span class="unfurl-x-avatar is-fallback">${esc((data.authorName || "X").slice(0, 1))}</span>`
        }
        <div class="unfurl-x-author">
          <div class="unfurl-x-name-row">
            <strong>${esc(data.authorName || data.authorHandle || "X")}</strong>
            ${data.verified !== false ? '<span class="unfurl-x-verified" aria-hidden="true">✓</span>' : ""}
          </div>
          <span class="unfurl-x-handle">@${esc(data.authorHandle || "")}${data.publishedAt ? ` · ${esc(data.publishedAt)}` : ""}</span>
        </div>
        <span class="unfurl-x-logo" aria-label="在 X 上查看">𝕏</span>
      </a>
      ${lines ? `<a class="unfurl-x-body" href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">${lines}</a>` : ""}
      ${renderMediaHtml(data.media)}
      ${quoteHtml}
      ${stats.length ? `<a class="unfurl-x-foot" href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">${stats.join("")}</a>` : ""}
    </div>`;
  }

  if (data.kind === "github") {
    const dotColor = (data.language && LANG_COLORS[data.language]) || "#8b949e";
    return `<div class="unfurl-card unfurl-gh glass">
      <a class="unfurl-gh-inner" href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">
        <div class="unfurl-gh-top">
          ${data.authorAvatar ? `<img class="unfurl-gh-avatar" src="${esc(data.authorAvatar)}" alt="" width="24" height="24" loading="lazy" />` : ""}
          <strong class="unfurl-gh-name">${esc(data.repoFullName || data.title || data.url)}</strong>
          <span class="unfurl-gh-mark" aria-hidden="true">GitHub ↗</span>
        </div>
        ${data.description ? `<p class="unfurl-desc">${esc(data.description)}</p>` : ""}
        <div class="unfurl-gh-meta">
          ${data.language ? `<span class="unfurl-lang"><i class="unfurl-lang-dot" style="background:${esc(dotColor)}"></i>${esc(data.language)}</span>` : ""}
          ${data.stars != null ? `<span>★ ${esc(compactNum(data.stars))}</span>` : ""}
          ${data.forks != null ? `<span>⑂ ${esc(compactNum(data.forks))}</span>` : ""}
        </div>
      </a>
    </div>`;
  }

  const hasCover = Boolean(data.image);
  return `<div class="unfurl-card unfurl-web glass ${hasCover ? "has-cover" : "is-compact"}">
    <a class="unfurl-web-inner" href="${esc(data.url)}" target="_blank" rel="noopener noreferrer">
      ${hasCover ? `<div class="unfurl-web-cover"><img src="${esc(data.image)}" alt="" loading="lazy" decoding="async" /></div>` : ""}
      <div class="unfurl-web-copy">
        <div class="unfurl-web-source">
          ${data.favicon ? `<img class="unfurl-favicon" src="${esc(data.favicon)}" alt="" width="16" height="16" loading="lazy" />` : ""}
          <span class="unfurl-domain">${esc(data.siteName || data.domain || data.url)}</span>
        </div>
        <strong class="unfurl-title">${esc(data.title || data.url)}</strong>
        ${data.description ? `<p class="unfurl-desc">${esc(data.description)}</p>` : ""}
      </div>
    </a>
  </div>`;
}

async function fetchLiveUnfurl(url) {
  const cacheKey = `unfurl:v2:${url}`;
  try {
    const cached = sessionStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {
    /* ignore storage */
  }

  let result = null;
  const xMatch = /^https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i.exec(url);
  const ghMatch = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/i.exec(url);

  try {
    if (xMatch) {
      const res = await fetch(`https://api.fxtwitter.com/${xMatch[1]}/status/${xMatch[2]}`);
      if (res.ok) {
        const json = await res.json();
        const t = json?.tweet;
        if (t) {
          let quote;
          if (t.quote) {
            const q = t.quote;
            const qHandle = q.author?.screen_name || "";
            quote = {
              url: q.url || (qHandle && q.id ? `https://x.com/${qHandle}/status/${q.id}` : url),
              authorName: q.author?.name || qHandle || "X",
              authorHandle: qHandle,
              authorAvatar: q.author?.avatar_url || "",
              verified: Boolean(q.author?.verification?.verified),
              publishedAt: shortDate(q.created_at),
              description: q.text || "",
              media: parseFxMedia(q.media),
            };
          }
          result = {
            kind: "x",
            url,
            authorName: t.author?.name || xMatch[1],
            authorHandle: t.author?.screen_name || xMatch[1],
            authorAvatar: t.author?.avatar_url || "",
            verified: Boolean(t.author?.verification?.verified),
            publishedAt: shortDate(t.created_at),
            description: t.text || "",
            media: parseFxMedia(t.media),
            quote,
            stats: {
              replies: t.replies,
              retweets: t.retweets,
              likes: t.likes,
              views: t.views,
            },
          };
        }
      }
    } else if (ghMatch) {
      const res = await fetch(`https://api.github.com/repos/${ghMatch[1]}/${ghMatch[2]}`);
      if (res.ok) {
        const d = await res.json();
        result = {
          kind: "github",
          url,
          repoFullName: d.full_name || `${ghMatch[1]}/${ghMatch[2]}`,
          title: d.full_name,
          description: d.description || "",
          authorAvatar: d.owner?.avatar_url || "",
          language: d.language || "",
          stars: d.stargazers_count,
          forks: d.forks_count,
        };
      }
    } else {
      const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(url)}`);
      if (res.ok) {
        const json = await res.json();
        const d = json?.data;
        if (d) {
          const host = new URL(url).hostname.replace(/^www\./, "");
          result = {
            kind: "web",
            url,
            title: d.title || host,
            description: d.description || "",
            image: d.image?.url || "",
            siteName: d.publisher || host,
            domain: host,
            favicon: d.logo?.url || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`,
          };
        }
      }
    }
  } catch {
    return null;
  }

  if (result) {
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify(result));
    } catch {
      /* ignore storage */
    }
  }
  return result;
}

// 全局只注册一次视频点击委托，防止页面切换或编辑器实时渲染重复触发
function ensureVideoClickDelegate() {
  if (window.__unfurlVideoDelegateBound) return;
  window.__unfurlVideoDelegateBound = true;

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      // 已经在播放中的 <video> 自身点击不拦截，交由原生控制条处理
      if (target.closest("video")) {
        event.stopPropagation();
        return;
      }
      const box = target.closest(".unfurl-x-media.is-video[data-inline-video]");
      if (!box || box.dataset.playing === "1") return;
      event.preventDefault();
      event.stopPropagation();

      const rawSrc = box.dataset.inlineVideo;
      if (!rawSrc) return;
      const isGif = box.dataset.isGif === "1";
      const posterImg = box.querySelector("img");
      const poster = posterImg?.getAttribute("src") || "";

      box.dataset.playing = "1";
      box.classList.add("is-playing");

      const video = document.createElement("video");
      if (poster) video.poster = poster;
      video.playsInline = true;
      video.autoplay = true;
      video.preload = "auto";
      video.setAttribute("playsinline", "");

      // 线上环境优先使用同域 /api/media 流代理，若代理不可用则自动回退直链
      const proxied = proxyMediaUrl(rawSrc);
      video.src = proxied;
      if (proxied !== rawSrc) {
        video.addEventListener(
          "error",
          () => {
            if (video.src !== rawSrc) {
              video.src = rawSrc;
              video.play().catch(() => {});
            }
          },
          { once: true },
        );
      }

      if (isGif) {
        video.loop = true;
        video.muted = true;
        video.addEventListener("click", (e) => {
          e.stopPropagation();
          if (video.paused) video.play().catch(() => {});
          else video.pause();
        });
      } else {
        video.controls = true;
      }

      box.innerHTML = "";
      box.appendChild(video);
      if (isGif) {
        const badge = document.createElement("span");
        badge.className = "unfurl-gif-tag";
        badge.textContent = "GIF";
        box.appendChild(badge);
      }

      const startPlay = () => {
        const p = video.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            video.muted = true;
            video.play().catch(() => {});
          });
        }
      };
      startPlay();
    },
    true,
  );
}

function upgradeStaticTwimgImages() {
  if (isLocalDev()) return;
  document.querySelectorAll('.unfurl-x img[src^="https://pbs.twimg.com/"]').forEach((img) => {
    const raw = img.getAttribute("src");
    if (!raw || img.dataset.proxied) return;
    img.dataset.proxied = "1";
    img.addEventListener(
      "error",
      () => {
        if (img.src !== raw) img.src = raw;
      },
      { once: true },
    );
    img.src = proxyMediaUrl(raw);
  });
}

// 绑定推文卡片内视频/GIF 原地播放与离线骨架实时补全
export function setupUnfurl(signal) {
  ensureVideoClickDelegate();
  upgradeStaticTwimgImages();

  document.querySelectorAll(".unfurl-card").forEach((card) => {
    if (!card.dataset.lightTracked) {
      card.dataset.lightTracked = "1";
      trackLight(card, signal);
    }
  });

  const pendings = [...document.querySelectorAll(".unfurl-pending[data-unfurl]")];
  if (!pendings.length) return;

  const hydrate = async (el) => {
    if (el.dataset.hydrating) return;
    el.dataset.hydrating = "1";
    const url = el.dataset.unfurl;
    if (!url) return;
    const data = await fetchLiveUnfurl(url);
    if (!data || signal?.aborted || !el.isConnected) return;
    const temp = document.createElement("div");
    temp.innerHTML = renderCardHtml(data);
    const next = temp.firstElementChild;
    if (next) {
      el.replaceWith(next);
      upgradeStaticTwimgImages();
      trackLight(next, signal);
    }
  };

  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            io.unobserve(entry.target);
            hydrate(entry.target);
          }
        }
      },
      { rootMargin: "240px" },
    );
    pendings.forEach((el) => io.observe(el));
    signal?.addEventListener("abort", () => io.disconnect());
  } else {
    pendings.forEach(hydrate);
  }
}
