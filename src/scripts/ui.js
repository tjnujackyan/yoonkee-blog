import { createSpring } from "./spring.js";
import { mountGlass, trackLight } from "./glass.js";
import { mountCelestial, mountCompanion } from "./celestial.js";
import { bindPress, mountLensBar, mountLensSlider } from "./controls.js";
import { setupUnfurl } from "./unfurl.js";
import { mountBgmPlayer } from "./bgm.js";

function reduced() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function setupNav(signal) {
  const nav = document.querySelector("[data-nav]");
  if (!nav) return;
  const links = [...nav.querySelectorAll(".nav-links a")];
  const pill = nav.querySelector("[data-nav-pill]");
  const group = nav.querySelector(".nav-links");
  if (!links.length || !pill || !group) return;
  const current = nav.querySelector(".nav-links a[aria-current='page']");
  const currentIdx = links.indexOf(current);

  mountLensBar(
    group,
    {
      items: links,
      pill,
      activeIndex: currentIdx,
      hoverPreview: true,
      growX: 20,
      growY: 12,
      onSelect: (link, _idx, dragged) => {
        if (dragged && link?.href) {
          location.href = link.href;
        }
      },
    },
    signal,
  );

  setupSkyControl(nav, signal);
}

function clockLabel(mins) {
  const value = ((Math.round(mins) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(value / 60)).padStart(2, "0");
  const mm = String(value % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function setupSkyControl(nav, signal) {
  const menu = document.getElementById("sky-menu");
  const pop = menu?.querySelector(".sky-pop");
  const opener = nav.querySelector("[data-sky-open]");
  const slider = menu?.querySelector("[data-sky-slider]");
  const readout = menu?.querySelector("[data-sky-readout]");
  const seg = menu?.querySelector("[data-sky-seg]");
  const segPill = menu?.querySelector("[data-seg-pill]");
  if (!menu || !pop || !opener || !slider || !seg) return;

  const modeButtons = [...seg.querySelectorAll("[data-sky-mode]")];
  const segLens = segPill
    ? mountLensBar(
        seg,
        {
          items: modeButtons,
          pill: segPill,
          activeIndex: 0,
          hoverPreview: false,
          growX: 16,
          growY: 10,
          onSelect: (btn) => {
            if (btn?.dataset.skyMode) {
              window.__sky?.setMode(btn.dataset.skyMode);
              sync();
            }
          },
        },
        signal,
      )
    : null;

  const rangeWrap = slider.closest(".sky-range");
  if (rangeWrap) mountLensSlider(rangeWrap, signal);
  const narrow = () => window.matchMedia("(max-width: 720px)").matches;
  const place = () => {
    menu.classList.toggle("is-sheet", narrow());
    if (narrow()) {
      pop.style.left = "";
      pop.style.top = "";
      return;
    }
    const box = opener.getBoundingClientRect();
    const width = Math.min(pop.offsetWidth || 420, window.innerWidth - 24);
    const left = Math.min(window.innerWidth - width - 12, Math.max(12, box.right - width));
    let top = box.bottom + 10;
    const height = pop.offsetHeight || 220;
    if (top + height > window.innerHeight - 12) top = Math.max(12, box.top - height - 10);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };
  const sync = () => {
    const state = window.__sky?.state?.() || { mode: "auto", minutes: 724 };
    menu.querySelectorAll("[data-sky-mode]").forEach((button) => {
      button.setAttribute("aria-checked", button.dataset.skyMode === state.mode ? "true" : "false");
    });
    if (document.activeElement !== slider) {
      slider.value = String(state.minutes);
    }
    const max = Number(slider.max) || 1439;
    slider.parentElement?.style.setProperty("--p", String(Number(slider.value) / max));
    slider.setAttribute("aria-valuenow", String(state.minutes));
    const info = window.__SKY_ENGINE__?.chrome?.(state.minutes);
    const label = info ? `${info.clock} · ${info.period}` : clockLabel(state.minutes);
    if (readout && readout.textContent !== label) readout.textContent = label;
    slider.setAttribute("aria-valuetext", label);
    if (state.mode !== menu.dataset.mode) {
      menu.dataset.mode = state.mode;
      const activeIdx = modeButtons.findIndex((b) => b.dataset.skyMode === state.mode);
      if (activeIdx >= 0) segLens?.select(activeIdx, menu.hidden);
    }
  };
  sync();
  window.addEventListener("skychange", () => {
    if (!menu.hidden) sync();
  }, { signal });
  const close = (focus) => {
    if (menu.hidden) return;
    menu.classList.remove("is-open");
    window.setTimeout(() => {
      menu.hidden = true;
    }, reduced() ? 0 : 280);
    opener.setAttribute("aria-expanded", "false");
    if (focus) opener.focus();
  };
  opener.addEventListener("click", () => {
    if (!menu.hidden) {
      close(true);
      return;
    }
    menu.hidden = false;
    opener.setAttribute("aria-expanded", "true");
    place();
    segLens?.refresh();
    const state = window.__sky?.state?.() || { mode: "auto" };
    const activeIdx = modeButtons.findIndex((b) => b.dataset.skyMode === state.mode);
    if (activeIdx >= 0) segLens?.select(activeIdx, true);
    requestAnimationFrame(() => menu.classList.add("is-open"));
    sync();
    menu.querySelector("[aria-checked='true']")?.focus();
  }, { signal });
  menu.querySelectorAll("[data-sky-dismiss]").forEach((button) => {
    button.addEventListener("click", () => close(true), { signal });
  });
  menu.querySelectorAll("[data-sky-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      window.__sky?.setMode(button.dataset.skyMode);
      sync();
    }, { signal });
  });
  const band = createSpring(0, 280, 12, (value) => {
    if (narrow()) pop.style.translate = `0 ${value}px`;
  });
  slider.addEventListener("pointerdown", () => {
    slider.classList.add("is-grabbed");
    document.documentElement.classList.add("is-scrubbing");
  }, { signal });
  const releaseSlider = () => {
    slider.classList.remove("is-grabbed");
    document.documentElement.classList.remove("is-scrubbing");
    window.__sky?.flushSave?.();
    const value = Number(slider.value);
    if (value <= 1 || value >= 1438) {
      band.set(value <= 1 ? 7 : -7, true);
      requestAnimationFrame(() => band.set(0));
    }
  };
  slider.addEventListener("pointerup", releaseSlider, { signal });
  slider.addEventListener("pointercancel", releaseSlider, { signal });
  slider.addEventListener("input", () => {
    window.__sky?.setTime(Number(slider.value), true);
  }, { signal });
  window.addEventListener("resize", () => {
    if (!menu.hidden) place();
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }, { signal });

  let drag = null;
  pop.addEventListener("pointerdown", (event) => {
    if (!narrow() || event.button) return;
    if (event.target.closest("input, button")) return;
    const top = pop.getBoundingClientRect().top;
    if (!event.target.closest("[data-sky-grab]") && event.clientY - top > 42) return;
    drag = { y: event.clientY, id: event.pointerId };
  }, { signal });
  pop.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    let dy = event.clientY - drag.y;
    if (dy < 0) dy *= 0.22;
    pop.style.translate = `0 ${dy}px`;
  }, { signal });
  const endDrag = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = event.clientY - drag.y;
    drag = null;
    pop.style.translate = "";
    if (dy > 72) close(true);
  };
  pop.addEventListener("pointerup", endDrag, { signal });
  pop.addEventListener("pointercancel", endDrag, { signal });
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

  const lensBar = indicator
    ? mountLensBar(
        bar,
        {
          items: buttons,
          pill: indicator,
          activeIndex: 0,
          hoverPreview: false,
          growX: 16,
          growY: 10,
          onSelect: (btn) => apply(btn?.dataset.filter || "all"),
        },
        signal,
      )
    : null;

  const apply = (id, instant = false) => {
    buttons.forEach((button) => button.setAttribute("aria-pressed", button.dataset.filter === id ? "true" : "false"));
    const idx = Math.max(0, buttons.findIndex((button) => button.dataset.filter === id));
    lensBar?.select(idx, instant);
    cards.forEach((card) => {
      const show = id === "all" || card.dataset.category === id;
      card.classList.toggle("is-out", !show);
      if (!show) card.setAttribute("hidden", "");
      else card.removeAttribute("hidden");
    });
  };
  buttons.forEach((button) => button.addEventListener("click", () => apply(button.dataset.filter || "all"), { signal }));
  apply("all", true);
}

// 为通用分段控件与滑块（如 /motion 演示页）绑定原版透镜物理
function setupGenericControls(signal) {
  document.querySelectorAll(".seg:not([data-sky-seg])").forEach((seg) => {
    const pill = seg.querySelector("[data-seg-pill]");
    const buttons = [...seg.querySelectorAll("button[role='radio']")];
    if (!pill || !buttons.length) return;
    const initIdx = Math.max(0, buttons.findIndex((b) => b.getAttribute("aria-checked") === "true"));
    const lensBar = mountLensBar(
      seg,
      {
        items: buttons,
        pill,
        activeIndex: initIdx,
        hoverPreview: false,
        growX: 18,
        growY: 12,
        onSelect: (btn, idx) => activate(idx, btn),
      },
      signal,
    );
    const activate = (idx, btn) => {
      buttons.forEach((b, i) => b.setAttribute("aria-checked", i === idx ? "true" : "false"));
      lensBar.select(idx, false);
      if (btn?.dataset.demoMins) {
        window.__sky?.setTime(Number(btn.dataset.demoMins), false);
      }
    };
    buttons.forEach((btn, idx) => {
      btn.addEventListener("click", () => activate(idx, btn), { signal });
    });
  });

  document.querySelectorAll("[data-lens-slider]").forEach((wrap) => {
    mountLensSlider(wrap, signal);
  });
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
  if (pagefind || (!import.meta.env?.DEV && fallback)) return;
  if (!import.meta.env?.DEV) {
    try {
      const pfEntry = ["/pagefind", "pagefind.js"].join("/");
      const mod = await import(/* @vite-ignore */ pfEntry);
      pagefind = mod;
      if (typeof pagefind.init === "function") await pagefind.init();
      return;
    } catch {
      /* 开发服务器没有 Pagefind 索引时走 JSON。 */
    }
  }
  const response = await fetch(`/search-index.json${import.meta.env?.DEV ? `?_=${Date.now()}` : ""}`);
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

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function highlight(text, query) {
  const q = query.trim();
  if (!q) return escapeHtml(text);
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0) return escapeHtml(text);
  return `${escapeHtml(text.slice(0, at))}<mark>${escapeHtml(text.slice(at, at + q.length))}</mark>${escapeHtml(text.slice(at + q.length))}`;
}

function aroundMatch(text, query) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const q = query.trim();
  const at = q ? clean.toLowerCase().indexOf(q.toLowerCase()) : 0;
  if (at < 0) return clean.slice(0, 72);
  let start = Math.max(0, at - 16);
  while (start > 0 && /[A-Za-z0-9]/.test(clean[start]) && /[A-Za-z0-9]/.test(clean[start - 1])) start -= 1;
  let end = Math.min(clean.length, at + q.length + 36);
  while (end < clean.length && /[A-Za-z0-9]/.test(clean[end - 1]) && /[A-Za-z0-9]/.test(clean[end])) end += 1;
  let out = clean.slice(start, end).trim();
  if (start > 0) out = `…${out}`;
  if (end < clean.length) out = `${out}…`;
  return out;
}

const SUGGESTIONS = ["Agent", "笔记", "时间线"];

function setupSearch(signal) {
  const root = document.getElementById("search-root");
  const panel = document.getElementById("search-dialog");
  const input = panel?.querySelector("input");
  const list = document.getElementById("search-results");
  const form = panel?.querySelector("form");
  const clear = panel?.querySelector("[data-search-clear]");
  if (!root || !panel || !input || !list) return;
  let rows = [];
  let active = 0;
  let timer = 0;
  let trigger = null;
  let drag = null;

  const sheet = () => window.matchMedia("(max-width: 720px)").matches;

  const backdrop = root.querySelector(".search-backdrop");
  let savedPad = "";
  let locked = false;

  // 参照 glisse modal.ts：锁滚动时精确补偿滚动条槽位宽度，防止页面跳动及右侧漏出天色条
  const lock = (on) => {
    const html = document.documentElement;
    if (on && !locked) {
      locked = true;
      savedPad = html.style.paddingRight;
      const gutter = Math.max(0, window.innerWidth - html.clientWidth);
      if (gutter > 0) {
        const cur = parseFloat(getComputedStyle(html).paddingRight) || 0;
        html.style.paddingRight = `${cur + gutter}px`;
      }
      html.classList.add("search-lock");
    } else if (!on && locked) {
      locked = false;
      html.classList.remove("search-lock");
      html.style.paddingRight = savedPad;
    }
  };

  const focusables = () => [...panel.querySelectorAll("button, input, a[href]")].filter((el) => !el.hidden && !el.disabled);

  let leaving = false;
  // 参照 glisse dialog.tsx：打开 [520, 42] 膨胀浮现，关闭 [900, 60] 敏捷收束
  const dialogSpring = createSpring(
    0,
    520,
    42,
    (val) => {
      const t = Math.min(1, Math.max(0, val));
      panel.style.opacity = String(Math.min(1, t / 0.6));
      panel.style.scale = val === 1 ? "1" : `${(0.92 + 0.08 * val).toFixed(4)}`;
      if (backdrop) backdrop.style.opacity = String(t);
      if (leaving && val < 0.02 && !root.hidden) {
        leaving = false;
        dialogSpring.stop();
        root.hidden = true;
        lock(false);
        input.value = "";
        rows = [];
        list.innerHTML = "";
        trigger?.focus();
      }
    },
    1e-4,
  );

  const close = () => {
    if (root.hidden || leaving) return;
    root.classList.remove("is-open");
    if (reduced()) {
      leaving = false;
      dialogSpring.set(0, true);
      root.hidden = true;
      lock(false);
      input.value = "";
      rows = [];
      list.innerHTML = "";
      trigger?.focus();
      return;
    }
    leaving = true;
    dialogSpring.tune(900, 60);
    dialogSpring.set(0);
  };

  const render = () => {
    const query = input.value.trim();
    if (clear) clear.hidden = !query;
    list.innerHTML = "";
    if (!query) {
      const empty = document.createElement("div");
      empty.className = "search-suggest";
      empty.innerHTML = `<p>试试这些</p>`;
      const row = document.createElement("div");
      row.className = "search-chips";
      SUGGESTIONS.forEach((word) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = word;
        button.addEventListener("click", async () => {
          input.value = word;
          input.focus();
          rows = await runQuery(word);
          active = 0;
          render();
        });
        row.append(button);
      });
      empty.append(row);
      list.append(empty);
      return;
    }
    if (!rows.length) {
      const none = document.createElement("div");
      none.className = "search-none";
      none.innerHTML = `<p>没有找到「${escapeHtml(query)}」</p><p>换一个词，或者试试笔记、Agent。</p>`;
      list.append(none);
      return;
    }
    const groups = new Map();
    rows.forEach((row, index) => {
      const kind = row.kind || "页面";
      if (!groups.has(kind)) groups.set(kind, []);
      groups.get(kind).push({ ...row, index });
    });
    groups.forEach((items, kind) => {
      const group = document.createElement("section");
      group.className = "search-group";
      const label = document.createElement("h3");
      label.textContent = kind;
      group.append(label);
      items.forEach((row) => {
        const link = document.createElement("a");
        link.href = row.url;
        link.className = "search-hit";
        link.setAttribute("role", "option");
        link.setAttribute("aria-selected", row.index === active ? "true" : "false");
        link.dataset.index = String(row.index);
        const title = document.createElement("strong");
        title.innerHTML = highlight(row.title, query);
        const text = document.createElement("p");
        text.innerHTML = highlight(aroundMatch(excerptText(row.excerpt), query), query);
        link.append(title, text);
        link.addEventListener("mouseenter", () => {
          active = row.index;
          list.querySelectorAll("[aria-selected='true']").forEach((el) => el.setAttribute("aria-selected", "false"));
          link.setAttribute("aria-selected", "true");
        });
        group.append(link);
      });
      list.append(group);
    });
  };

  const search = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(async () => {
      rows = await runQuery(input.value);
      active = 0;
      render();
    }, 70);
  };

  const open = (from) => {
    if (!root.hidden && !leaving) return;
    leaving = false;
    trigger = from || document.activeElement;
    root.hidden = false;
    lock(true);
    ensureSearch();
    input.value = "";
    rows = [];
    if (clear) clear.hidden = true;
    render();
    const box = trigger?.getBoundingClientRect?.();
    if (box && !sheet()) {
      panel.style.transformOrigin = `${box.left + box.width / 2}px ${Math.max(12, box.bottom)}px`;
    } else {
      panel.style.transformOrigin = "50% 100%";
    }
    root.classList.add("is-open");
    dialogSpring.set(0, true);
    dialogSpring.tune(520, 42);
    dialogSpring.set(1, reduced());
    input.focus();
  };

  document.querySelectorAll("[data-search-open]").forEach((button) => {
    button.addEventListener("click", () => open(button), { signal });
  });
  root.querySelectorAll("[data-search-dismiss]").forEach((button) => {
    button.addEventListener("click", close, { signal });
  });
  clear?.addEventListener("click", () => {
    input.value = "";
    rows = [];
    render();
    input.focus();
  }, { signal });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (!root.hidden) close();
      else open(document.querySelector("[data-search-open]"));
      return;
    }
    if (root.hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === "Tab") {
      const nodes = focusables();
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }, { capture: true, signal });
  input.addEventListener("input", search, { signal });
  input.addEventListener("keydown", (event) => {
    if (event.isComposing || !rows.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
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

  const grab = panel.querySelector("[data-search-grab]");
  const startDrag = (event) => {
    if (!sheet() || event.button) return;
    if (event.target.closest("input, a, button")) return;
    const top = panel.getBoundingClientRect().top;
    if (event.target !== grab && event.clientY - top > 48) return;
    drag = { y: event.clientY, id: event.pointerId };
    panel.setPointerCapture?.(event.pointerId);
  };
  panel.addEventListener("pointerdown", startDrag, { signal });
  panel.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    let dy = event.clientY - drag.y;
    if (dy < 0) dy *= 0.22;
    panel.style.translate = `0 ${dy}px`;
  }, { signal });
  const endDrag = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = Math.max(0, event.clientY - drag.y);
    drag = null;
    panel.style.translate = "";
    if (dy > 72) close();
  };
  panel.addEventListener("pointerup", endDrag, { signal });
  panel.addEventListener("pointercancel", endDrag, { signal });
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

function setupPress(signal) {
  document.querySelectorAll(".nav, .search-panel, .sky-pop, .feature-video").forEach((el) => trackLight(el, signal));
  // 为独立交互玻璃控件绑定 glisse 原版按压生长与拖拽拉伸物理（导航/分段/筛选由 mountLensBar 驱动透镜）
  const pressTargets = document.querySelectorAll(
    ".btn, .nav-search, .icon-btn, .pill, .tag-cloud a, .companion-stage, .copy, .copy-link, .search-close, .search-clear, .video-close, .play",
  );
  pressTargets.forEach((el) => bindPress(el, signal));
}

let unglass = () => {};
let stopUi = () => {};
function bootUi() {
  stopUi();
  const controller = new AbortController();
  stopUi = () => controller.abort();
  const { signal } = controller;
  setupNav(signal);
  setupProgress(signal);
  setupToc(signal);
  setupCopy(signal);
  setupFilters(signal);
  setupGenericControls(signal);
  setupVideo(signal);
  setupUnfurl(signal);
  setupSearch(signal);
  setupGiscus(signal);
  setupPress(signal);
  mountCelestial(signal);
  mountCompanion(signal);
  mountBgmPlayer();
  unglass();
  unglass = mountGlass(document);
}

bootUi();
document.addEventListener("astro:page-load", bootUi);
