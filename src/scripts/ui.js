import { createSpring, springPresets } from "./spring.js";
import { mountGlass, trackLight } from "./glass.js";
import { mountCelestial, mountCompanion } from "./celestial.js";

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
  const place = springIndicator(pill, group);
  place(current, true);
  window.addEventListener("load", () => place(current, true), { signal });
  links.forEach((link) => link.addEventListener("mouseenter", () => place(link), { signal }));
  group.addEventListener("mouseleave", () => place(current), { signal });
  window.addEventListener("resize", () => place(current, true), { signal });

  setupSkyControl(nav, signal);
}

function clockLabel(mins) {
  const value = ((Math.round(mins) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(value / 60)).padStart(2, "0");
  const mm = String(value % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

function springIndicator(pill, container) {
  let width = 0;
  const x = createSpring(0, 170, 16, (value, velocity) => {
    pill.style.translate = `${value}px 0`;
    const stretch = Math.min(22, Math.abs(velocity || 0) * 0.045);
    pill.style.width = `${Math.max(0, width + stretch)}px`;
  });
  return (link, instant) => {
    if (!link) {
      pill.hidden = true;
      return;
    }
    pill.hidden = false;
    const box = link.getBoundingClientRect();
    const parent = container.getBoundingClientRect();
    const border = parseFloat(getComputedStyle(container).borderLeftWidth) || 0;
    width = box.width;
    x.set(box.left - parent.left - border, instant);
    if (instant) pill.style.width = `${width}px`;
  };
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
  const placeSeg = segPill ? springIndicator(segPill, seg) : () => {};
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
      const active = menu.querySelector(`[data-sky-mode="${state.mode}"]`);
      if (active) placeSeg(active, false);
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

  const lock = (on) => {
    document.documentElement.classList.toggle("search-lock", on);
  };

  const focusables = () => [...panel.querySelectorAll("button, input, a[href]")].filter((el) => !el.hidden && !el.disabled);

  const close = () => {
    if (root.hidden) return;
    root.classList.remove("is-open");
    lock(false);
    const finish = () => {
      root.hidden = true;
      input.value = "";
      rows = [];
      list.innerHTML = "";
      trigger?.focus();
    };
    if (reduced()) finish();
    else window.setTimeout(finish, 220);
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
        button.addEventListener("click", () => {
          input.value = word;
          search();
          input.focus();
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
    if (!root.hidden) return;
    trigger = from || document.activeElement;
    root.hidden = false;
    lock(true);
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
    requestAnimationFrame(() => root.classList.add("is-open"));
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

const presses = new WeakMap();

function presetFor(el) {
  const name = el.dataset.spring
    || (el.matches(".companion-stage") ? "bouncy" : el.matches(".btn-primary, .seg button, .nav-links a") ? "snappy" : "default");
  return springPresets[name] || springPresets.default;
}

function setupPress(signal) {
  document.querySelectorAll(".nav, .search-panel, .sky-pop, .feature-video").forEach((el) => trackLight(el, signal));
  let held = null;
  const springFor = (el) => {
    let spring = presses.get(el);
    if (!spring) {
      spring = createSpring(1, ...presetFor(el).up, (value) => {
        el.style.scale = value.toFixed(4);
        el.style.filter = `brightness(${(1 + (1 - value) * 1.15).toFixed(3)})`;
      });
      presses.set(el, spring);
    }
    return spring;
  };
  const release = () => {
    if (!held) return;
    const { el, preset } = held;
    held = null;
    const spring = presses.get(el);
    if (!spring) return;
    spring.tune(...preset.up);
    spring.set(1);
  };
  document.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    const el = event.target.closest("button, a.btn, .nav-links a, .filters button, .pill, .search-hit, .toc a, .tag-cloud a, .companion-stage, .project-card a");
    if (!el || el.closest(".search-backdrop, .sky-backdrop, .sky-grab, input")) return;
    if (el.matches(":disabled")) return;
    const preset = presetFor(el);
    const spring = springFor(el);
    spring.tune(...preset.down);
    spring.set(0.965);
    held = { el, preset };
  }, { signal });
  document.addEventListener("pointerup", release, { signal });
  document.addEventListener("pointercancel", release, { signal });
}

let unglass = () => {};
let stopUi = () => {};
function bootUi() {
  stopUi();
  const controller = new AbortController();
  stopUi = () => controller.abort();
  const { signal } = controller;
  let scrollTimer = 0;
  window.addEventListener("scroll", () => {
    document.documentElement.classList.add("is-scrolling");
    window.clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => document.documentElement.classList.remove("is-scrolling"), 140);
  }, { passive: true, signal });
  setupNav(signal);
  setupProgress(signal);
  setupToc(signal);
  setupCopy(signal);
  setupFilters(signal);
  setupVideo(signal);
  setupSearch(signal);
  setupGiscus(signal);
  setupPress(signal);
  mountCelestial(signal);
  mountCompanion(signal);
  unglass();
  unglass = mountGlass(document);
}

bootUi();
document.addEventListener("astro:page-load", bootUi);
