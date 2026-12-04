import { mountGlass } from "./glass.js";
import { mountCelestial } from "./celestial.js";
import { bindPress, mountLensBar } from "./controls.js";
import { setupUnfurl } from "./unfurl.js";

const REPO_OWNER = "tjnujackyan";
const REPO_NAME = "yoonkee-blog";
const REPO_BRANCH = "main";
const TOKEN_KEY = "yoonkee.studio.token";

const CATEGORY_MAP = {
  notes: "学习笔记",
  agent: "Agent 实验",
  tools: "工具",
  project: "项目记录",
};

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
};

// ──── UTF-8 安全 Base64 编解码 ────
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = b64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function fileToBase64(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function esc(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch],
  );
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function compactNum(n) {
  if (n == null || !Number.isFinite(n)) return "";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function slugifyInput(raw, fallbackPrefix = "post") {
  const clean = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (clean) return clean;
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
  return `${fallbackPrefix}-${stamp}`;
}

// ──── Frontmatter 解析与序列化 ────
function parseMarkdownDoc(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw || "");
  if (!match) return { meta: {}, body: raw || "" };
  const [, yamlText, body] = match;
  const meta = {};
  const lines = yamlText.split(/\r?\n/);
  let currentListKey = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const listItem = /^\s*-\s+(.+)$/.exec(line);
    if (listItem && currentListKey) {
      meta[currentListKey].push(unquote(listItem[1].trim()));
      continue;
    }
    currentListKey = null;
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const val = rawVal.trim();
    if (!val) {
      meta[key] = [];
      currentListKey = key;
    } else if (val.startsWith("[") && val.endsWith("]")) {
      const inner = val.slice(1, -1).trim();
      meta[key] = inner
        ? inner.split(",").map((part) => unquote(part.trim())).filter(Boolean)
        : [];
    } else if (val === "true" || val === "false") {
      meta[key] = val === "true";
    } else {
      meta[key] = unquote(val);
    }
  }
  return { meta, body };
}

function unquote(str) {
  if ((str.startsWith('"') && str.endsWith('"')) || (str.startsWith("'") && str.endsWith("'"))) {
    return str.slice(1, -1).replace(/\\"/g, '"');
  }
  return str;
}

function yamlStr(val) {
  const s = String(val ?? "").trim();
  if (!s) return '""';
  if (/[:#[\]{}&*!|>'"%@`]/.test(s) || /^\s|\s$/.test(s)) {
    return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return s;
}

function serializeMarkdownDoc(kind, meta, body) {
  const lines = ["---"];
  if (kind === "posts") {
    lines.push(`title: ${yamlStr(meta.title || "未命名文章")}`);
    lines.push(`description: ${yamlStr(meta.description || "这是一篇新的博客记录。")}`);
    lines.push(`date: ${meta.date || todayIso()}`);
    if (meta.updated) lines.push(`updated: ${meta.updated}`);
    lines.push(`category: ${meta.category || "notes"}`);
    const tags = Array.isArray(meta.tags) ? meta.tags.filter(Boolean) : [];
    lines.push(`tags: [${tags.map((t) => yamlStr(t)).join(", ")}]`);
    if (meta.draft) lines.push("draft: true");
  } else if (kind === "notes") {
    lines.push(`date: ${meta.date || todayIso()}`);
    if (meta.title && meta.title.trim()) {
      lines.push(`title: ${yamlStr(meta.title.trim())}`);
    }
    if (meta.draft) lines.push("draft: true");
  } else {
    lines.push(`title: ${yamlStr(meta.title || "现在")}`);
    lines.push(`description: ${yamlStr(meta.description || "最近在忙什么。")}`);
    lines.push(`updated: ${meta.updated || todayIso()}`);
  }
  lines.push("---", "");
  const cleanBody = String(body || "").replace(/^\r?\n+/, "");
  return `${lines.join("\n")}${cleanBody.endsWith("\n") ? cleanBody : `${cleanBody}\n`}`;
}

// ──── 尝试平滑读取已有的 GitHub 登录 Token（兼容 Sveltia CMS 缓存） ────
async function recoverExistingToken() {
  const own = localStorage.getItem(TOKEN_KEY);
  if (own) return own;
  for (const key of ["sveltia-cms.user", "decap-cms-user", "netlify-cms-user"]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token) {
          localStorage.setItem(TOKEN_KEY, parsed.token);
          return parsed.token;
        }
      }
    } catch {
      /* ignore */
    }
  }
  // 探测 Sveltia CMS IndexedDB 存储
  if ("indexedDB" in window) {
    try {
      const token = await new Promise((resolve) => {
        const req = indexedDB.open("sveltia-cms");
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          try {
            const db = req.result;
            const names = [...db.objectStoreNames];
            if (!names.length) {
              db.close();
              resolve(null);
              return;
            }
            const tx = db.transaction(names[0], "readonly");
            const getReq = tx.objectStore(names[0]).get("sveltia-cms.user");
            getReq.onsuccess = () => {
              const val = getReq.result;
              db.close();
              resolve(val?.token || null);
            };
            getReq.onerror = () => {
              db.close();
              resolve(null);
            };
          } catch {
            resolve(null);
          }
        };
      });
      if (token) {
        localStorage.setItem(TOKEN_KEY, token);
        return token;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

// ──── GitHub REST API 存储适配器 ────
class GitHubStore {
  constructor(token) {
    this.mode = "github";
    this.token = token;
    this.user = null;
  }

  async api(path, options = {}) {
    const res = await fetch(`https://api.github.com${path}`, {
      ...options,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
    if (res.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      throw new Error("AUTH_EXPIRED");
    }
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.message || `GitHub API 请求失败 (${res.status})`);
    }
    if (res.status === 204) return null;
    return res.json();
  }

  async loadProfile() {
    this.user = await this.api("/user");
    return {
      name: this.user.name || this.user.login,
      login: this.user.login,
      avatar: this.user.avatar_url,
      subtitle: `${REPO_OWNER}/${REPO_NAME}`,
    };
  }

  async listAll() {
    const treeData = await this.api(
      `/repos/${REPO_OWNER}/${REPO_NAME}/git/trees/${REPO_BRANCH}?recursive=1&_=${Date.now()}`,
    );
    const tree = treeData.tree || [];
    const mdEntries = tree.filter(
      (item) =>
        item.type === "blob" &&
        (/^src\/content\/posts\/[^/]+\.mdx?$/.test(item.path) ||
          /^src\/content\/notes\/[^/]+\.md$/.test(item.path) ||
          item.path === "src/content/pages/now.md"),
    );
    const mediaEntries = tree
      .filter((item) => item.type === "blob" && /^public\/images\/[^/]+\.(png|jpe?g|webp|gif|svg|avif)$/i.test(item.path))
      .map((item) => {
        const name = item.path.split("/").pop();
        return {
          name,
          path: item.path,
          sha: item.sha,
          publicUrl: `/images/${name}`,
          previewUrl: `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/${item.path}`,
        };
      });

    // 并发获取每篇 Markdown 文件正文
    const docs = await Promise.all(
      mdEntries.map(async (item) => {
        const fileData = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${item.path}?ref=${REPO_BRANCH}`);
        const raw = base64ToUtf8(fileData.content || "");
        return buildEntryFromRaw(item.path, raw, fileData.sha);
      }),
    );

    return { docs, media: mediaEntries };
  }

  async saveFile(path, rawContent, sha, commitMessage) {
    const body = {
      message: commitMessage,
      content: utf8ToBase64(rawContent),
      branch: REPO_BRANCH,
    };
    if (sha) body.sha = sha;
    const res = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`, {
      method: "PUT",
      body: JSON.stringify(body),
    });
    return { sha: res.content?.sha };
  }

  async deleteFile(path, sha, commitMessage) {
    await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`, {
      method: "DELETE",
      body: JSON.stringify({
        message: commitMessage,
        sha,
        branch: REPO_BRANCH,
      }),
    });
  }

  async uploadImage(file, safeName) {
    const path = `public/images/${safeName}`;
    let existingSha;
    try {
      const hit = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}?ref=${REPO_BRANCH}`);
      existingSha = hit?.sha;
    } catch {
      /* 新图片无需 sha */
    }
    const b64 = await fileToBase64(file);
    const res = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`, {
      method: "PUT",
      body: JSON.stringify({
        message: `media: 上传图片 ${safeName}`,
        content: b64,
        branch: REPO_BRANCH,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });
    const blobUrl = URL.createObjectURL(file);
    return {
      name: safeName,
      path,
      sha: res.content?.sha,
      publicUrl: `/images/${safeName}`,
      previewUrl: blobUrl,
    };
  }
}

// ──── 本地文件夹 File System Access API 存储适配器 ────
class LocalFolderStore {
  constructor(rootHandle) {
    this.mode = "local";
    this.root = rootHandle;
  }

  async loadProfile() {
    return {
      name: "本地工作区",
      login: this.root.name || "yoonkee-blog",
      avatar: "",
      subtitle: "直接读写本地磁盘文件",
    };
  }

  async getDir(parts, create = false) {
    let cur = this.root;
    for (const part of parts) {
      cur = await cur.getDirectoryHandle(part, { create });
    }
    return cur;
  }

  async listAll() {
    const docs = [];
    const readFolder = async (dirParts, regex) => {
      try {
        const dir = await this.getDir(dirParts, false);
        for await (const [name, handle] of dir.entries()) {
          if (handle.kind === "file" && regex.test(name)) {
            const file = await handle.getFile();
            const raw = await file.text();
            docs.push(buildEntryFromRaw(`${dirParts.join("/")}/${name}`, raw, "local"));
          }
        }
      } catch {
        /* 文件夹不存在时跳过 */
      }
    };

    await readFolder(["src", "content", "posts"], /\.mdx?$/i);
    await readFolder(["src", "content", "notes"], /\.md$/i);
    await readFolder(["src", "content", "pages"], /^now\.md$/i);

    const media = [];
    try {
      const imgDir = await this.getDir(["public", "images"], false);
      for await (const [name, handle] of imgDir.entries()) {
        if (handle.kind === "file" && /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(name)) {
          const file = await handle.getFile();
          media.push({
            name,
            path: `public/images/${name}`,
            sha: "local",
            publicUrl: `/images/${name}`,
            previewUrl: URL.createObjectURL(file),
          });
        }
      }
    } catch {
      /* public/images 尚未创建 */
    }

    return { docs, media };
  }

  async saveFile(path, rawContent) {
    const parts = path.split("/");
    const fileName = parts.pop();
    const dir = await this.getDir(parts, true);
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(rawContent);
    await writable.close();
    return { sha: "local" };
  }

  async deleteFile(path) {
    const parts = path.split("/");
    const fileName = parts.pop();
    const dir = await this.getDir(parts, false);
    await dir.removeEntry(fileName);
  }

  async uploadImage(file, safeName) {
    const dir = await this.getDir(["public", "images"], true);
    const fileHandle = await dir.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(await file.arrayBuffer());
    await writable.close();
    const blobUrl = URL.createObjectURL(file);
    return {
      name: safeName,
      path: `public/images/${safeName}`,
      sha: "local",
      publicUrl: `/images/${safeName}`,
      previewUrl: blobUrl,
    };
  }
}

function buildEntryFromRaw(path, raw, sha) {
  let kind = "posts";
  if (path.includes("/notes/")) kind = "notes";
  else if (path.includes("/pages/")) kind = "pages";
  const fileName = path.split("/").pop() || "";
  const slug = fileName.replace(/\.mdx?$/i, "");
  const ext = fileName.endsWith(".mdx") ? "mdx" : "md";
  const { meta, body } = parseMarkdownDoc(raw);
  return {
    id: path,
    path,
    slug,
    ext,
    kind,
    sha,
    isNew: false,
    dirty: false,
    meta: {
      title: meta.title || "",
      description: meta.description || "",
      date: meta.date || meta.updated || todayIso(),
      updated: meta.updated || "",
      category: meta.category || "notes",
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      draft: Boolean(meta.draft),
    },
    body,
    savedRaw: raw,
  };
}

// ──── 与博客正文同构的实时 Markdown + 单行链接卡片渲染器 ────
function renderInline(text, resolveImgUrl) {
  let s = esc(text);
  // 行内代码
  const codeSlots = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSlots.push(`<code>${code}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });
  // 图片
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, src, title) => {
    const realSrc = resolveImgUrl(src);
    if (title) {
      return `<figure><img src="${realSrc}" alt="${alt}" loading="lazy" /><figcaption>${title}</figcaption></figure>`;
    }
    return `<img src="${realSrc}" alt="${alt}" loading="lazy" />`;
  });
  // 链接
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const external = /^https?:\/\//i.test(href);
    return `<a href="${href}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
  });
  // 粗体与斜体
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  // 还原行内代码
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSlots[Number(idx)] || "");
  return s;
}

function detectStandaloneUrl(trimmedLine) {
  // 纯 URL 或站内路径
  if (/^(https?:\/\/\S+|\/(?:posts|notes)\/[a-z0-9-]+)\/?$/i.test(trimmedLine)) {
    return trimmedLine;
  }
  // [https://...](https://...) 形式
  const mdLink = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(trimmedLine);
  if (mdLink) {
    const label = mdLink[1].trim();
    const href = mdLink[2].trim();
    if (
      (label === href || label.replace(/\/$/, "") === href.replace(/\/$/, "") || /^https?:\/\/\S+$/i.test(label)) &&
      (/^https?:\/\//i.test(href) || /^\/(?:posts|notes)\/[a-z0-9-]+\/?$/i.test(href))
    ) {
      return href;
    }
  }
  return null;
}

function renderUnfurlPreviewCard(url, internalResolver, cacheMap) {
  const internal = internalResolver(url);
  if (internal) {
    return `<div class="unfurl-card unfurl-internal glass">
      <a class="unfurl-internal-inner" href="${esc(internal.url)}" target="_blank">
        <span class="unfurl-kicker">${esc(internal.badge)}</span>
        <strong class="unfurl-title">${esc(internal.title)}</strong>
        ${internal.description ? `<p class="unfurl-desc">${esc(internal.description)}</p>` : ""}
      </a>
    </div>`;
  }

  const cached = cacheMap.get(url);
  if (cached && cached.kind === "x") {
    const lines = String(cached.description || "")
      .split(/\n+/)
      .filter(Boolean)
      .map((l) => `<p class="unfurl-x-line">${esc(l)}</p>`)
      .join("");
    let mediaHtml = "";
    if (Array.isArray(cached.media) && cached.media.length) {
      const m = cached.media[0];
      if (m.kind === "video" || m.kind === "gif") {
        const isGif = m.kind === "gif";
        mediaHtml = `<div class="unfurl-x-media is-video" data-inline-video="${esc(m.url)}"${isGif ? ' data-is-gif="1"' : ""}>
          ${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy" />` : ""}
          <button type="button" class="unfurl-x-play" aria-label="播放"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5.5v13l10.5-6.5L8 5.5z"></path></svg></button>
          ${isGif ? '<span class="unfurl-gif-tag">GIF</span>' : ""}
        </div>`;
      } else {
        const cols = Math.min(cached.media.length, 2);
        mediaHtml = `<div class="unfurl-x-media is-grid cols-${cols}">${cached.media.map((p) => `<img src="${esc(p.url)}" alt="" loading="lazy" />`).join("")}</div>`;
      }
    }
    return `<div class="unfurl-card unfurl-x glass">
      <a class="unfurl-x-head" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
        ${cached.authorAvatar ? `<img class="unfurl-x-avatar" src="${esc(cached.authorAvatar)}" alt="" width="40" height="40" />` : `<span class="unfurl-x-avatar is-fallback">X</span>`}
        <div class="unfurl-x-author">
          <div class="unfurl-x-name-row"><strong>${esc(cached.authorName || cached.authorHandle)}</strong><span class="unfurl-x-verified">✓</span></div>
          <span class="unfurl-x-handle">@${esc(cached.authorHandle || "")}${cached.publishedAt ? ` · ${esc(cached.publishedAt)}` : ""}</span>
        </div>
        <span class="unfurl-x-logo">𝕏</span>
      </a>
      ${lines ? `<a class="unfurl-x-body" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${lines}</a>` : ""}
      ${mediaHtml}
    </div>`;
  }

  if (cached && cached.kind === "github") {
    const dot = LANG_COLORS[cached.language] || "#8b949e";
    return `<div class="unfurl-card unfurl-gh glass">
      <a class="unfurl-gh-inner" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
        <div class="unfurl-gh-top">
          ${cached.authorAvatar ? `<img class="unfurl-gh-avatar" src="${esc(cached.authorAvatar)}" alt="" width="24" height="24" />` : ""}
          <strong class="unfurl-gh-name">${esc(cached.repoFullName || cached.title)}</strong>
          <span class="unfurl-gh-mark">GitHub ↗</span>
        </div>
        ${cached.description ? `<p class="unfurl-desc">${esc(cached.description)}</p>` : ""}
        <div class="unfurl-gh-meta">
          ${cached.language ? `<span class="unfurl-lang"><i class="unfurl-lang-dot" style="background:${dot}"></i>${esc(cached.language)}</span>` : ""}
          ${cached.stars != null ? `<span>★ ${esc(compactNum(cached.stars))}</span>` : ""}
          ${cached.forks != null ? `<span>⑂ ${esc(compactNum(cached.forks))}</span>` : ""}
        </div>
      </a>
    </div>`;
  }

  if (cached && cached.kind === "web") {
    const hasCover = Boolean(cached.image);
    return `<div class="unfurl-card unfurl-web glass ${hasCover ? "has-cover" : "is-compact"}">
      <a class="unfurl-web-inner" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
        ${hasCover ? `<div class="unfurl-web-cover"><img src="${esc(cached.image)}" alt="" loading="lazy" /></div>` : ""}
        <div class="unfurl-web-copy">
          <div class="unfurl-web-source">
            ${cached.favicon ? `<img class="unfurl-favicon" src="${esc(cached.favicon)}" alt="" width="16" height="16" />` : ""}
            <span class="unfurl-domain">${esc(cached.siteName || cached.domain || url)}</span>
          </div>
          <strong class="unfurl-title">${esc(cached.title || url)}</strong>
          ${cached.description ? `<p class="unfurl-desc">${esc(cached.description)}</p>` : ""}
        </div>
      </a>
    </div>`;
  }

  // 尚未缓存的外链输出 .unfurl-pending，交由 setupUnfurl 实时抓取展开
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* keep */
  }
  return `<div class="unfurl-card unfurl-pending glass" data-unfurl="${esc(url)}">
    <a class="unfurl-link-hit" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
      <span class="unfurl-domain">${esc(host)} · 正在加载卡片预览…</span>
      <strong class="unfurl-title">${esc(url)}</strong>
    </a>
  </div>`;
}

function renderMarkdownToHtml(markdown, { resolveImgUrl, resolveInternal, unfurlCache }) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 围栏代码块
    const fence = /^```([A-Za-z0-9_-]*)/.exec(trimmed);
    if (fence) {
      const lang = fence[1] || "text";
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(esc(lines[i]));
        i += 1;
      }
      i += 1;
      out.push(
        `<div class="codeblock"><div class="codeblock-bar"><span class="codeblock-lang">${esc(lang)}</span></div><pre class="astro-code"><code>${codeLines.join("\n")}</code></pre></div>`,
      );
      continue;
    }

    // 标题
    const heading = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2], resolveImgUrl)}</h${level}>`);
      i += 1;
      continue;
    }

    // 水平线
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    // 引用块
    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote><p>${quoteLines.map((l) => renderInline(l, resolveImgUrl)).join("<br />")}</p></blockquote>`);
      continue;
    }

    // 表格
    if (trimmed.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => renderInline(c.trim(), resolveImgUrl));
      const headers = parseRow(lines[i]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      out.push(
        `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${bodyRows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
          .join("")}</tbody></table></div>`,
      );
      continue;
    }

    // 列表
    if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const tag = ordered ? "ol" : "ul";
      const items = [];
      while (i < lines.length && /^([-*+]|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^([-*+]|\d+\.)\s+/, ""), resolveImgUrl)}</li>`);
        i += 1;
      }
      out.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

    // 普通段落或单行独立链接卡片
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s+|```|>\s?|(-{3,}|\*{3,})|([-*+]|\d+\.)\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    if (paraLines.length === 1) {
      const standalone = detectStandaloneUrl(paraLines[0]);
      if (standalone) {
        out.push(renderUnfurlPreviewCard(standalone, resolveInternal, unfurlCache));
        continue;
      }
    }

    out.push(`<p>${paraLines.map((l) => renderInline(l, resolveImgUrl)).join("<br />")}</p>`);
  }

  return out.join("\n");
}

// ──── 主工作台控制器 ────
function bootStudio() {
  const controller = new AbortController();
  const { signal } = controller;

  mountCelestial(signal);
  mountGlass(document);

  // 预载构建期的外链卡片缓存
  const unfurlCache = new Map();
  const seedEl = document.getElementById("studio-unfurl-seed");
  if (seedEl?.textContent) {
    try {
      const parsed = JSON.parse(seedEl.textContent);
      Object.entries(parsed).forEach(([k, v]) => unfurlCache.set(k, v));
    } catch {
      /* ignore */
    }
  }

  const localBlobMap = new Map();

  const state = {
    store: null,
    section: "posts", // "posts" | "notes" | "pages" | "media"
    catFilter: "all", // "all" | "notes" | "agent" | "tools" | "project" | "draft"
    search: "",
    docs: [],
    media: [],
    activeId: null,
    viewMode: "split", // "split" | "edit" | "preview"
    saving: false,
  };

  // DOM 引用
  const $ = (sel) => document.querySelector(sel);
  const shell = $("[data-studio-shell]");
  const authGate = $("[data-auth-gate]");
  const toastEl = $("[data-studio-toast]");
  const toastText = $("[data-toast-text]");
  const listTitle = $("[data-list-title]");
  const listSearch = $("[data-list-search]");
  const itemsBox = $("[data-studio-items]");
  const newBtn = $("[data-new-doc]");
  const editorWrap = $("[data-editor-wrap]");
  const mediaView = $("[data-media-view]");
  const mediaGrid = $("[data-media-grid]");
  const slugPrefix = $("[data-slug-prefix]");
  const slugInput = $("[data-slug-input]");
  const deleteBtn = $("[data-delete-doc]");
  const syncLabel = $("[data-sync-state]");
  const saveBtn = $("[data-save-doc]");
  const titleInput = $("[data-meta-title]");
  const descInput = $("[data-meta-desc]");
  const catWrap = $("[data-prop-cat-wrap]");
  const catSelect = $("[data-meta-category]");
  const dateInput = $("[data-meta-date]");
  const tagsWrap = $("[data-prop-tags-wrap]");
  const tagsChips = $("[data-tags-chips]");
  const tagInput = $("[data-tag-input]");
  const draftWrap = $("[data-prop-draft-wrap]");
  const draftCheck = $("[data-meta-draft]");
  const stageEl = $("[data-studio-stage]");
  const editorCol = $("[data-editor-col]");
  const textarea = $("[data-body-input]");
  const previewInner = $("[data-preview-inner]");
  const previewKicker = $("[data-preview-kicker]");
  const wordStats = $("[data-word-stats]");
  const filePicker = $("[data-image-picker]");

  let toastTimer = 0;
  function showToast(text, tone = "ok", ms = 3200) {
    if (!toastEl || !toastText) return;
    toastEl.dataset.tone = tone;
    toastText.textContent = text;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    if (ms > 0) {
      toastTimer = window.setTimeout(() => toastEl.classList.remove("is-visible"), ms);
    }
  }

  // 分段透镜控件（分栏 / 编辑 / 预览）
  const modeSeg = $("[data-mode-seg]");
  const modePill = modeSeg?.querySelector("[data-seg-pill]");
  const modeBtns = modeSeg ? [...modeSeg.querySelectorAll("button[data-view-mode]")] : [];
  const modeLens =
    modeSeg && modePill
      ? mountLensBar(
          modeSeg,
          {
            items: modeBtns,
            pill: modePill,
            activeIndex: 0,
            hoverPreview: false,
            growX: 14,
            growY: 9,
            onSelect: (btn) => setViewMode(btn?.dataset.viewMode || "split"),
          },
          signal,
        )
      : null;

  function setViewMode(mode) {
    state.viewMode = mode;
    if (stageEl) stageEl.dataset.view = mode;
    modeBtns.forEach((btn, idx) => {
      const on = btn.dataset.viewMode === mode;
      btn.setAttribute("aria-checked", on ? "true" : "false");
      if (on) modeLens?.select(idx, false);
    });
  }
  modeBtns.forEach((btn) => btn.addEventListener("click", () => setViewMode(btn.dataset.viewMode || "split"), { signal }));

  // 按钮阻尼按压手感
  document
    .querySelectorAll(".studio-new-btn, .studio-save-btn, .studio-icon-btn, .studio-mini-btn, .studio-auth-primary, .studio-auth-secondary")
    .forEach((el) => bindPress(el, signal));

  // 日/夜天色一键切换
  $("[data-toggle-theme]")?.addEventListener(
    "click",
    () => {
      const isDarkSky = document.documentElement.dataset.ink === "light";
      window.__sky?.setTime(isDarkSky ? 720 : 1350, true);
    },
    { signal },
  );

  // 专注全屏折叠侧栏
  $("[data-toggle-focus]")?.addEventListener(
    "click",
    () => {
      shell?.classList.toggle("is-focus");
      window.setTimeout(() => modeLens?.refresh(), 360);
    },
    { signal },
  );

  function activeDoc() {
    return state.docs.find((d) => d.id === state.activeId) || null;
  }

  function resolveImgUrl(src) {
    if (localBlobMap.has(src)) return localBlobMap.get(src);
    const hit = state.media.find((m) => m.publicUrl === src);
    if (hit?.previewUrl) return hit.previewUrl;
    return src;
  }

  function resolveInternalCard(rawUrl) {
    let clean = rawUrl.replace(/\/$/, "");
    try {
      if (/^https?:\/\//i.test(rawUrl)) {
        const u = new URL(rawUrl);
        if (u.hostname !== "yoonkee.com" && u.hostname !== location.hostname) return null;
        clean = u.pathname.replace(/\/$/, "");
      }
    } catch {
      return null;
    }
    const pm = /^\/posts\/([a-z0-9-]+)$/i.exec(clean);
    const nm = /^\/notes\/([a-z0-9-]+)$/i.exec(clean);
    if (!pm && !nm) return null;
    const targetKind = pm ? "posts" : "notes";
    const slug = (pm?.[1] || nm?.[1]) || "";
    const hit = state.docs.find((d) => d.kind === targetKind && d.slug === slug);
    if (!hit) return null;
    return {
      url: clean,
      badge: targetKind === "posts" ? `${CATEGORY_MAP[hit.meta.category] || "文章"} · 站内文章` : `短想法 · ${hit.meta.date}`,
      title: hit.meta.title || (targetKind === "posts" ? slug : `短想法 · ${hit.meta.date}`),
      description: hit.meta.description || hit.body.replace(/[#>*_`[\]()]/g, "").slice(0, 96),
    };
  }

  // 渲染左侧计数与激活态
  function renderRailCounts() {
    const posts = state.docs.filter((d) => d.kind === "posts");
    const notes = state.docs.filter((d) => d.kind === "notes");
    const pages = state.docs.filter((d) => d.kind === "pages");

    const setCount = (key, val) => {
      const el = $(`[data-count="${key}"]`);
      if (el) el.textContent = String(val);
    };
    setCount("posts", posts.length);
    setCount("cat-notes", posts.filter((d) => d.meta.category === "notes").length);
    setCount("cat-agent", posts.filter((d) => d.meta.category === "agent").length);
    setCount("cat-tools", posts.filter((d) => d.meta.category === "tools").length);
    setCount("cat-project", posts.filter((d) => d.meta.category === "project").length);
    setCount("cat-draft", state.docs.filter((d) => d.meta.draft).length);
    setCount("notes", notes.length);
    setCount("pages", pages.length);
    setCount("media", state.media.length);

    document.querySelectorAll("[data-nav-target]").forEach((btn) => {
      const sec = btn.dataset.navTarget;
      const cat = btn.dataset.navCat || "all";
      const active = state.section === sec && (sec !== "posts" || state.catFilter === cat);
      btn.classList.toggle("is-active", active);
    });
  }

  function filteredDocs() {
    const q = state.search.trim().toLowerCase();
    let list = [];
    if (state.section === "posts") {
      if (state.catFilter === "draft") {
        list = state.docs.filter((d) => d.meta.draft);
      } else {
        list = state.docs.filter(
          (d) => d.kind === "posts" && (state.catFilter === "all" || d.meta.category === state.catFilter),
        );
      }
    } else if (state.section === "notes") {
      list = state.docs.filter((d) => d.kind === "notes");
    } else if (state.section === "pages") {
      list = state.docs.filter((d) => d.kind === "pages");
    }

    if (q) {
      list = list.filter((d) =>
        `${d.slug} ${d.meta.title} ${d.meta.description} ${(d.meta.tags || []).join(" ")} ${d.body}`
          .toLowerCase()
          .includes(q),
      );
    }

    return list.sort((a, b) => String(b.meta.date || "").localeCompare(String(a.meta.date || "")));
  }

  function renderList() {
    renderRailCounts();
    const titles = {
      posts: state.catFilter === "all" ? "全部文章" : state.catFilter === "draft" ? "草稿箱" : CATEGORY_MAP[state.catFilter] || "文章",
      notes: "短想法",
      pages: "独立页面",
      media: "媒体图库",
    };
    if (listTitle) listTitle.textContent = titles[state.section] || "内容";
    if (newBtn) {
      newBtn.hidden = state.section === "pages" || state.section === "media";
      newBtn.textContent = state.section === "notes" ? "+ 写想法" : "+ 写文章";
    }

    if (state.section === "media") {
      editorWrap.hidden = true;
      mediaView.hidden = false;
      itemsBox.innerHTML = `<div class="studio-empty-list">右侧展示 public/images 中的全部图片，支持一键上传或复制链接。</div>`;
      renderMediaGrid();
      return;
    }

    editorWrap.hidden = false;
    mediaView.hidden = true;

    const rows = filteredDocs();
    if (!rows.length) {
      itemsBox.innerHTML = `<div class="studio-empty-list">当前筛选下还没有内容</div>`;
      return;
    }

    itemsBox.innerHTML = rows
      .map((doc) => {
        const active = doc.id === state.activeId;
        const displayTitle =
          doc.meta.title ||
          (doc.kind === "notes"
            ? doc.body.replace(/\s+/g, " ").trim().slice(0, 28) || `短想法 · ${doc.meta.date}`
            : doc.slug);
        const summary =
          doc.meta.description ||
          doc.body
            .replace(/```[\s\S]*?```/g, "")
            .replace(/[#>*_`[\]()]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 72);
        return `<button type="button" class="studio-item${active ? " is-active" : ""}" data-doc-id="${esc(doc.id)}">
          <div class="studio-item-top">
            <span>${esc(doc.meta.date || "")}</span>
            <span class="studio-item-badges">
              ${doc.dirty || doc.isNew ? '<i class="studio-dirty-dot" title="有未保存修改"></i>' : ""}
              ${doc.meta.draft ? '<span class="studio-chip is-draft">草稿</span>' : ""}
              ${doc.kind === "posts" ? `<span class="studio-chip">${esc(CATEGORY_MAP[doc.meta.category] || doc.meta.category)}</span>` : ""}
            </span>
          </div>
          <strong>${esc(displayTitle)}</strong>
          ${summary ? `<p>${esc(summary)}</p>` : ""}
        </button>`;
      })
      .join("");
  }

  function renderMediaGrid() {
    if (!mediaGrid) return;
    if (!state.media.length) {
      mediaGrid.innerHTML = `<p style="color:var(--ink-faint);font-size:14px">public/images 目录下暂无图片，点击右上角「上传图片」添加。</p>`;
      return;
    }
    mediaGrid.innerHTML = state.media
      .map(
        (m) => `<div class="studio-media-card">
        <div class="studio-media-thumb"><img src="${esc(m.previewUrl)}" alt="${esc(m.name)}" loading="lazy" /></div>
        <div class="studio-media-foot">
          <span title="${esc(m.publicUrl)}">${esc(m.name)}</span>
          <button type="button" data-copy-md="![${esc(m.name)}](${esc(m.publicUrl)})">复制</button>
        </div>
      </div>`,
      )
      .join("");
  }

  function renderTagsChips(doc) {
    if (!tagsChips) return;
    const tags = Array.isArray(doc.meta.tags) ? doc.meta.tags : [];
    tagsChips.innerHTML = tags
      .map(
        (t, idx) =>
          `<span class="studio-tag-chip">${esc(t)}<button type="button" data-remove-tag="${idx}" aria-label="移除标签">×</button></span>`,
      )
      .join("");
  }

  function syncToolbarState(doc) {
    if (!doc) return;
    if (syncLabel) {
      syncLabel.textContent = doc.isNew ? "新建未发布" : doc.dirty ? "有未保存修改" : "已同步";
    }
    if (saveBtn) {
      saveBtn.disabled = state.saving;
      saveBtn.textContent = state.saving
        ? "正在保存…"
        : doc.meta.draft
          ? "保存草稿"
          : state.store?.mode === "local"
            ? "保存到本地"
            : "保存并发布";
    }
    if (deleteBtn) {
      deleteBtn.hidden = doc.kind === "pages";
    }
  }

  let previewTimer = 0;
  function updateLivePreview(immediate = false) {
    const doc = activeDoc();
    if (!doc) return;
    const rawChars = doc.body.replace(/\s+/g, "").length;
    const mins = Math.max(1, Math.round(rawChars / 380));
    if (wordStats) {
      wordStats.textContent = `${rawChars} 字 · 约 ${mins} 分钟阅读`;
    }

    const run = () => {
      if (previewKicker) {
        const label =
          doc.kind === "posts"
            ? `${doc.meta.date} · ${CATEGORY_MAP[doc.meta.category] || "文章"}${doc.meta.draft ? " · 草稿预览" : ""}`
            : doc.kind === "notes"
              ? `${doc.meta.date} · 短想法预览`
              : `最近更新 ${doc.meta.updated || doc.meta.date}`;
        previewKicker.textContent = label;
      }
      const titleHtml = doc.meta.title ? `<h1 style="font-size:clamp(26px,2.6vw,36px);margin-bottom:0.6em">${esc(doc.meta.title)}</h1>` : "";
      const bodyHtml = renderMarkdownToHtml(doc.body, {
        resolveImgUrl,
        resolveInternal: resolveInternalCard,
        unfurlCache,
      });
      previewInner.innerHTML = `${titleHtml}${bodyHtml || '<p style="color:var(--ink-faint)">在左侧输入 Markdown 正文，单行粘贴链接将自动渲染为预览卡片…</p>'}`;
      // 激活预览区内未缓存的外链动态展开与视频点击播放
      setupUnfurl(signal);
    };

    window.clearTimeout(previewTimer);
    if (immediate) run();
    else previewTimer = window.setTimeout(run, 90);
  }

  function selectDoc(id) {
    state.activeId = id;
    const doc = activeDoc();
    renderList();
    if (!doc) return;

    const isPost = doc.kind === "posts";
    const isNote = doc.kind === "notes";
    const isPage = doc.kind === "pages";

    if (slugPrefix) {
      slugPrefix.textContent = isPost ? "/posts/" : isNote ? "/notes/" : "/";
    }
    if (slugInput) {
      slugInput.value = doc.slug;
      slugInput.readOnly = !doc.isNew;
    }

    if (titleInput) {
      titleInput.value = doc.meta.title || "";
      titleInput.placeholder = isNote ? "可选小标题（短想法可直接留空写正文）…" : "输入文章标题…";
    }
    if (descInput) {
      descInput.hidden = isNote;
      descInput.value = doc.meta.description || "";
    }
    if (catWrap) catWrap.hidden = !isPost;
    if (catSelect) catSelect.value = doc.meta.category || "notes";
    if (dateInput) dateInput.value = (isPage ? doc.meta.updated : doc.meta.date) || todayIso();
    if (tagsWrap) tagsWrap.hidden = !isPost;
    if (draftWrap) draftWrap.hidden = isPage;
    if (draftCheck) draftCheck.checked = Boolean(doc.meta.draft);

    renderTagsChips(doc);
    if (textarea) textarea.value = doc.body || "";
    syncToolbarState(doc);
    updateLivePreview(true);
  }

  function markDirty() {
    const doc = activeDoc();
    if (!doc) return;
    const nextRaw = serializeMarkdownDoc(doc.kind, doc.meta, doc.body);
    doc.dirty = doc.isNew || nextRaw !== doc.savedRaw;
    syncToolbarState(doc);
    renderList();
  }

  // ──── 创建新文章或新短想法 ────
  function createNewEntry(kind) {
    const date = todayIso();
    const isNote = kind === "notes";
    const defaultSlug = isNote
      ? `${date}-note-${String(new Date().getHours()).padStart(2, "0")}${String(new Date().getMinutes()).padStart(2, "0")}`
      : `new-post-${String(Date.now()).slice(-4)}`;
    const folder = isNote ? "src/content/notes" : "src/content/posts";
    const path = `${folder}/${defaultSlug}.md`;
    const defaultCat = state.catFilter !== "all" && state.catFilter !== "draft" ? state.catFilter : "notes";

    const entry = {
      id: path,
      path,
      slug: defaultSlug,
      ext: "md",
      kind,
      sha: null,
      isNew: true,
      dirty: true,
      meta: {
        title: "",
        description: "",
        date,
        updated: "",
        category: defaultCat,
        tags: [],
        draft: false,
      },
      body: "",
      savedRaw: "",
    };
    state.docs.unshift(entry);
    state.section = kind;
    selectDoc(entry.id);
    if (isNote) textarea?.focus();
    else titleInput?.focus();
  }

  // ──── 保存当前文档 ────
  async function saveActiveDoc() {
    const doc = activeDoc();
    if (!doc || !state.store || state.saving) return;

    if (doc.kind === "posts" && !doc.meta.title.trim()) {
      showToast("请先填写文章标题", "warn");
      titleInput?.focus();
      return;
    }

    // 新建条目整理合法文件名 slug
    if (doc.isNew) {
      const cleanSlug = slugifyInput(slugInput?.value || doc.meta.title, doc.kind === "notes" ? `${doc.meta.date}-note` : "post");
      const folder = doc.kind === "notes" ? "src/content/notes" : "src/content/posts";
      const nextPath = `${folder}/${cleanSlug}.md`;
      if (state.docs.some((d) => d !== doc && d.path === nextPath)) {
        showToast(`文件名 ${cleanSlug}.md 已存在，请换一个别名`, "error");
        slugInput?.focus();
        return;
      }
      doc.slug = cleanSlug;
      doc.path = nextPath;
      doc.id = nextPath;
      state.activeId = nextPath;
      if (slugInput) slugInput.value = cleanSlug;
    }

    const raw = serializeMarkdownDoc(doc.kind, doc.meta, doc.body);
    const actionWord = doc.isNew ? "新增" : "更新";
    const label = doc.meta.title || doc.slug;
    const commitMsg = `content(${doc.kind}): ${actionWord} ${label}`;

    state.saving = true;
    syncToolbarState(doc);
    showToast(state.store.mode === "local" ? "正在写入本地文件…" : "正在提交到 GitHub…", "busy", 0);

    try {
      const res = await state.store.saveFile(doc.path, raw, doc.sha, commitMsg);
      doc.sha = res.sha || doc.sha;
      doc.isNew = false;
      doc.dirty = false;
      doc.savedRaw = raw;
      if (slugInput) slugInput.readOnly = true;
      state.saving = false;
      syncToolbarState(doc);
      renderList();
      showToast(
        state.store.mode === "local"
          ? "已写入本地仓库文件"
          : "已提交至 GitHub，Cloudflare 正在自动构建上线",
        "ok",
        3800,
      );
    } catch (err) {
      state.saving = false;
      syncToolbarState(doc);
      if (err?.message === "AUTH_EXPIRED") {
        authGate.hidden = false;
        showToast("登录已过期，请重新连接 GitHub", "error");
      } else {
        showToast(`保存失败：${err?.message || err}`, "error", 5000);
      }
    }
  }

  // ──── 删除当前文档 ────
  async function deleteActiveDoc() {
    const doc = activeDoc();
    if (!doc || doc.kind === "pages" || !state.store) return;
    const name = doc.meta.title || doc.slug;
    if (!window.confirm(`确定要永久删除「${name}」吗？此操作会直接提交删除到仓库。`)) return;

    if (doc.isNew) {
      state.docs = state.docs.filter((d) => d !== doc);
      const next = filteredDocs()[0];
      selectDoc(next?.id || null);
      showToast("已移除未保存草稿", "ok");
      return;
    }

    showToast("正在删除文件…", "busy", 0);
    try {
      await state.store.deleteFile(doc.path, doc.sha, `content(${doc.kind}): 删除 ${name}`);
      state.docs = state.docs.filter((d) => d !== doc);
      const next = filteredDocs()[0];
      selectDoc(next?.id || null);
      showToast(`已删除「${name}」`, "ok");
    } catch (err) {
      showToast(`删除失败：${err?.message || err}`, "error", 4500);
    }
  }

  // ──── 上传图片并插入光标位置 ────
  function insertAtCursor(snippet) {
    if (!textarea) return;
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    const before = textarea.value.slice(0, start);
    const after = textarea.value.slice(end);
    textarea.value = `${before}${snippet}${after}`;
    const caret = start + snippet.length;
    textarea.setSelectionRange(caret, caret);
    textarea.focus();
    const doc = activeDoc();
    if (doc) {
      doc.body = textarea.value;
      markDirty();
      updateLivePreview(true);
    }
  }

  async function handleImageFiles(files, insertIntoEditor = true) {
    if (!state.store || !files?.length) return;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const base = file.name
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "img";
      const safeName = `${todayIso().replace(/-/g, "")}-${base}-${String(Date.now()).slice(-4)}.${ext}`;

      showToast(`正在上传图片 ${safeName}…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadImage(file, safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        renderRailCounts();
        if (state.section === "media") renderMediaGrid();
        if (insertIntoEditor && state.section !== "media") {
          const needBreak = textarea.value && !textarea.value.endsWith("\n") ? "\n" : "";
          insertAtCursor(`${needBreak}![${base}](${uploaded.publicUrl})\n`);
        }
        showToast(`图片已上传：${uploaded.publicUrl}`, "ok");
      } catch (err) {
        showToast(`图片上传失败：${err?.message || err}`, "error", 4500);
      }
    }
  }

  // ──── 绑定表单与编辑器交互事件 ────
  document.querySelectorAll("[data-nav-target]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        state.section = btn.dataset.navTarget || "posts";
        state.catFilter = btn.dataset.navCat || "all";
        renderList();
        if (state.section !== "media") {
          const rows = filteredDocs();
          if (rows.length && !rows.some((r) => r.id === state.activeId)) {
            selectDoc(rows[0].id);
          } else if (rows.length) {
            selectDoc(state.activeId);
          }
        }
      },
      { signal },
    );
  });

  itemsBox?.addEventListener(
    "click",
    (e) => {
      const item = e.target.closest("[data-doc-id]");
      if (item?.dataset.docId) selectDoc(item.dataset.docId);
    },
    { signal },
  );

  listSearch?.addEventListener(
    "input",
    () => {
      state.search = listSearch.value;
      renderList();
    },
    { signal },
  );

  newBtn?.addEventListener(
    "click",
    () => createNewEntry(state.section === "notes" ? "notes" : "posts"),
    { signal },
  );

  saveBtn?.addEventListener("click", saveActiveDoc, { signal });
  deleteBtn?.addEventListener("click", deleteActiveDoc, { signal });

  slugInput?.addEventListener(
    "input",
    () => {
      const doc = activeDoc();
      if (doc && doc.isNew) doc.slug = slugInput.value.trim();
    },
    { signal },
  );

  titleInput?.addEventListener(
    "input",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      doc.meta.title = titleInput.value;
      if (doc.isNew && doc.kind === "posts" && slugInput && slugInput.value.startsWith("new-post-")) {
        const ascii = slugifyInput(titleInput.value, "");
        if (ascii && !ascii.startsWith("-")) slugInput.value = ascii;
      }
      markDirty();
      updateLivePreview();
    },
    { signal },
  );

  descInput?.addEventListener(
    "input",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      doc.meta.description = descInput.value;
      markDirty();
    },
    { signal },
  );

  catSelect?.addEventListener(
    "change",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      doc.meta.category = catSelect.value;
      markDirty();
      updateLivePreview(true);
    },
    { signal },
  );

  dateInput?.addEventListener(
    "change",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      if (doc.kind === "pages") doc.meta.updated = dateInput.value;
      else doc.meta.date = dateInput.value;
      markDirty();
      updateLivePreview(true);
    },
    { signal },
  );

  draftCheck?.addEventListener(
    "change",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      doc.meta.draft = draftCheck.checked;
      markDirty();
      updateLivePreview(true);
    },
    { signal },
  );

  tagInput?.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        const val = tagInput.value.replace(/,/g, "").trim();
        const doc = activeDoc();
        if (!val || !doc) return;
        if (!doc.meta.tags.includes(val)) {
          doc.meta.tags.push(val);
          renderTagsChips(doc);
          markDirty();
        }
        tagInput.value = "";
      }
    },
    { signal },
  );

  tagsChips?.addEventListener(
    "click",
    (e) => {
      const rm = e.target.closest("[data-remove-tag]");
      const doc = activeDoc();
      if (!rm || !doc) return;
      const idx = Number(rm.dataset.removeTag);
      doc.meta.tags.splice(idx, 1);
      renderTagsChips(doc);
      markDirty();
    },
    { signal },
  );

  textarea?.addEventListener(
    "input",
    () => {
      const doc = activeDoc();
      if (!doc) return;
      doc.body = textarea.value;
      markDirty();
      updateLivePreview();
    },
    { signal },
  );

  // 编辑器粘贴截图直接上传
  textarea?.addEventListener(
    "paste",
    (e) => {
      const items = [...(e.clipboardData?.items || [])];
      const imgFiles = items
        .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        handleImageFiles(imgFiles, true);
      }
    },
    { signal },
  );

  // 拖拽图片进编辑区上传
  editorCol?.addEventListener(
    "dragover",
    (e) => {
      e.preventDefault();
      editorCol.classList.add("is-dragging");
    },
    { signal },
  );
  editorCol?.addEventListener(
    "dragleave",
    () => editorCol.classList.remove("is-dragging"),
    { signal },
  );
  editorCol?.addEventListener(
    "drop",
    (e) => {
      e.preventDefault();
      editorCol.classList.remove("is-dragging");
      const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith("image/"));
      if (files.length) handleImageFiles(files, true);
    },
    { signal },
  );

  // 快捷格式工具栏
  document.querySelectorAll("[data-md-cmd]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        if (!textarea) return;
        const cmd = btn.dataset.mdCmd;
        const start = textarea.selectionStart ?? 0;
        const end = textarea.selectionEnd ?? 0;
        const selected = textarea.value.slice(start, end);

        const wrap = (prefix, suffix = "", placeholder = "文字") => {
          const inner = selected || placeholder;
          textarea.setRangeText(`${prefix}${inner}${suffix}`, start, end, "select");
          textarea.focus();
          textarea.dispatchEvent(new Event("input"));
        };

        if (cmd === "h2") wrap("\n## ", "\n", "小节标题");
        else if (cmd === "h3") wrap("\n### ", "\n", "三级标题");
        else if (cmd === "bold") wrap("**", "**", "加粗文字");
        else if (cmd === "italic") wrap("*", "*", "斜体文字");
        else if (cmd === "code") wrap("`", "`", "code");
        else if (cmd === "codeblock") wrap("\n```ts\n", "\n```\n", "// 代码片段");
        else if (cmd === "quote") wrap("\n> ", "\n", "引用内容");
        else if (cmd === "link") wrap("[", "](https://)", "链接文字");
        else if (cmd === "card") {
          const url = window.prompt("粘贴要独立展开为预览卡片的链接（支持 X 推文、GitHub 仓库、站内 /posts/... 或任意网页）：", "https://");
          if (url && url !== "https://") {
            insertAtCursor(`\n\n${url.trim()}\n\n`);
          }
        } else if (cmd === "image") {
          filePicker?.click();
        }
      },
      { signal },
    );
  });

  filePicker?.addEventListener(
    "change",
    () => {
      if (filePicker.files?.length) {
        handleImageFiles([...filePicker.files], state.section !== "media");
        filePicker.value = "";
      }
    },
    { signal },
  );

  $("[data-upload-media]")?.addEventListener("click", () => filePicker?.click(), { signal });

  mediaGrid?.addEventListener(
    "click",
    async (e) => {
      const btn = e.target.closest("[data-copy-md]");
      if (!btn) return;
      await navigator.clipboard.writeText(btn.dataset.copyMd || "");
      showToast("已复制 Markdown 图片语法", "ok", 2000);
    },
    { signal },
  );

  // 全局快捷键 Ctrl/Cmd + S 保存，Ctrl/Cmd + B 加粗
  document.addEventListener(
    "keydown",
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveActiveDoc();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b" && document.activeElement === textarea) {
        e.preventDefault();
        $('[data-md-cmd="bold"]')?.click();
      }
    },
    { signal },
  );

  // 离开页面未保存提醒
  window.addEventListener(
    "beforeunload",
    (e) => {
      if (state.docs.some((d) => d.dirty)) {
        e.preventDefault();
      }
    },
    { signal },
  );

  // ──── 连接与初始化加载流程 ────
  async function connectWithStore(store) {
    showToast("正在同步仓库内容…", "busy", 0);
    try {
      const profile = await store.loadProfile();
      const { docs, media } = await store.listAll();
      state.store = store;
      state.docs = docs;
      state.media = media;

      const avatarBox = $("[data-user-avatar]");
      const nameEl = $("[data-user-name]");
      const subEl = $("[data-user-sub]");
      const repoBadge = $("[data-repo-subtitle]");
      if (nameEl) nameEl.textContent = profile.name;
      if (subEl) subEl.textContent = `@${profile.login}`;
      if (repoBadge) repoBadge.textContent = profile.subtitle;
      if (avatarBox) {
        if (profile.avatar) {
          avatarBox.outerHTML = `<img data-user-avatar src="${esc(profile.avatar)}" alt="" width="28" height="28" />`;
        } else {
          avatarBox.textContent = (profile.name || "JY").slice(0, 2);
        }
      }

      authGate.hidden = true;
      renderList();
      const first = filteredDocs()[0];
      if (first) selectDoc(first.id);
      window.setTimeout(() => modeLens?.refresh(), 60);
      showToast(`已连接 ${profile.subtitle}（共 ${docs.length} 篇内容）`, "ok", 2600);
    } catch (err) {
      authGate.hidden = false;
      showToast(`连接失败：${err?.message || err}`, "error", 4500);
    }
  }

  // 1. GitHub OAuth 弹窗一键登录
  $("[data-login-github]")?.addEventListener(
    "click",
    () => {
      const w = 620;
      const h = 700;
      const left = Math.round(window.screenX + (window.outerWidth - w) / 2);
      const top = Math.round(window.screenY + (window.outerHeight - h) / 2);
      const popup = window.open(
        "/api/auth?provider=github&scope=repo",
        "yoonkee_studio_oauth",
        `width=${w},height=${h},left=${left},top=${top}`,
      );
      if (!popup) {
        showToast("浏览器拦截了登录弹窗，请允许弹窗后重试", "warn");
        return;
      }
      const onMsg = (event) => {
        if (event.origin !== window.location.origin || typeof event.data !== "string") return;
        if (event.data === "authorizing:github") {
          popup.postMessage("authorizing:github", event.origin);
          return;
        }
        const match = /^authorization:github:(success|error):(.+)$/.exec(event.data);
        if (!match) return;
        window.removeEventListener("message", onMsg);
        try {
          const payload = JSON.parse(match[2]);
          if (match[1] === "success" && payload.token) {
            localStorage.setItem(TOKEN_KEY, payload.token);
            connectWithStore(new GitHubStore(payload.token));
          } else {
            showToast(`GitHub 授权失败：${payload.error || "未知错误"}`, "error", 5000);
          }
        } catch {
          showToast("解析授权响应失败", "error");
        }
      };
      window.addEventListener("message", onMsg, { signal });
    },
    { signal },
  );

  // 2. 本地仓库目录直连（仅本地环境显示）
  const isLocalHost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const localBtn = $("[data-login-local]");
  if (localBtn) {
    localBtn.hidden = !("showDirectoryPicker" in window) || !isLocalHost;
    localBtn.addEventListener(
      "click",
      async () => {
        try {
          const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
          await connectWithStore(new LocalFolderStore(dirHandle));
        } catch (err) {
          if (err?.name !== "AbortError") {
            showToast(`打开本地目录失败：${err?.message || err}`, "error");
          }
        }
      },
      { signal },
    );
  }

  // 本地演示预览模式（仅 127.0.0.1 / localhost 显示，线上隐藏）
  const demoBtn = $("[data-login-demo]");
  if (demoBtn) {
    demoBtn.hidden = !isLocalHost;
    demoBtn.addEventListener(
      "click",
      () => {
        const rawSeed = document.getElementById("studio-local-seed")?.textContent || "[]";
        const seedItems = JSON.parse(rawSeed);
        const demoStore = {
          mode: "local",
          async loadProfile() {
            return { name: "Jason Yan", login: "tjnujackyan", avatar: "", subtitle: "本地界面演示模式" };
          },
          async listAll() {
            const docs = seedItems.map((item) => {
              const kind = item.path.includes("/notes/") ? "notes" : "posts";
              const raw = serializeMarkdownDoc(kind, item, item.body);
              return buildEntryFromRaw(item.path, raw, "demo");
            });
            return { docs, media: [] };
          },
          async saveFile() {
            return { sha: "demo" };
          },
          async deleteFile() {},
          async uploadImage(file, safeName) {
            return {
              name: safeName,
              path: `public/images/${safeName}`,
              sha: "demo",
              publicUrl: `/images/${safeName}`,
              previewUrl: URL.createObjectURL(file),
            };
          },
        };
        connectWithStore(demoStore);
      },
      { signal },
    );
  }

  // 3. 访问令牌（PAT）手动连接
  $("[data-token-connect]")?.addEventListener(
    "click",
    () => {
      const input = $("[data-token-input]");
      const token = input?.value?.trim();
      if (!token) return;
      localStorage.setItem(TOKEN_KEY, token);
      connectWithStore(new GitHubStore(token));
    },
    { signal },
  );

  // 退出连接
  $("[data-logout]")?.addEventListener(
    "click",
    () => {
      localStorage.removeItem(TOKEN_KEY);
      state.store = null;
      authGate.hidden = false;
      showToast("已断开连接", "ok");
    },
    { signal },
  );

  // 启动时自动恢复已登录会话
  recoverExistingToken().then((savedToken) => {
    if (savedToken) {
      connectWithStore(new GitHubStore(savedToken));
    } else {
      authGate.hidden = false;
    }
  });
}

bootStudio();
