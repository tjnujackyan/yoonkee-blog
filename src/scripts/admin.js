import { mountGlass } from "./glass.js";
import { mountCelestial } from "./celestial.js";
import { bindPress, mountLensBar } from "./controls.js";
import { renderCardHtml, setupUnfurl } from "./unfurl.js";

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

const PROJ_CATEGORY_MAP = {
  video: "视频演示",
  agent: "AI-Agent",
  web: "Web",
  tool: "工具",
};

const POSTER_PALETTES = [
  ["#f3b7c8", "#8a4d88", "#2a1848"],
  ["#a8edea", "#5b86e5", "#1e2a5e"],
  ["#fbd786", "#f7797d", "#4a1c40"],
  ["#c2e59c", "#64b3f4", "#1b3b5f"],
  ["#e0c3fc", "#8ec5fc", "#2b3a67"],
  ["#ffecd2", "#fcb69f", "#5e3023"],
];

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
  const clean = (b64 || "").replace(/\s+/g, "");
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

function formatSeconds(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return "";
  const total = Math.round(sec);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

function measureVideoDuration(blobUrl) {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    const done = (val) => {
      v.removeAttribute("src");
      resolve(val);
    };
    v.onloadedmetadata = () => done(formatSeconds(v.duration));
    v.onerror = () => done("");
    setTimeout(() => done(""), 4000);
    v.src = blobUrl;
  });
}

function slugifyInput(raw, fallbackPrefix = "item") {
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

function getByPath(obj, dotPath) {
  return dotPath.split(".").reduce((acc, k) => (acc == null ? "" : acc[k]), obj) ?? "";
}

function setByPath(obj, dotPath, value) {
  const parts = dotPath.split(".");
  const last = parts.pop();
  let cur = obj;
  for (const p of parts) {
    if (typeof cur[p] !== "object" || cur[p] === null) cur[p] = {};
    cur = cur[p];
  }
  cur[last] = value;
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
    lines.push(`title: ${yamlStr(meta.title || "页面")}`);
    lines.push(`description: ${yamlStr(meta.description || "")}`);
    lines.push(`updated: ${meta.updated || todayIso()}`);
  }
  lines.push("---", "");
  const cleanBody = String(body || "").replace(/^\r?\n+/, "");
  return `${lines.join("\n")}${cleanBody.endsWith("\n") ? cleanBody : `${cleanBody}\n`}`;
}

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

// ──── GitHub REST + Git Data API 存储适配器 ────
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

  async readJsonWithSha(repoPath, fallbackValue) {
    try {
      const data = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${repoPath}?ref=${REPO_BRANCH}&_=${Date.now()}`);
      return {
        value: JSON.parse(base64ToUtf8(data.content || "")),
        sha: data.sha,
      };
    } catch {
      return { value: fallbackValue, sha: null };
    }
  }

  async listAll(seedFallback) {
    const treeData = await this.api(
      `/repos/${REPO_OWNER}/${REPO_NAME}/git/trees/${REPO_BRANCH}?recursive=1&_=${Date.now()}`,
    );
    const tree = treeData.tree || [];

    const mdEntries = tree.filter(
      (item) =>
        item.type === "blob" &&
        (/^src\/content\/posts\/[^/]+\.mdx?$/.test(item.path) ||
          /^src\/content\/notes\/[^/]+\.md$/.test(item.path) ||
          /^src\/content\/pages\/[^/]+\.md$/.test(item.path)),
    );

    const mediaRegex = /^public\/(images|posters|media|avatars)\/([^/]+\.(png|jpe?g|webp|gif|svg|avif|mp4|webm|mov))$/i;
    const mediaEntries = tree
      .filter((item) => item.type === "blob" && mediaRegex.test(item.path))
      .map((item) => {
        const m = mediaRegex.exec(item.path);
        const bucket = m[1];
        const name = m[2];
        const isVideo = /\.(mp4|webm|mov)$/i.test(name);
        return {
          name,
          bucket,
          isVideo,
          path: item.path,
          sha: item.sha,
          publicUrl: `/${bucket}/${name}`,
          previewUrl: `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${REPO_BRANCH}/${item.path}`,
        };
      });

    const [docs, projRes, linksRes, siteRes] = await Promise.all([
      Promise.all(
        mdEntries.map(async (item) => {
          const fileData = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${item.path}?ref=${REPO_BRANCH}`);
          const raw = base64ToUtf8(fileData.content || "");
          return buildEntryFromRaw(item.path, raw, fileData.sha);
        }),
      ),
      this.readJsonWithSha("src/data/projects.json", seedFallback.projects || []),
      this.readJsonWithSha("src/data/links.json", seedFallback.links || []),
      this.readJsonWithSha("src/data/site.json", seedFallback.site || {}),
    ]);

    // 若远端尚未提交 about.md，用本地种子预填以便用户可直接编辑保存创建
    if (!docs.some((d) => d.path === "src/content/pages/about.md")) {
      const aboutSeed = (seedFallback.docs || []).find((d) => d.path === "src/content/pages/about.md");
      if (aboutSeed) {
        const raw = serializeMarkdownDoc("pages", aboutSeed, aboutSeed.body);
        docs.push(buildEntryFromRaw("src/content/pages/about.md", raw, null));
      }
    }

    return {
      docs,
      media: mediaEntries,
      projects: projRes.value,
      projectsSha: projRes.sha,
      links: linksRes.value,
      linksSha: linksRes.sha,
      siteConfig: siteRes.value,
      siteSha: siteRes.sha,
    };
  }

  async saveFile(path, rawContent, sha, commitMessage) {
    let targetSha = sha;
    if (!targetSha) {
      try {
        const hit = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}?ref=${REPO_BRANCH}`);
        targetSha = hit?.sha;
      } catch {
        /* 新文件无需 sha */
      }
    }
    const body = {
      message: commitMessage,
      content: utf8ToBase64(rawContent),
      branch: REPO_BRANCH,
      ...(targetSha ? { sha: targetSha } : {}),
    };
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

  // 支持图片及最高 100MB 演示视频上传（超过 15MB 自动走 Git Blobs API）
  async uploadAsset(file, bucket, safeName) {
    const path = `public/${bucket}/${safeName}`;
    const b64 = await fileToBase64(file);
    let newSha = null;

    if (file.size > 15 * 1024 * 1024) {
      const blobRes = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/blobs`, {
        method: "POST",
        body: JSON.stringify({ content: b64, encoding: "base64" }),
      });
      const refRes = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/ref/heads/${REPO_BRANCH}`);
      const latestCommitSha = refRes.object.sha;
      const commitData = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/commits/${latestCommitSha}`);
      const treeRes = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/trees`, {
        method: "POST",
        body: JSON.stringify({
          base_tree: commitData.tree.sha,
          tree: [{ path, mode: "100644", type: "blob", sha: blobRes.sha }],
        }),
      });
      const newCommit = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/commits`, {
        method: "POST",
        body: JSON.stringify({
          message: `media(${bucket}): 上传 ${safeName}`,
          tree: treeRes.sha,
          parents: [latestCommitSha],
        }),
      });
      await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/git/refs/heads/${REPO_BRANCH}`, {
        method: "PATCH",
        body: JSON.stringify({ sha: newCommit.sha }),
      });
      newSha = blobRes.sha;
    } else {
      let existingSha;
      try {
        const hit = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}?ref=${REPO_BRANCH}`);
        existingSha = hit?.sha;
      } catch {
        /* ignore */
      }
      const res = await this.api(`/repos/${REPO_OWNER}/${REPO_NAME}/contents/${path}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `media(${bucket}): 上传 ${safeName}`,
          content: b64,
          branch: REPO_BRANCH,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      });
      newSha = res.content?.sha;
    }

    const blobUrl = URL.createObjectURL(file);
    return {
      name: safeName,
      bucket,
      isVideo: /\.(mp4|webm|mov)$/i.test(safeName),
      path,
      sha: newSha,
      publicUrl: `/${bucket}/${safeName}`,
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

  async readJsonLocal(parts, fileName, fallback) {
    try {
      const dir = await this.getDir(parts, false);
      const fh = await dir.getFileHandle(fileName);
      const f = await fh.getFile();
      return JSON.parse(await f.text());
    } catch {
      return fallback;
    }
  }

  async listAll(seedFallback) {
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
        /* ignore */
      }
    };

    await readFolder(["src", "content", "posts"], /\.mdx?$/i);
    await readFolder(["src", "content", "notes"], /\.md$/i);
    await readFolder(["src", "content", "pages"], /\.md$/i);

    const media = [];
    for (const bucket of ["images", "posters", "media", "avatars"]) {
      try {
        const dir = await this.getDir(["public", bucket], false);
        for await (const [name, handle] of dir.entries()) {
          if (handle.kind === "file" && /\.(png|jpe?g|webp|gif|svg|avif|mp4|webm|mov)$/i.test(name)) {
            const file = await handle.getFile();
            media.push({
              name,
              bucket,
              isVideo: /\.(mp4|webm|mov)$/i.test(name),
              path: `public/${bucket}/${name}`,
              sha: "local",
              publicUrl: `/${bucket}/${name}`,
              previewUrl: URL.createObjectURL(file),
            });
          }
        }
      } catch {
        /* ignore */
      }
    }

    const projects = await this.readJsonLocal(["src", "data"], "projects.json", seedFallback.projects || []);
    const links = await this.readJsonLocal(["src", "data"], "links.json", seedFallback.links || []);
    const siteConfig = await this.readJsonLocal(["src", "data"], "site.json", seedFallback.site || {});

    return {
      docs,
      media,
      projects,
      projectsSha: "local",
      links,
      linksSha: "local",
      siteConfig,
      siteSha: "local",
    };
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

  async uploadAsset(file, bucket, safeName) {
    const dir = await this.getDir(["public", bucket], true);
    const fileHandle = await dir.getFileHandle(safeName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(await file.arrayBuffer());
    await writable.close();
    const blobUrl = URL.createObjectURL(file);
    return {
      name: safeName,
      bucket,
      isVideo: /\.(mp4|webm|mov)$/i.test(safeName),
      path: `public/${bucket}/${safeName}`,
      sha: "local",
      publicUrl: `/${bucket}/${safeName}`,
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
    isNew: !sha,
    dirty: false,
    meta: {
      title: meta.title || "",
      description: meta.description || "",
      date: meta.date || meta.updated || todayIso(),
      updated: meta.updated || todayIso(),
      category: meta.category || "notes",
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      draft: Boolean(meta.draft),
    },
    body,
    savedRaw: raw,
  };
}

// ──── Markdown + 单行链接卡片实时渲染器 ────
function renderInline(text, resolveAssetUrl) {
  let s = esc(text);
  const codeSlots = [];
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSlots.push(`<code>${code}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;([^&]*)&quot;)?\)/g, (_, alt, src, title) => {
    const realSrc = resolveAssetUrl(src);
    if (title) {
      return `<figure><img src="${realSrc}" alt="${alt}" loading="lazy" /><figcaption>${title}</figcaption></figure>`;
    }
    return `<img src="${realSrc}" alt="${alt}" loading="lazy" />`;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    const external = /^https?:\/\//i.test(href);
    return `<a href="${href}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSlots[Number(idx)] || "");
  return s;
}

function detectStandaloneUrl(trimmedLine) {
  if (/^(https?:\/\/\S+|\/(?:posts|notes)\/[a-z0-9-]+)\/?$/i.test(trimmedLine)) {
    return trimmedLine;
  }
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
  if (cached) return renderCardHtml(cached);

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

function renderMarkdownToHtml(markdown, { resolveAssetUrl, resolveInternal, unfurlCache }) {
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

    const heading = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2], resolveAssetUrl)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push("<hr />");
      i += 1;
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      out.push(`<blockquote><p>${quoteLines.map((l) => renderInline(l, resolveAssetUrl)).join("<br />")}</p></blockquote>`);
      continue;
    }

    if (trimmed.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|")
          .map((c) => renderInline(c.trim(), resolveAssetUrl));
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

    if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const tag = ordered ? "ol" : "ul";
      const items = [];
      while (i < lines.length && /^([-*+]|\d+\.)\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^([-*+]|\d+\.)\s+/, ""), resolveAssetUrl)}</li>`);
        i += 1;
      }
      out.push(`<${tag}>${items.join("")}</${tag}>`);
      continue;
    }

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

    out.push(`<p>${paraLines.map((l) => renderInline(l, resolveAssetUrl)).join("<br />")}</p>`);
  }

  return out.join("\n");
}

// ──── 全站管理台主控制器 ────
function bootStudio() {
  const controller = new AbortController();
  const { signal } = controller;

  mountCelestial(signal);
  mountGlass(document);

  const unfurlCache = new Map();
  try {
    const seed = JSON.parse(document.getElementById("studio-unfurl-seed")?.textContent || "{}");
    Object.entries(seed).forEach(([k, v]) => unfurlCache.set(k, v));
  } catch {
    /* ignore */
  }

  let seedBundle = { docs: [], projects: [], links: [], site: {} };
  try {
    seedBundle = JSON.parse(document.getElementById("studio-local-seed")?.textContent || "{}");
  } catch {
    /* ignore */
  }

  const localBlobMap = new Map();

  const state = {
    store: null,
    section: "posts", // "posts" | "notes" | "projects" | "pages" | "links" | "media" | "settings"
    catFilter: "all",
    mediaFilter: "all",
    search: "",
    docs: [],
    media: [],
    projects: [],
    projectsSha: null,
    projectsDirty: false,
    activeProjIdx: 0,
    links: [],
    linksSha: null,
    linksDirty: false,
    activeLinkIdx: 0,
    siteConfig: {},
    siteSha: null,
    siteDirty: false,
    activeId: null,
    viewMode: "split",
    saving: false,
  };

  const $ = (sel) => document.querySelector(sel);
  const shell = $("[data-studio-shell]");
  const authGate = $("[data-auth-gate]");
  const toastEl = $("[data-studio-toast]");
  const toastText = $("[data-toast-text]");
  const listTitle = $("[data-list-title]");
  const listSearch = $("[data-list-search]");
  const itemsBox = $("[data-studio-items]");
  const newBtn = $("[data-new-item]");

  // 右侧五大面板容器
  const editorWrap = $("[data-editor-wrap]");
  const projectsView = $("[data-projects-view]");
  const linksView = $("[data-links-view]");
  const mediaView = $("[data-media-view]");
  const settingsView = $("[data-settings-view]");

  // Markdown 编辑器控件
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
  const imagePicker = $("[data-image-picker]");

  // 项目面板控件
  const projAnchor = $("[data-proj-anchor]");
  const projSync = $("[data-proj-sync]");
  const saveProjectsBtn = $("[data-save-projects]");
  const deleteProjBtn = $("[data-delete-proj]");
  const projPreviewBox = $("[data-proj-preview-box]");
  const posterPicker = $("[data-poster-picker]");
  const videoPicker = $("[data-video-picker]");

  // 友链面板控件
  const linksSync = $("[data-links-sync]");
  const saveLinksBtn = $("[data-save-links]");
  const deleteLinkBtn = $("[data-delete-link]");
  const linkPreviewBox = $("[data-link-preview-box]");
  const avatarPicker = $("[data-avatar-picker]");

  // 媒体与设置控件
  const mediaGrid = $("[data-media-grid]");
  const siteSync = $("[data-site-sync]");
  const saveSiteBtn = $("[data-save-site]");
  const videoDialog = document.getElementById("studio-video-dialog");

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

  // 分段透镜控件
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

  document
    .querySelectorAll(".studio-new-btn, .studio-save-btn, .studio-icon-btn, .studio-mini-btn, .studio-action-chip, .studio-auth-primary, .studio-auth-secondary")
    .forEach((el) => bindPress(el, signal));

  $("[data-toggle-theme]")?.addEventListener(
    "click",
    () => {
      const isDarkSky = document.documentElement.dataset.ink === "light";
      window.__sky?.setTime(isDarkSky ? 720 : 1350, true);
    },
    { signal },
  );

  document.querySelectorAll("[data-toggle-focus]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        shell?.classList.toggle("is-focus");
        window.setTimeout(() => modeLens?.refresh(), 360);
      },
      { signal },
    );
  });

  function resolveAssetUrl(src) {
    if (!src) return "";
    if (localBlobMap.has(src)) return localBlobMap.get(src);
    const hit = state.media.find((m) => m.publicUrl === src);
    if (hit?.previewUrl) return hit.previewUrl;
    return src;
  }

  function activeDoc() {
    return state.docs.find((d) => d.id === state.activeId) || null;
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

  function showActiveRightPane() {
    const sec = state.section;
    editorWrap.hidden = !["posts", "notes", "pages"].includes(sec);
    projectsView.hidden = sec !== "projects";
    linksView.hidden = sec !== "links";
    mediaView.hidden = sec !== "media";
    settingsView.hidden = sec !== "settings";
  }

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
    setCount("projects", state.projects.length);
    setCount("pages", pages.length);
    setCount("links", state.links.length);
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
      if (state.catFilter === "draft") list = state.docs.filter((d) => d.meta.draft);
      else list = state.docs.filter((d) => d.kind === "posts" && (state.catFilter === "all" || d.meta.category === state.catFilter));
    } else if (state.section === "notes") {
      list = state.docs.filter((d) => d.kind === "notes");
    } else if (state.section === "pages") {
      list = state.docs.filter((d) => d.kind === "pages");
    }
    if (q) {
      list = list.filter((d) =>
        `${d.slug} ${d.meta.title} ${d.meta.description} ${(d.meta.tags || []).join(" ")} ${d.body}`.toLowerCase().includes(q),
      );
    }
    return list.sort((a, b) => String(b.meta.date || "").localeCompare(String(a.meta.date || "")));
  }

  // ──── 渲染中间列表栏（随当前模块自适应） ────
  function renderList() {
    renderRailCounts();
    showActiveRightPane();

    const titles = {
      posts: state.catFilter === "all" ? "全部文章" : state.catFilter === "draft" ? "草稿箱" : CATEGORY_MAP[state.catFilter] || "文章",
      notes: "短想法",
      projects: "项目展示",
      pages: "关于与近况页",
      links: "友情链接",
      media: "媒体与视频库",
      settings: "站点全局设置",
    };
    if (listTitle) listTitle.textContent = titles[state.section] || "列表";

    if (newBtn) {
      const canCreate = ["posts", "notes", "projects", "links"].includes(state.section);
      newBtn.hidden = !canCreate;
      const btnTextMap = {
        posts: "+ 写文章",
        notes: "+ 写想法",
        projects: "+ 新项目",
        links: "+ 加友链",
      };
      newBtn.textContent = btnTextMap[state.section] || "+ 新建";
    }

    if (state.section === "media") {
      itemsBox.innerHTML = `<div class="studio-empty-list">在右侧按分类查看、上传文章配图、项目海报与 MP4 演示视频。</div>`;
      renderMediaGrid();
      return;
    }

    if (state.section === "settings") {
      itemsBox.innerHTML = `
        <div class="studio-item is-active">
          <div class="studio-item-top"><span>src/data/site.json</span>${state.siteDirty ? '<i class="studio-dirty-dot"></i>' : ""}</div>
          <strong>站点品牌与作者资料</strong>
          <p>修改博客标题、首页大标语、邮箱、GitHub 及评论统计参数。</p>
        </div>`;
      renderSiteSettingsForm();
      return;
    }

    if (state.section === "projects") {
      const q = state.search.trim().toLowerCase();
      const rows = state.projects
        .map((p, idx) => ({ p, idx }))
        .filter(({ p }) => !q || `${p.name} ${p.title} ${p.summary} ${p.description} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q));

      if (!rows.length) {
        itemsBox.innerHTML = `<div class="studio-empty-list">暂无项目，点击右上角「+ 新项目」添加</div>`;
        return;
      }
      itemsBox.innerHTML = rows
        .map(
          ({ p, idx }) => `<div class="studio-item${idx === state.activeProjIdx ? " is-active" : ""}" data-proj-idx="${idx}" style="cursor:pointer">
            <div class="studio-item-top">
              <span>${esc(PROJ_CATEGORY_MAP[p.category] || p.category)}</span>
              <span class="studio-item-badges">
                ${p.featured ? '<span class="studio-chip is-draft">★ 精选</span>' : ""}
                ${p.video ? '<span class="studio-chip">▶ 视频</span>' : ""}
                <span class="studio-order-btns">
                  <button type="button" class="studio-order-btn" data-move-proj="${idx}:-1" title="上移">↑</button>
                  <button type="button" class="studio-order-btn" data-move-proj="${idx}:1" title="下移">↓</button>
                </span>
              </span>
            </div>
            <strong>${esc(p.name || "未命名项目")}：${esc(p.summary || "")}</strong>
            <p>${esc(p.description || "")}</p>
          </div>`,
        )
        .join("");
      return;
    }

    if (state.section === "links") {
      const q = state.search.trim().toLowerCase();
      const rows = state.links
        .map((l, idx) => ({ l, idx }))
        .filter(({ l }) => !q || `${l.name} ${l.url} ${l.description}`.toLowerCase().includes(q));

      if (!rows.length) {
        itemsBox.innerHTML = `<div class="studio-empty-list">暂无友链，点击右上角「+ 加友链」添加</div>`;
        return;
      }
      itemsBox.innerHTML = rows
        .map(
          ({ l, idx }) => `<div class="studio-item${idx === state.activeLinkIdx ? " is-active" : ""}" data-link-idx="${idx}" style="cursor:pointer">
            <div class="studio-item-top">
              <span>${esc(l.url.replace(/^https?:\/\//, ""))}</span>
              <span class="studio-order-btns">
                <button type="button" class="studio-order-btn" data-move-link="${idx}:-1" title="上移">↑</button>
                <button type="button" class="studio-order-btn" data-move-link="${idx}:1" title="下移">↓</button>
              </span>
            </div>
            <strong>${esc(l.name || "未命名站点")}</strong>
            <p>${esc(l.description || "")}</p>
          </div>`,
        )
        .join("");
      return;
    }

    // Markdown 文档列表（文章 / 短想法 / 关于与现在页）
    const rows = filteredDocs();
    if (!rows.length) {
      itemsBox.innerHTML = `<div class="studio-empty-list">当前筛选下还没有内容</div>`;
      return;
    }

    itemsBox.innerHTML = rows
      .map((doc) => {
        const active = doc.id === state.activeId;
        const pageTag = doc.kind === "pages" ? (doc.slug === "about" ? "关于页 (/about)" : "现在页 (/now)") : "";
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
            <span>${esc(pageTag || doc.meta.date || "")}</span>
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

  // ──── 项目工作台渲染与保存逻辑 ────
  function activeProject() {
    return state.projects[state.activeProjIdx] || null;
  }

  function renderProjectPreview() {
    const p = activeProject();
    if (!projPreviewBox) return;
    if (!p) {
      projPreviewBox.innerHTML = `<p style="color:var(--ink-faint)">请选择或新建一个项目</p>`;
      return;
    }
    if (projAnchor) projAnchor.textContent = `/projects#${p.slug || "slug"}`;
    if (projSync) projSync.textContent = state.projectsDirty ? "有未保存修改" : "已同步";
    if (saveProjectsBtn) saveProjectsBtn.disabled = state.saving;

    const posterSrc = resolveAssetUrl(p.poster || "/posters/local-rag.svg");
    const videoSrc = p.video ? resolveAssetUrl(p.video) : "";
    const catLabel = PROJ_CATEGORY_MAP[p.category] || p.category;
    const tagsHtml = (p.tags || []).map((t) => `<li><span class="pill quiet">${esc(t)}</span></li>`).join("");

    projPreviewBox.innerHTML = `
      <article class="project-card" style="max-width:440px">
        <div class="media">
          <img src="${esc(posterSrc)}" alt="" width="1200" height="750" />
          <span class="badge on-media">${esc(catLabel)}</span>
          ${
            videoSrc
              ? `<button class="play" type="button" data-preview-video="${esc(videoSrc)}" aria-label="预览演示视频">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 7.5v9l8-4.5-8-4.5z"></path></svg>
                </button>`
              : ""
          }
          ${p.duration ? `<span class="duration">${esc(p.duration)}</span>` : ""}
        </div>
        <h3><span>${esc(p.name || "repo")}：${esc(p.summary || "短标题")}</span></h3>
        <p>${esc(p.description || "项目描述")}</p>
        <ul class="tag-row">${tagsHtml}</ul>
      </article>
    `;
  }

  function selectProject(idx) {
    state.activeProjIdx = Math.max(0, Math.min(idx, state.projects.length - 1));
    renderList();
    const p = activeProject();
    if (!p) {
      renderProjectPreview();
      return;
    }
    document.querySelectorAll("[data-proj-field]").forEach((el) => {
      const key = el.dataset.projField;
      el.value = p[key] ?? "";
    });
    const tagsEl = $("[data-proj-tags]");
    if (tagsEl) tagsEl.value = (p.tags || []).join(", ");
    const featEl = $("[data-proj-featured]");
    if (featEl) featEl.checked = Boolean(p.featured);
    renderProjectPreview();
  }

  document.querySelectorAll("[data-proj-field]").forEach((el) => {
    el.addEventListener(
      "input",
      () => {
        const p = activeProject();
        if (!p) return;
        const key = el.dataset.projField;
        p[key] = key === "stars" ? Number(el.value) || 0 : el.value;
        state.projectsDirty = true;
        renderList();
        renderProjectPreview();
      },
      { signal },
    );
  });

  $("[data-proj-tags]")?.addEventListener(
    "input",
    (e) => {
      const p = activeProject();
      if (!p) return;
      p.tags = e.target.value
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
      state.projectsDirty = true;
      renderProjectPreview();
    },
    { signal },
  );

  $("[data-proj-featured]")?.addEventListener(
    "change",
    (e) => {
      const p = activeProject();
      if (!p) return;
      p.featured = e.target.checked;
      state.projectsDirty = true;
      renderList();
      renderProjectPreview();
    },
    { signal },
  );

  // 从 GitHub 自动拉取仓库信息
  $("[data-gh-import-btn]")?.addEventListener(
    "click",
    async () => {
      const p = activeProject();
      const input = $("[data-gh-import-input]");
      if (!p || !input?.value.trim()) {
        showToast("请先粘贴 GitHub 仓库链接或名称", "warn");
        return;
      }
      let raw = input.value.trim();
      const m = /github\.com\/([^/]+\/[^/?#]+?)(?:\.git|\/)?$/i.exec(raw);
      const ownerDefault = state.siteConfig?.author?.github || REPO_OWNER;
      const fullSlug = m ? m[1] : raw.includes("/") ? raw : `${ownerDefault}/${raw}`;

      showToast(`正在从 GitHub 获取 ${fullSlug}…`, "busy", 0);
      try {
        const headers = { Accept: "application/vnd.github+json" };
        if (state.store?.token) headers.Authorization = `Bearer ${state.store.token}`;
        const res = await fetch(`https://api.github.com/repos/${fullSlug}`, { headers });
        if (!res.ok) throw new Error(`未找到仓库 ${fullSlug}`);
        const d = await res.json();
        p.name = d.name;
        p.slug = slugifyInput(d.name, "project");
        p.repo = d.owner?.login === ownerDefault ? d.name : d.full_name;
        p.description = d.description || p.description || "";
        p.summary = p.summary || (d.description ? d.description.slice(0, 14) : d.name);
        p.title = p.title || p.summary || d.name;
        p.language = d.language || p.language || "TypeScript";
        p.stars = d.stargazers_count ?? 0;
        if (Array.isArray(d.topics) && d.topics.length) {
          p.tags = d.topics.slice(0, 4);
        } else if (d.language && (!p.tags || !p.tags.length)) {
          p.tags = [d.language];
        }
        state.projectsDirty = true;
        selectProject(state.activeProjIdx);
        showToast(`已填入 ${d.full_name}（★ ${d.stargazers_count}）`, "ok");
      } catch (err) {
        showToast(`拉取失败：${err?.message || err}`, "error");
      }
    },
    { signal },
  );

  // 随机生成 1200×750 艺术渐变海报 SVG 并上传
  $("[data-gen-poster]")?.addEventListener(
    "click",
    async () => {
      const p = activeProject();
      if (!p || !state.store) return;
      const colors = POSTER_PALETTES[Math.floor(Math.random() * POSTER_PALETTES.length)];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 750" width="1200" height="750">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${colors[0]}"/>
      <stop offset="0.5" stop-color="${colors[1]}"/>
      <stop offset="1" stop-color="${colors[2]}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="750" fill="url(#g)"/>
</svg>`;
      const fileName = `${slugifyInput(p.slug || p.name, "poster")}-${String(Date.now()).slice(-4)}.svg`;
      const file = new File([svg], fileName, { type: "image/svg+xml" });
      showToast("正在生成并上传渐变封面…", "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(file, "posters", fileName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        p.poster = uploaded.publicUrl;
        state.projectsDirty = true;
        selectProject(state.activeProjIdx);
        showToast(`已生成封面：${uploaded.publicUrl}`, "ok");
      } catch (err) {
        showToast(`生成封面失败：${err?.message || err}`, "error");
      }
    },
    { signal },
  );

  // 上传自定义封面图
  $("[data-upload-poster]")?.addEventListener("click", () => posterPicker?.click(), { signal });
  posterPicker?.addEventListener(
    "change",
    async () => {
      const file = posterPicker.files?.[0];
      const p = activeProject();
      if (!file || !p || !state.store) return;
      posterPicker.value = "";
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const safeName = `${slugifyInput(p.slug || p.name, "poster")}-${String(Date.now()).slice(-4)}.${ext}`;
      showToast(`正在上传封面 ${safeName}…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(file, "posters", safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        p.poster = uploaded.publicUrl;
        state.projectsDirty = true;
        selectProject(state.activeProjIdx);
        showToast(`封面已上传：${uploaded.publicUrl}`, "ok");
      } catch (err) {
        showToast(`上传失败：${err?.message || err}`, "error");
      }
    },
    { signal },
  );

  // 上传项目演示视频并自动测算时长
  $("[data-upload-video]")?.addEventListener("click", () => videoPicker?.click(), { signal });
  videoPicker?.addEventListener(
    "change",
    async () => {
      const file = videoPicker.files?.[0];
      const p = activeProject();
      if (!file || !p || !state.store) return;
      videoPicker.value = "";
      const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
      const safeName = `${slugifyInput(p.slug || p.name, "demo")}-${String(Date.now()).slice(-4)}.${ext}`;
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      showToast(`正在上传视频 ${safeName}（${sizeMb} MB）…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(file, "media", safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        const dur = await measureVideoDuration(uploaded.previewUrl);
        p.video = uploaded.publicUrl;
        if (dur) p.duration = dur;
        p.category = "video";
        state.projectsDirty = true;
        selectProject(state.activeProjIdx);
        showToast(`演示视频已上传：${uploaded.publicUrl}${dur ? `（时长 ${dur}）` : ""}`, "ok", 4000);
      } catch (err) {
        showToast(`视频上传失败：${err?.message || err}`, "error", 5000);
      }
    },
    { signal },
  );

  // 预览项目视频弹窗
  projPreviewBox?.addEventListener(
    "click",
    (e) => {
      const btn = e.target.closest("[data-preview-video]");
      if (!btn || !videoDialog) return;
      const v = videoDialog.querySelector("video");
      if (!v) return;
      v.src = btn.dataset.previewVideo;
      videoDialog.showModal();
      v.play().catch(() => {});
    },
    { signal },
  );
  $("[data-close-studio-video]")?.addEventListener(
    "click",
    () => {
      const v = videoDialog?.querySelector("video");
      v?.pause();
      videoDialog?.close();
    },
    { signal },
  );

  // 保存全部项目到 src/data/projects.json
  async function saveProjectsData() {
    if (!state.store || state.saving) return;
    const cleanList = state.projects.map((p) => {
      const item = {
        slug: slugifyInput(p.slug || p.name, "project"),
        name: p.name || "unnamed",
        summary: p.summary || p.title || p.name || "",
        title: p.title || p.summary || p.name || "",
        description: p.description || "",
        category: p.category || "web",
        tags: Array.isArray(p.tags) ? p.tags : [],
        repo: p.repo || p.name || "",
        stars: Number(p.stars) || 0,
        language: p.language || "TypeScript",
        featured: Boolean(p.featured),
        poster: p.poster || "/posters/local-rag.svg",
      };
      if (p.video && p.video.trim()) item.video = p.video.trim();
      if (p.duration && p.duration.trim()) item.duration = p.duration.trim();
      return item;
    });

    state.saving = true;
    renderProjectPreview();
    showToast("正在保存项目列表至仓库…", "busy", 0);
    try {
      const jsonText = `${JSON.stringify(cleanList, null, 2)}\n`;
      const res = await state.store.saveFile("src/data/projects.json", jsonText, state.projectsSha, "content(projects): 更新项目展示列表");
      state.projectsSha = res.sha || state.projectsSha;
      state.projectsDirty = false;
      state.saving = false;
      renderProjectPreview();
      showToast("项目列表已保存并触发线上构建", "ok", 3600);
    } catch (err) {
      state.saving = false;
      renderProjectPreview();
      showToast(`保存项目失败：${err?.message || err}`, "error", 5000);
    }
  }
  saveProjectsBtn?.addEventListener("click", saveProjectsData, { signal });

  deleteProjBtn?.addEventListener(
    "click",
    () => {
      const p = activeProject();
      if (!p) return;
      if (!window.confirm(`确定从项目列表中移除「${p.name}」吗？（移除后点击右上角「保存项目列表」生效）`)) return;
      state.projects.splice(state.activeProjIdx, 1);
      state.projectsDirty = true;
      selectProject(Math.max(0, state.activeProjIdx - 1));
    },
    { signal },
  );

  // ──── 友链管理工作台逻辑 ────
  function activeLink() {
    return state.links[state.activeLinkIdx] || null;
  }

  function renderLinkPreview() {
    if (!linkPreviewBox) return;
    if (linksSync) linksSync.textContent = state.linksDirty ? "有未保存修改" : "已同步";
    if (saveLinksBtn) saveLinksBtn.disabled = state.saving;
    linkPreviewBox.innerHTML = state.links
      .map(
        (l) => `<li>
          <a href="${esc(l.url || "#")}" target="_blank" rel="noopener noreferrer">
            <img src="${esc(resolveAssetUrl(l.avatar || "/avatars/bei.svg"))}" alt="" width="48" height="48" />
            <span>
              <strong>${esc(l.name || "未命名站点")}</strong>
              <p>${esc(l.description || "")}</p>
            </span>
          </a>
        </li>`,
      )
      .join("");
  }

  function selectLink(idx) {
    state.activeLinkIdx = Math.max(0, Math.min(idx, state.links.length - 1));
    renderList();
    const l = activeLink();
    if (!l) {
      renderLinkPreview();
      return;
    }
    document.querySelectorAll("[data-link-field]").forEach((el) => {
      el.value = l[el.dataset.linkField] ?? "";
    });
    renderLinkPreview();
  }

  document.querySelectorAll("[data-link-field]").forEach((el) => {
    el.addEventListener(
      "input",
      () => {
        const l = activeLink();
        if (!l) return;
        l[el.dataset.linkField] = el.value;
        state.linksDirty = true;
        renderList();
        renderLinkPreview();
      },
      { signal },
    );
  });

  $("[data-fetch-favicon]")?.addEventListener(
    "click",
    () => {
      const l = activeLink();
      if (!l || !l.url) {
        showToast("请先填写对方站点网址", "warn");
        return;
      }
      try {
        const host = new URL(l.url).hostname;
        l.avatar = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
        state.linksDirty = true;
        selectLink(state.activeLinkIdx);
        showToast("已自动填入站点高清图标", "ok");
      } catch {
        showToast("站点网址格式不正确", "error");
      }
    },
    { signal },
  );

  $("[data-upload-avatar]")?.addEventListener("click", () => avatarPicker?.click(), { signal });
  avatarPicker?.addEventListener(
    "change",
    async () => {
      const file = avatarPicker.files?.[0];
      const l = activeLink();
      if (!file || !l || !state.store) return;
      avatarPicker.value = "";
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
      const safeName = `${slugifyInput(l.name, "friend")}-${String(Date.now()).slice(-4)}.${ext}`;
      showToast(`正在上传友链头像…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(file, "avatars", safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        l.avatar = uploaded.publicUrl;
        state.linksDirty = true;
        selectLink(state.activeLinkIdx);
        showToast("头像已上传", "ok");
      } catch (err) {
        showToast(`上传失败：${err?.message || err}`, "error");
      }
    },
    { signal },
  );

  async function saveLinksData() {
    if (!state.store || state.saving) return;
    state.saving = true;
    renderLinkPreview();
    showToast("正在保存友链列表…", "busy", 0);
    try {
      const jsonText = `${JSON.stringify(state.links, null, 2)}\n`;
      const res = await state.store.saveFile("src/data/links.json", jsonText, state.linksSha, "content(links): 更新友情链接列表");
      state.linksSha = res.sha || state.linksSha;
      state.linksDirty = false;
      state.saving = false;
      renderLinkPreview();
      showToast("友链列表已保存上线", "ok", 3500);
    } catch (err) {
      state.saving = false;
      renderLinkPreview();
      showToast(`保存友链失败：${err?.message || err}`, "error");
    }
  }
  saveLinksBtn?.addEventListener("click", saveLinksData, { signal });

  deleteLinkBtn?.addEventListener(
    "click",
    () => {
      const l = activeLink();
      if (!l) return;
      if (!window.confirm(`确定移除友链「${l.name}」吗？`)) return;
      state.links.splice(state.activeLinkIdx, 1);
      state.linksDirty = true;
      selectLink(Math.max(0, state.activeLinkIdx - 1));
    },
    { signal },
  );

  // ──── 站点全局设置面板逻辑 ────
  function renderSiteSettingsForm() {
    if (siteSync) siteSync.textContent = state.siteDirty ? "有未保存修改" : "已同步";
    if (saveSiteBtn) saveSiteBtn.disabled = state.saving;
    document.querySelectorAll("[data-site-field]").forEach((el) => {
      el.value = getByPath(state.siteConfig, el.dataset.siteField);
    });
  }

  document.querySelectorAll("[data-site-field]").forEach((el) => {
    el.addEventListener(
      "input",
      () => {
        const path = el.dataset.siteField;
        setByPath(state.siteConfig, path, el.value);
        if (path === "description" && state.siteConfig.author) {
          state.siteConfig.author.bio = el.value;
        }
        if (path === "author.github") {
          setByPath(state.siteConfig, "social.github", `https://github.com/${el.value.trim()}`);
        }
        if (path === "author.email") {
          setByPath(state.siteConfig, "social.email", `mailto:${el.value.trim()}`);
        }
        state.siteDirty = true;
        if (siteSync) siteSync.textContent = "有未保存修改";
        renderList();
      },
      { signal },
    );
  });

  async function saveSiteConfigData() {
    if (!state.store || state.saving) return;
    state.saving = true;
    renderSiteSettingsForm();
    showToast("正在保存站点全局设置…", "busy", 0);
    try {
      const jsonText = `${JSON.stringify(state.siteConfig, null, 2)}\n`;
      const res = await state.store.saveFile("src/data/site.json", jsonText, state.siteSha, "config: 更新站点全局设置");
      state.siteSha = res.sha || state.siteSha;
      state.siteDirty = false;
      state.saving = false;
      renderSiteSettingsForm();
      renderList();
      showToast("站点设置已保存并触发线上构建", "ok", 3800);
    } catch (err) {
      state.saving = false;
      renderSiteSettingsForm();
      showToast(`保存设置失败：${err?.message || err}`, "error");
    }
  }
  saveSiteBtn?.addEventListener("click", saveSiteConfigData, { signal });

  // ──── 媒体与视频中心渲染逻辑 ────
  function renderMediaGrid() {
    if (!mediaGrid) return;
    document.querySelectorAll("[data-media-filter]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.mediaFilter === state.mediaFilter);
    });
    const list = state.media.filter((m) => state.mediaFilter === "all" || m.bucket === state.mediaFilter);
    if (!list.length) {
      mediaGrid.innerHTML = `<p style="color:var(--ink-faint);font-size:14px">当前分类下暂无媒体文件，点击右上角上传图片或视频。</p>`;
      return;
    }
    mediaGrid.innerHTML = list
      .map(
        (m) => `<div class="studio-media-card">
        <div class="studio-media-thumb">
          ${
            m.isVideo
              ? `<video src="${esc(m.previewUrl)}" muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video>`
              : `<img src="${esc(m.previewUrl)}" alt="${esc(m.name)}" loading="lazy" />`
          }
        </div>
        <div class="studio-media-foot">
          <span title="${esc(m.publicUrl)}">${esc(m.name)}</span>
          <button type="button" data-copy-md="${m.isVideo ? esc(m.publicUrl) : `![${esc(m.name)}](${esc(m.publicUrl)})`}">复制</button>
        </div>
      </div>`,
      )
      .join("");
  }

  document.querySelectorAll("[data-media-filter]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        state.mediaFilter = btn.dataset.mediaFilter || "all";
        renderMediaGrid();
      },
      { signal },
    );
  });

  // ──── Markdown 编辑器原有完整逻辑 ────
  function renderTagsChips(doc) {
    if (!tagsChips) return;
    const tags = Array.isArray(doc.meta.tags) ? doc.meta.tags : [];
    tagsChips.innerHTML = tags
      .map((t, idx) => `<span class="studio-tag-chip">${esc(t)}<button type="button" data-remove-tag="${idx}">×</button></span>`)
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
    if (deleteBtn) deleteBtn.hidden = doc.kind === "pages";
  }

  let previewTimer = 0;
  function updateLivePreview(immediate = false) {
    const doc = activeDoc();
    if (!doc) return;
    const rawChars = doc.body.replace(/\s+/g, "").length;
    const mins = Math.max(1, Math.round(rawChars / 380));
    if (wordStats) wordStats.textContent = `${rawChars} 字 · 约 ${mins} 分钟阅读`;

    const run = () => {
      if (previewKicker) {
        previewKicker.textContent =
          doc.kind === "posts"
            ? `${doc.meta.date} · ${CATEGORY_MAP[doc.meta.category] || "文章"}${doc.meta.draft ? " · 草稿预览" : ""}`
            : doc.kind === "notes"
              ? `${doc.meta.date} · 短想法预览`
              : `独立页面 · /${doc.slug} · 更新于 ${doc.meta.updated || doc.meta.date}`;
      }
      const titleHtml = doc.meta.title ? `<h1 style="font-size:clamp(26px,2.6vw,36px);margin-bottom:0.6em">${esc(doc.meta.title)}</h1>` : "";
      const bodyHtml = renderMarkdownToHtml(doc.body, {
        resolveAssetUrl,
        resolveInternal: resolveInternalCard,
        unfurlCache,
      });
      previewInner.innerHTML = `${titleHtml}${bodyHtml || '<p style="color:var(--ink-faint)">在左侧输入 Markdown 正文，单行粘贴链接将自动渲染为预览卡片…</p>'}`;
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

    if (slugPrefix) slugPrefix.textContent = isPost ? "/posts/" : isNote ? "/notes/" : "/";
    if (slugInput) {
      slugInput.value = doc.slug;
      slugInput.readOnly = !doc.isNew || isPage;
    }
    if (titleInput) {
      titleInput.value = doc.meta.title || "";
      titleInput.placeholder = isNote ? "可选小标题（短想法可直接留空写正文）…" : "输入标题…";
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

  async function saveActiveDoc() {
    const doc = activeDoc();
    if (!doc || !state.store || state.saving) return;

    if (doc.kind === "posts" && !doc.meta.title.trim()) {
      showToast("请先填写文章标题", "warn");
      titleInput?.focus();
      return;
    }

    if (doc.isNew && doc.kind !== "pages") {
      const cleanSlug = slugifyInput(slugInput?.value || doc.meta.title, doc.kind === "notes" ? `${doc.meta.date}-note` : "post");
      const folder = doc.kind === "notes" ? "src/content/notes" : "src/content/posts";
      const nextPath = `${folder}/${cleanSlug}.md`;
      if (state.docs.some((d) => d !== doc && d.path === nextPath)) {
        showToast(`文件名 ${cleanSlug}.md 已存在，请修改顶部 URL 别名`, "error");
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
    const commitMsg = `content(${doc.kind}): ${doc.isNew ? "新增" : "更新"} ${doc.meta.title || doc.slug}`;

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
      showToast(state.store.mode === "local" ? "已写入本地文件" : "已提交至 GitHub，正在自动构建上线", "ok", 3800);
    } catch (err) {
      state.saving = false;
      syncToolbarState(doc);
      showToast(`保存失败：${err?.message || err}`, "error", 5000);
    }
  }

  async function deleteActiveDoc() {
    const doc = activeDoc();
    if (!doc || doc.kind === "pages" || !state.store) return;
    const name = doc.meta.title || doc.slug;
    if (!window.confirm(`确定要永久删除「${name}」吗？`)) return;

    if (doc.isNew && !doc.sha) {
      state.docs = state.docs.filter((d) => d !== doc);
      selectDoc(filteredDocs()[0]?.id || null);
      return;
    }
    showToast("正在删除…", "busy", 0);
    try {
      await state.store.deleteFile(doc.path, doc.sha, `content(${doc.kind}): 删除 ${name}`);
      state.docs = state.docs.filter((d) => d !== doc);
      selectDoc(filteredDocs()[0]?.id || null);
      showToast(`已删除「${name}」`, "ok");
    } catch (err) {
      showToast(`删除失败：${err?.message || err}`, "error");
    }
  }

  function insertAtCursor(snippet) {
    if (!textarea) return;
    const start = textarea.selectionStart ?? textarea.value.length;
    const end = textarea.selectionEnd ?? textarea.value.length;
    textarea.value = `${textarea.value.slice(0, start)}${snippet}${textarea.value.slice(end)}`;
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

  async function handleContentImages(files, insertIntoEditor = true) {
    if (!state.store || !files?.length) return;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const base = slugifyInput(file.name.replace(/\.[^.]+$/, ""), "img");
      const safeName = `${todayIso().replace(/-/g, "")}-${base}-${String(Date.now()).slice(-4)}.${ext}`;
      showToast(`正在上传图片 ${safeName}…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(file, "images", safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        renderRailCounts();
        if (state.section === "media") renderMediaGrid();
        if (insertIntoEditor && ["posts", "notes", "pages"].includes(state.section)) {
          const needBreak = textarea.value && !textarea.value.endsWith("\n") ? "\n" : "";
          insertAtCursor(`${needBreak}![${base}](${uploaded.publicUrl})\n`);
        }
        showToast(`图片已上传：${uploaded.publicUrl}`, "ok");
      } catch (err) {
        showToast(`图片上传失败：${err?.message || err}`, "error");
      }
    }
  }

  // ──── 导航与新建按钮分发 ────
  document.querySelectorAll("[data-nav-target]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        state.section = btn.dataset.navTarget || "posts";
        state.catFilter = btn.dataset.navCat || "all";
        renderList();
        if (["posts", "notes", "pages"].includes(state.section)) {
          const rows = filteredDocs();
          if (rows.length && !rows.some((r) => r.id === state.activeId)) selectDoc(rows[0].id);
          else if (rows.length) selectDoc(state.activeId);
        } else if (state.section === "projects") {
          selectProject(state.activeProjIdx);
        } else if (state.section === "links") {
          selectLink(state.activeLinkIdx);
        }
      },
      { signal },
    );
  });

  newBtn?.addEventListener(
    "click",
    () => {
      if (state.section === "projects") {
        const idNum = state.projects.length + 1;
        state.projects.unshift({
          slug: `new-project-${idNum}`,
          name: `new-project-${idNum}`,
          summary: "一句话亮点",
          title: "新项目标题",
          description: "在这里填写项目的简要介绍，或直接在上方粘贴 GitHub 地址一键导入。",
          category: "agent",
          tags: ["TypeScript"],
          repo: `new-project-${idNum}`,
          stars: 0,
          language: "TypeScript",
          featured: false,
          poster: "/posters/local-rag.svg",
          video: "",
          duration: "",
        });
        state.projectsDirty = true;
        selectProject(0);
        $("[data-gh-import-input]")?.focus();
        return;
      }

      if (state.section === "links") {
        state.links.unshift({
          name: "新朋友的博客",
          url: "https://",
          avatar: "/avatars/bei.svg",
          description: "一句话介绍这位朋友的站点。",
        });
        state.linksDirty = true;
        selectLink(0);
        $('[data-link-field="name"]')?.focus();
        return;
      }

      // 新建文章或短想法
      const kind = state.section === "notes" ? "notes" : "posts";
      const date = todayIso();
      const defaultSlug =
        kind === "notes"
          ? `${date}-note-${String(new Date().getHours()).padStart(2, "0")}${String(new Date().getMinutes()).padStart(2, "0")}`
          : `new-post-${String(Date.now()).slice(-4)}`;
      const folder = kind === "notes" ? "src/content/notes" : "src/content/posts";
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
        meta: { title: "", description: "", date, updated: date, category: defaultCat, tags: [], draft: false },
        body: "",
        savedRaw: "",
      };
      state.docs.unshift(entry);
      selectDoc(entry.id);
      if (kind === "notes") textarea?.focus();
      else titleInput?.focus();
    },
    { signal },
  );

  // 中栏列表点击选择与上下移动排序
  itemsBox?.addEventListener(
    "click",
    (e) => {
      const moveProj = e.target.closest("[data-move-proj]");
      if (moveProj) {
        e.stopPropagation();
        const [idxStr, dirStr] = moveProj.dataset.moveProj.split(":");
        const idx = Number(idxStr);
        const nextIdx = idx + Number(dirStr);
        if (nextIdx >= 0 && nextIdx < state.projects.length) {
          const [moved] = state.projects.splice(idx, 1);
          state.projects.splice(nextIdx, 0, moved);
          state.projectsDirty = true;
          selectProject(nextIdx);
        }
        return;
      }

      const moveLink = e.target.closest("[data-move-link]");
      if (moveLink) {
        e.stopPropagation();
        const [idxStr, dirStr] = moveLink.dataset.moveLink.split(":");
        const idx = Number(idxStr);
        const nextIdx = idx + Number(dirStr);
        if (nextIdx >= 0 && nextIdx < state.links.length) {
          const [moved] = state.links.splice(idx, 1);
          state.links.splice(nextIdx, 0, moved);
          state.linksDirty = true;
          selectLink(nextIdx);
        }
        return;
      }

      const projItem = e.target.closest("[data-proj-idx]");
      if (projItem) {
        selectProject(Number(projItem.dataset.projIdx));
        return;
      }

      const linkItem = e.target.closest("[data-link-idx]");
      if (linkItem) {
        selectLink(Number(linkItem.dataset.linkIdx));
        return;
      }

      const docItem = e.target.closest("[data-doc-id]");
      if (docItem?.dataset.docId) selectDoc(docItem.dataset.docId);
    },
    { signal },
  );

  listSearch?.addEventListener("input", () => { state.search = listSearch.value; renderList(); }, { signal });
  saveBtn?.addEventListener("click", saveActiveDoc, { signal });
  deleteBtn?.addEventListener("click", deleteActiveDoc, { signal });

  slugInput?.addEventListener("input", () => { const d = activeDoc(); if (d && d.isNew) d.slug = slugInput.value.trim(); }, { signal });
  titleInput?.addEventListener("input", () => {
    const d = activeDoc();
    if (!d) return;
    d.meta.title = titleInput.value;
    if (d.isNew && d.kind === "posts" && slugInput && slugInput.value.startsWith("new-post-")) {
      const ascii = slugifyInput(titleInput.value, "");
      if (ascii) slugInput.value = ascii;
    }
    markDirty();
    updateLivePreview();
  }, { signal });
  descInput?.addEventListener("input", () => { const d = activeDoc(); if (d) { d.meta.description = descInput.value; markDirty(); } }, { signal });
  catSelect?.addEventListener("change", () => { const d = activeDoc(); if (d) { d.meta.category = catSelect.value; markDirty(); updateLivePreview(true); } }, { signal });
  dateInput?.addEventListener("change", () => {
    const d = activeDoc();
    if (!d) return;
    if (d.kind === "pages") d.meta.updated = dateInput.value;
    else d.meta.date = dateInput.value;
    markDirty();
    updateLivePreview(true);
  }, { signal });
  draftCheck?.addEventListener("change", () => { const d = activeDoc(); if (d) { d.meta.draft = draftCheck.checked; markDirty(); updateLivePreview(true); } }, { signal });

  tagInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = tagInput.value.replace(/,/g, "").trim();
      const d = activeDoc();
      if (!val || !d) return;
      if (!d.meta.tags.includes(val)) {
        d.meta.tags.push(val);
        renderTagsChips(d);
        markDirty();
      }
      tagInput.value = "";
    }
  }, { signal });

  tagsChips?.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove-tag]");
    const d = activeDoc();
    if (!rm || !d) return;
    d.meta.tags.splice(Number(rm.dataset.removeTag), 1);
    renderTagsChips(d);
    markDirty();
  }, { signal });

  textarea?.addEventListener("input", () => { const d = activeDoc(); if (d) { d.body = textarea.value; markDirty(); updateLivePreview(); } }, { signal });

  textarea?.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.items || [])]
      .filter((it) => it.kind === "file" && it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    if (files.length) {
      e.preventDefault();
      handleContentImages(files, true);
    }
  }, { signal });

  editorCol?.addEventListener("dragover", (e) => { e.preventDefault(); editorCol.classList.add("is-dragging"); }, { signal });
  editorCol?.addEventListener("dragleave", () => editorCol.classList.remove("is-dragging"), { signal });
  editorCol?.addEventListener("drop", (e) => {
    e.preventDefault();
    editorCol.classList.remove("is-dragging");
    const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) handleContentImages(files, true);
  }, { signal });

  document.querySelectorAll("[data-md-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!textarea) return;
      const cmd = btn.dataset.mdCmd;
      const start = textarea.selectionStart ?? 0;
      const end = textarea.selectionEnd ?? 0;
      const selected = textarea.value.slice(start, end);
      const wrap = (p, s = "", ph = "文字") => {
        textarea.setRangeText(`${p}${selected || ph}${s}`, start, end, "select");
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
        const url = window.prompt("粘贴要独立展开为预览卡片的链接（X 推文、GitHub 仓库、站内 /posts/... 或任意网页）：", "https://");
        if (url && url !== "https://") insertAtCursor(`\n\n${url.trim()}\n\n`);
      } else if (cmd === "image") imagePicker?.click();
    }, { signal });
  });

  imagePicker?.addEventListener("change", () => {
    if (imagePicker.files?.length) {
      handleContentImages([...imagePicker.files], state.section !== "media");
      imagePicker.value = "";
    }
  }, { signal });

  $("[data-upload-media]")?.addEventListener("click", () => imagePicker?.click(), { signal });
  $("[data-upload-media-video]")?.addEventListener("click", () => {
    const tmp = document.createElement("input");
    tmp.type = "file";
    tmp.accept = "video/mp4,video/webm,video/quicktime";
    tmp.onchange = async () => {
      const f = tmp.files?.[0];
      if (!f || !state.store) return;
      const ext = (f.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
      const safeName = `${slugifyInput(f.name.replace(/\.[^.]+$/, ""), "video")}-${String(Date.now()).slice(-4)}.${ext}`;
      showToast(`正在上传视频 ${safeName}…`, "busy", 0);
      try {
        const uploaded = await state.store.uploadAsset(f, "media", safeName);
        localBlobMap.set(uploaded.publicUrl, uploaded.previewUrl);
        state.media.unshift(uploaded);
        renderRailCounts();
        renderMediaGrid();
        showToast(`视频已上传：${uploaded.publicUrl}`, "ok");
      } catch (err) {
        showToast(`上传失败：${err?.message || err}`, "error");
      }
    };
    tmp.click();
  }, { signal });

  mediaGrid?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-md]");
    if (!btn) return;
    await navigator.clipboard.writeText(btn.dataset.copyMd || "");
    showToast("已复制到剪贴板", "ok", 2000);
  }, { signal });

  // Ctrl/Cmd + S 智能分发保存当前活跃模块
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (state.section === "projects") saveProjectsData();
      else if (state.section === "links") saveLinksData();
      else if (state.section === "settings") saveSiteConfigData();
      else if (["posts", "notes", "pages"].includes(state.section)) saveActiveDoc();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b" && document.activeElement === textarea) {
      e.preventDefault();
      $('[data-md-cmd="bold"]')?.click();
    }
  }, { signal });

  window.addEventListener("beforeunload", (e) => {
    if (state.docs.some((d) => d.dirty) || state.projectsDirty || state.linksDirty || state.siteDirty) {
      e.preventDefault();
    }
  }, { signal });

  // ──── 连接与初始化加载 ────
  async function connectWithStore(store) {
    showToast("正在同步全站内容与配置…", "busy", 0);
    try {
      const profile = await store.loadProfile();
      const loaded = await store.listAll(seedBundle);
      state.store = store;
      state.docs = loaded.docs;
      state.media = loaded.media;
      state.projects = loaded.projects;
      state.projectsSha = loaded.projectsSha;
      state.projectsDirty = false;
      state.links = loaded.links;
      state.linksSha = loaded.linksSha;
      state.linksDirty = false;
      state.siteConfig = loaded.siteConfig;
      state.siteSha = loaded.siteSha;
      state.siteDirty = false;

      const avatarBox = $("[data-user-avatar]");
      const nameEl = $("[data-user-name]");
      const subEl = $("[data-user-sub]");
      const repoBadge = $("[data-repo-subtitle]");
      if (nameEl) nameEl.textContent = profile.name;
      if (subEl) subEl.textContent = `@${profile.login}`;
      if (repoBadge) repoBadge.textContent = profile.subtitle;
      if (avatarBox && profile.avatar) {
        avatarBox.outerHTML = `<img data-user-avatar src="${esc(profile.avatar)}" alt="" width="28" height="28" />`;
      }

      authGate.hidden = true;
      renderList();
      const first = filteredDocs()[0];
      if (first) selectDoc(first.id);
      window.setTimeout(() => modeLens?.refresh(), 60);
      showToast(`已同步全站数据（${loaded.docs.length} 篇文档 · ${loaded.projects.length} 个项目）`, "ok", 2600);
    } catch (err) {
      authGate.hidden = false;
      showToast(`连接失败：${err?.message || err}`, "error", 4500);
    }
  }

  $("[data-login-github]")?.addEventListener("click", () => {
    const w = 620;
    const h = 700;
    const left = Math.round(window.screenX + (window.outerWidth - w) / 2);
    const top = Math.round(window.screenY + (window.outerHeight - h) / 2);
    const popup = window.open("/api/auth?provider=github&scope=repo", "yoonkee_studio_oauth", `width=${w},height=${h},left=${left},top=${top}`);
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
  }, { signal });

  const isLocalHost = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const localBtn = $("[data-login-local]");
  if (localBtn) {
    localBtn.hidden = !("showDirectoryPicker" in window) || !isLocalHost;
    localBtn.addEventListener("click", async () => {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
        await connectWithStore(new LocalFolderStore(dirHandle));
      } catch (err) {
        if (err?.name !== "AbortError") showToast(`打开本地目录失败：${err?.message || err}`, "error");
      }
    }, { signal });
  }

  const demoBtn = $("[data-login-demo]");
  if (demoBtn) {
    demoBtn.hidden = !isLocalHost;
    demoBtn.addEventListener("click", () => {
      const demoStore = {
        mode: "local",
        async loadProfile() {
          return { name: "Jason Yan", login: "tjnujackyan", avatar: "", subtitle: "本地界面演示模式" };
        },
        async listAll(seed) {
          const docs = (seed.docs || []).map((item) => {
            const kind = item.path.includes("/notes/") ? "notes" : item.path.includes("/pages/") ? "pages" : "posts";
            const raw = serializeMarkdownDoc(kind, item, item.body);
            return buildEntryFromRaw(item.path, raw, "demo");
          });
          return {
            docs,
            media: [],
            projects: JSON.parse(JSON.stringify(seed.projects || [])),
            projectsSha: "demo",
            links: JSON.parse(JSON.stringify(seed.links || [])),
            linksSha: "demo",
            siteConfig: JSON.parse(JSON.stringify(seed.site || {})),
            siteSha: "demo",
          };
        },
        async saveFile() { return { sha: "demo" }; },
        async deleteFile() {},
        async uploadAsset(file, bucket, safeName) {
          return {
            name: safeName,
            bucket,
            isVideo: /\.(mp4|webm|mov)$/i.test(safeName),
            path: `public/${bucket}/${safeName}`,
            sha: "demo",
            publicUrl: `/${bucket}/${safeName}`,
            previewUrl: URL.createObjectURL(file),
          };
        },
      };
      connectWithStore(demoStore);
    }, { signal });
  }

  $("[data-token-connect]")?.addEventListener("click", () => {
    const token = $("[data-token-input]")?.value?.trim();
    if (!token) return;
    localStorage.setItem(TOKEN_KEY, token);
    connectWithStore(new GitHubStore(token));
  }, { signal });

  $("[data-logout]")?.addEventListener("click", () => {
    localStorage.removeItem(TOKEN_KEY);
    state.store = null;
    authGate.hidden = false;
    showToast("已断开连接", "ok");
  }, { signal });

  recoverExistingToken().then((savedToken) => {
    if (savedToken) connectWithStore(new GitHubStore(savedToken));
    else authGate.hidden = false;
  });
}

bootStudio();
