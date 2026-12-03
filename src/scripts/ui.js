function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function moveBox(indicator, button, container) {
  const box = button.getBoundingClientRect();
  const parent = container.getBoundingClientRect();
  const style = getComputedStyle(container);
  const border = parseFloat(style.borderLeftWidth) || 0;
  const x = box.left - parent.left - border;
  indicator.hidden = false;
  indicator.style.width = `${box.width}px`;
  indicator.style.transform = `translateX(${x}px)`;
}

function setupNav(signal) {
  const nav = document.querySelector("[data-nav]");
  if (!nav) return;
  const links = [...nav.querySelectorAll(".nav-links a")];
  const pill = nav.querySelector("[data-nav-pill]");
  const group = nav.querySelector(".nav-links");
  if (!links.length || !pill || !group) return;
  const current = nav.querySelector(".nav-links a[aria-current='page']");
  const place = (link, immediate) => {
    if (!link) {
      pill.hidden = true;
      return;
    }
    if (immediate) pill.style.transition = "none";
    moveBox(pill, link, group);
    if (immediate) requestAnimationFrame(() => { pill.style.transition = ""; });
  };
  place(current, true);
  window.addEventListener("load", () => place(current, true), { signal });
  links.forEach((link) => link.addEventListener("mouseenter", () => place(link), { signal }));
  group.addEventListener("mouseleave", () => place(current), { signal });
  window.addEventListener("resize", () => place(current, true), { signal });

  const menu = document.getElementById("ink-menu");
  const opener = nav.querySelector("[data-ink-open]");
  const syncChecks = () => {
    const pref = document.documentElement.dataset.inkPref || "auto";
    menu?.querySelectorAll("[data-pref]").forEach((button) => {
      button.setAttribute("aria-checked", button.dataset.pref === pref ? "true" : "false");
    });
  };
  syncChecks();
  window.addEventListener("inkchange", syncChecks, { signal });
  opener?.addEventListener("click", () => {
    if (!menu) return;
    const open = menu.hasAttribute("hidden");
    menu.toggleAttribute("hidden", !open);
    opener.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) menu.querySelector("[aria-checked='true']")?.focus();
  }, { signal });
  menu?.querySelectorAll("[data-pref]").forEach((button) => {
    button.addEventListener("click", () => {
      window.__sky?.setPref(button.dataset.pref);
      menu.hidden = true;
      opener?.setAttribute("aria-expanded", "false");
      syncChecks();
    }, { signal });
  });
  document.addEventListener("click", (event) => {
    if (!menu || menu.hidden) return;
    if (menu.contains(event.target) || opener?.contains(event.target)) return;
    menu.hidden = true;
    opener?.setAttribute("aria-expanded", "false");
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu && !menu.hidden) {
      event.stopPropagation();
      menu.hidden = true;
      opener?.setAttribute("aria-expanded", "false");
      opener?.focus();
    }
  }, { signal });
}

function setupReveal(signal) {
  if (reduced()) return;
  document.querySelectorAll("[data-stagger]").forEach((group) => {
    [...group.children].forEach((child, index) => {
      if (child.classList?.contains("reveal")) child.style.transitionDelay = `${Math.min(index, 6) * 50}ms`;
    });
  });
  const nodes = document.querySelectorAll(".reveal");
  if (!nodes.length) return;
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.16 },
  );
  nodes.forEach((node) => observer.observe(node));
  signal.addEventListener("abort", () => observer.disconnect());
}

function setupProgress(signal) {
  const bar = document.querySelector(".read-progress span");
  const article = document.querySelector("[data-progress]");
  if (!bar || !article) return;
  const tick = () => {
    const start = article.getBoundingClientRect().top + window.scrollY;
    const height = article.offsetHeight - window.innerHeight * 0.4;
    const seen = window.scrollY - start + 80;
    const value = height <= 0 ? 0 : Math.min(1, Math.max(0, seen / height));
    bar.style.transform = `scaleX(${value})`;
  };
  tick();
  document.addEventListener("scroll", tick, { passive: true, signal });
  window.addEventListener("resize", tick, { signal });
}

function setupToc(signal) {
  document.querySelectorAll("[data-toc]").forEach((toc) => {
    const links = [...toc.querySelectorAll("a")];
    const bar = toc.querySelector(".toc-bar");
    const heads = links
      .map((link) => document.getElementById(decodeURIComponent(link.getAttribute("href")?.slice(1) || "")))
      .filter(Boolean);
    if (!links.length || !heads.length) return;
    const place = (id) => {
      links.forEach((link) => link.classList.toggle("is-active", link.getAttribute("href") === `#${id}`));
      const active = toc.querySelector("a.is-active");
      if (bar && active) bar.style.transform = `translateY(${active.offsetTop + 8}px)`;
    };
    const onScroll = () => {
      const line = window.scrollY + 120;
      let current = heads[0];
      heads.forEach((head) => {
        if (head.offsetTop <= line) current = head;
      });
      if (current) place(current.id);
    };
    onScroll();
    document.addEventListener("scroll", onScroll, { passive: true, signal });
  });
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

function setupCopy(signal) {
  document.querySelectorAll(".copy").forEach((button) => {
    if (button.dataset.bound) return;
    button.dataset.bound = "1";
    button.addEventListener("click", async () => {
      const pre = button.closest(".codeblock")?.querySelector("pre");
      const direct = button.dataset.copyText;
      const text = direct || pre?.innerText || "";
      if (!text) return;
      await copyText(text);
      button.classList.add("is-done");
      window.setTimeout(() => button.classList.remove("is-done"), 1600);
    }, { signal });
  });
  document.querySelectorAll("[data-copy-link]").forEach((button) => {
    button.addEventListener("click", async () => {
      await copyText(location.href);
      const label = button.querySelector("strong");
      const previous = label?.textContent;
      if (label) label.textContent = "已复制";
      window.setTimeout(() => {
        if (label && previous) label.textContent = previous;
      }, 1600);
    }, { signal });
  });
}

function setupFilters(signal) {
  const bar = document.querySelector("[data-filters]");
  if (!bar) return;
  const indicator = bar.querySelector(".filter-indicator");
  const buttons = [...bar.querySelectorAll("button[data-filter]")];
  const cards = [...document.querySelectorAll("[data-project]")];
  const place = (button) => {
    if (indicator) moveBox(indicator, button, bar);
  };
  const apply = (id) => {
    buttons.forEach((button) => button.setAttribute("aria-pressed", button.dataset.filter === id ? "true" : "false"));
    const active = buttons.find((button) => button.dataset.filter === id) || buttons[0];
    place(active);
    cards.forEach((card) => {
      const show = id === "all" || card.dataset.category === id;
      card.classList.toggle("is-out", !show);
      if (!show) card.setAttribute("hidden", "");
      else card.removeAttribute("hidden");
    });
  };
  buttons.forEach((button) => button.addEventListener("click", () => apply(button.dataset.filter || "all"), { signal }));
  if (indicator) indicator.style.transition = "none";
  apply("all");
  requestAnimationFrame(() => {
    if (indicator) indicator.style.transition = "";
  });
  window.addEventListener("resize", () => {
    const active = buttons.find((button) => button.getAttribute("aria-pressed") === "true");
    if (active) place(active);
  }, { signal });
}

function frameIsFlat(video) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 12;
    canvas.height = 12;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(video, 0, 0, 12, 12);
    const data = ctx.getImageData(0, 0, 12, 12).data;
    let min = 255;
    let max = 0;
    for (let i = 0; i < data.length; i += 4) {
      const y = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      if (y < min) min = y;
      if (y > max) max = y;
    }
    return max - min < 12;
  } catch {
    return false;
  }
}

function setupVideo(signal) {
  const dialog = document.getElementById("video-dialog");
  const video = dialog?.querySelector("video");
  const fallback = dialog?.querySelector("[data-video-fallback]");
  const poster = dialog?.querySelector("[data-video-poster]");
  if (!dialog || !video || !fallback || !poster) return;

  const showPoster = (button) => {
    video.hidden = true;
    fallback.hidden = false;
    poster.src = button.dataset.poster || "";
    poster.alt = "";
  };
  const close = () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (dialog.open) dialog.close();
  };

  document.querySelectorAll("[data-play]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      showPoster(button);
      video.poster = button.dataset.poster || "";
      video.src = button.dataset.play || "";
      dialog.showModal();
      const reveal = () => {
        if (frameIsFlat(video) || !Number.isFinite(video.duration) || video.duration < 0.4) {
          video.pause();
          video.removeAttribute("src");
          video.load();
          showPoster(button);
          return;
        }
        video.hidden = false;
        fallback.hidden = true;
        video.play().catch(() => {});
      };
      video.addEventListener("loadeddata", reveal, { once: true });
      video.addEventListener("error", () => showPoster(button), { once: true });
    }, { signal });
  });
  dialog.querySelector("[data-video-close]")?.addEventListener("click", close, { signal });
  dialog.addEventListener("close", () => {
    video.pause();
    video.removeAttribute("src");
  }, { signal });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  }, { signal });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  }, { signal });
}

let pagefind;
let fallback;

async function ensureSearch() {
  if (pagefind || fallback) return;
  try {
    const mod = await import(/* @vite-ignore */ "/pagefind/pagefind.js");
    pagefind = mod;
    if (typeof pagefind.init === "function") await pagefind.init();
    return;
  } catch {
    /* 开发服务器没有 Pagefind 索引时走 JSON。 */
  }
  const response = await fetch("/search-index.json");
  if (response.ok) fallback = await response.json();
}

function excerptText(html) {
  const box = document.createElement("div");
  box.innerHTML = html || "";
  return (box.textContent || "").replace(/\s+/g, " ").trim();
}

function cleanClause(part) {
  let value = part.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 4; i += 1) {
    const next = value
      .replace(/^(←\s*)?全部文章\s*/, "")
      .replace(/^(全部分类|全部标签|视频演示|学习笔记)\s*/, "")
      .replace(/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日\s*/, "")
      .replace(/^\d+\s*分钟阅读\s*/, "")
      .replace(/^[·|★→\s]+/, "")
      .trim();
    if (next === value) break;
    value = next;
  }
  return value;
}

function tidyExcerpt(html, query) {
  const text = excerptText(html)
    .replace(/TypeScript(?=[A-Z\u4e00-\u9fff])/g, "TypeScript ")
    .replace(/GitHub(?=[A-Z\u4e00-\u9fff])/g, "GitHub ")
    .replace(/([A-Za-z0-9])([\u4e00-\u9fff])/g, "$1 $2")
    .replace(/([\u4e00-\u9fff])([A-Za-z])/g, "$1 $2");
  if (!text) return "";
  const needle = query.trim().toLowerCase();
  const han = (value) => (value.match(/[\u4e00-\u9fff]/g) || []).length;
  const sentences = text
    .split(/(?<=[。！？.])\s*/)
    .map(cleanClause)
    .filter((part) => han(part) >= 8);
  const hit = sentences.find((part) => needle && part.toLowerCase().includes(needle));
  let chosen = hit || sentences[0] || "";
  if (!chosen) {
    const at = needle ? text.toLowerCase().indexOf(needle) : 0;
    chosen = cleanClause(text.slice(Math.max(0, at), Math.max(0, at) + 72));
  }
  if (chosen.length > 84) chosen = `${chosen.slice(0, 82)}…`;
  return chosen;
}

async function runQuery(query) {
  const q = query.trim();
  if (!q) return [];
  await ensureSearch();
  if (pagefind) {
    const result = await pagefind.search(q);
    const rows = await Promise.all(result.results.slice(0, 8).map((item) => item.data()));
    return rows.map((row) => ({
      url: row.url,
      title: row.meta?.title || row.url,
      excerpt: tidyExcerpt(row.excerpt || "", q),
      kind: row.meta?.kind || "页面",
    }));
  }
  const items = fallback?.items || [];
  const needle = q.toLowerCase();
  return items
    .filter((item) => `${item.title} ${item.text}`.toLowerCase().includes(needle))
    .slice(0, 8)
    .map((item) => ({
      url: item.url,
      title: item.title,
      excerpt: tidyExcerpt(item.text.slice(0, 280), q),
      kind: item.kind,
    }));
}

function setupSearch(signal) {
  const dialog = document.getElementById("search-dialog");
  const input = dialog?.querySelector("input");
  const list = dialog?.querySelector(".search-results");
  const hint = dialog?.querySelector("[data-search-hint]");
  const form = dialog?.querySelector("form");
  if (!dialog || !input || !list) return;
  let rows = [];
  let active = 0;
  let timer = 0;

  const render = () => {
    list.innerHTML = "";
    if (!input.value.trim()) {
      hint.hidden = false;
      return;
    }
    hint.hidden = true;
    if (!rows.length) {
      const empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = "没有找到相关内容";
      list.append(empty);
      return;
    }
    rows.forEach((row, index) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = row.url;
      link.setAttribute("role", "option");
      link.setAttribute("aria-selected", index === active ? "true" : "false");
      const kicker = document.createElement("span");
      kicker.className = "search-kicker";
      kicker.textContent = row.kind;
      const title = document.createElement("strong");
      title.textContent = row.title;
      const text = document.createElement("p");
      text.textContent = row.excerpt;
      link.append(kicker, title, text);
      item.append(link);
      list.append(item);
    });
  };

  const search = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      rows = await runQuery(input.value);
      active = 0;
      render();
    }, 80);
  };

  const open = () => {
    if (dialog.open) return;
    dialog.showModal();
    input.value = "";
    rows = [];
    hint.hidden = false;
    list.innerHTML = "";
    input.focus();
  };

  document.querySelectorAll("[data-search-open]").forEach((button) => button.addEventListener("click", open, { signal }));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialog.open) {
      event.preventDefault();
      event.stopPropagation();
      dialog.close();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (dialog.open) dialog.close();
      else open();
    }
  }, { capture: true, signal });
  input.addEventListener("input", () => {
    if (hint) hint.hidden = input.value.trim().length > 0;
    search();
  }, { signal });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!rows.length) return;
      active = event.key === "ArrowDown" ? (active + 1) % rows.length : (active - 1 + rows.length) % rows.length;
      render();
      list.querySelector("[aria-selected='true']")?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Enter" && rows[active]) {
      event.preventDefault();
      location.href = rows[active].url;
    }
  }, { signal });
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (rows[active]) location.href = rows[active].url;
  }, { signal });
  hint?.querySelectorAll("[data-fill]").forEach((button) => {
    button.addEventListener("click", () => {
      input.value = button.dataset.fill || "";
      hint.hidden = true;
      search();
      input.focus();
    }, { signal });
  });
  if (document.querySelector("[data-open-search]")) open();
}

function setupGiscus(signal) {
  const slot = document.querySelector("[data-giscus]");
  if (!slot) return;
  const theme = () => (document.documentElement.dataset.ink === "light" ? "dark" : "light");
  const mount = () => {
    if (slot.dataset.mounted) return;
    slot.dataset.mounted = "1";
    const script = document.createElement("script");
    script.src = "https://giscus.app/client.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.repo = slot.dataset.repo || "";
    script.dataset.repoId = slot.dataset.repoId || "";
    script.dataset.category = slot.dataset.category || "";
    script.dataset.categoryId = slot.dataset.categoryId || "";
    script.dataset.mapping = slot.dataset.mapping || "pathname";
    script.dataset.strict = "0";
    script.dataset.reactionsEnabled = "1";
    script.dataset.emitMetadata = "0";
    script.dataset.inputPosition = "top";
    script.dataset.theme = theme();
    script.dataset.lang = slot.dataset.lang || "zh-CN";
    script.dataset.loading = "lazy";
    slot.append(script);
  };
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        mount();
      }
    },
    { rootMargin: "240px" },
  );
  observer.observe(slot);
  signal.addEventListener("abort", () => observer.disconnect());
  window.addEventListener("inkchange", () => {
    const frame = document.querySelector("iframe.giscus-frame");
    frame?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, "https://giscus.app");
  }, { signal });
}

let stopUi = () => {};
function bootUi() {
  stopUi();
  const controller = new AbortController();
  stopUi = () => controller.abort();
  const { signal } = controller;
  setupNav(signal);
  setupReveal(signal);
  setupProgress(signal);
  setupToc(signal);
  setupCopy(signal);
  setupFilters(signal);
  setupVideo(signal);
  setupSearch(signal);
  setupGiscus(signal);
}

bootUi();
document.addEventListener("astro:page-load", bootUi);
