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

function setupNav() {
  const nav = document.querySelector("[data-nav]");
  if (!nav) return;
  const links = [...nav.querySelectorAll(".nav-links a")];
  const pill = nav.querySelector("[data-nav-pill]");
  const group = nav.querySelector(".nav-links");
  if (!links.length || !pill || !group) return;
  const current = nav.querySelector(".nav-links a[aria-current='page']") || links[0];
  const place = (link) => moveBox(pill, link, group);
  place(current);
  window.addEventListener("load", () => place(current));
  links.forEach((link) => link.addEventListener("mouseenter", () => place(link)));
  group.addEventListener("mouseleave", () => place(current));
  window.addEventListener("resize", () => place(current));

  const menu = document.getElementById("ink-menu");
  const opener = nav.querySelector("[data-ink-open]");
  const syncChecks = () => {
    const pref = document.documentElement.dataset.inkPref || "auto";
    menu?.querySelectorAll("[data-pref]").forEach((button) => {
      button.setAttribute("aria-checked", button.dataset.pref === pref ? "true" : "false");
    });
  };
  syncChecks();
  window.addEventListener("inkchange", syncChecks);
  opener?.addEventListener("click", () => {
    if (!menu) return;
    const open = menu.hasAttribute("hidden");
    menu.toggleAttribute("hidden", !open);
    opener.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) menu.querySelector("[aria-checked='true']")?.focus();
  });
  menu?.querySelectorAll("[data-pref]").forEach((button) => {
    button.addEventListener("click", () => {
      window.__sky?.setPref(button.dataset.pref);
      menu.hidden = true;
      opener?.setAttribute("aria-expanded", "false");
      syncChecks();
    });
  });
  document.addEventListener("click", (event) => {
    if (!menu || menu.hidden) return;
    if (menu.contains(event.target) || opener?.contains(event.target)) return;
    menu.hidden = true;
    opener?.setAttribute("aria-expanded", "false");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu && !menu.hidden) {
      menu.hidden = true;
      opener?.setAttribute("aria-expanded", "false");
      opener?.focus();
    }
  });
}

function setupReveal() {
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
}

function setupProgress() {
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
  document.addEventListener("scroll", tick, { passive: true });
  window.addEventListener("resize", tick);
}

function setupToc() {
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
    document.addEventListener("scroll", onScroll, { passive: true });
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

function setupCopy() {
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
    });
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
    });
  });
}

function setupFilters() {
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
  buttons.forEach((button) => button.addEventListener("click", () => apply(button.dataset.filter || "all")));
  apply("all");
  window.addEventListener("resize", () => {
    const active = buttons.find((button) => button.getAttribute("aria-pressed") === "true");
    if (active) place(active);
  });
}

function setupVideo() {
  const dialog = document.getElementById("video-dialog");
  const video = dialog?.querySelector("video");
  if (!dialog || !video) return;
  document.querySelectorAll("[data-play]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      video.poster = button.dataset.poster || "";
      video.src = button.dataset.play || "";
      dialog.showModal();
      video.play().catch(() => {});
    });
  });
  const close = () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
    dialog.close();
  };
  dialog.querySelector("[data-video-close]")?.addEventListener("click", close);
  dialog.addEventListener("close", () => {
    video.pause();
    video.removeAttribute("src");
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) close();
  });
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
  return box.textContent || "";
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
      excerpt: row.excerpt || "",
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
      excerpt: item.text.slice(0, 110),
      kind: item.kind,
    }));
}

function setupSearch() {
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
      if (row.excerpt.includes("<mark>")) text.innerHTML = row.excerpt;
      else text.textContent = excerptText(row.excerpt);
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

  document.querySelectorAll("[data-search-open]").forEach((button) => button.addEventListener("click", open));
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (dialog.open) dialog.close();
      else open();
    }
  });
  input.addEventListener("input", search);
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
  });
  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (rows[active]) location.href = rows[active].url;
  });
  hint?.querySelectorAll("[data-fill]").forEach((button) => {
    button.addEventListener("click", () => {
      input.value = button.dataset.fill || "";
      search();
      input.focus();
    });
  });
  if (document.querySelector("[data-open-search]")) open();
}

function setupGiscus() {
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
  window.addEventListener("inkchange", () => {
    const frame = document.querySelector("iframe.giscus-frame");
    frame?.contentWindow?.postMessage({ giscus: { setConfig: { theme: theme() } } }, "https://giscus.app");
  });
}

setupNav();
setupReveal();
setupProgress();
setupToc();
setupCopy();
setupFilters();
setupVideo();
setupSearch();
setupGiscus();

window.addEventListener("inkchange", () => {
  document.querySelectorAll("[data-nav] [aria-current='page']").forEach(() => {});
});
