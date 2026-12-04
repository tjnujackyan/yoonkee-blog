// 常驻液态玻璃灵动胶囊音乐播放器（跨页 transition:persist 不断连 + 4秒自动轻收圆珠 + 300ms 音量渐变 + 视频自动避让）

import { bindPress, mountLensSlider } from "./controls.js";
import { trackLight } from "./glass.js";

const PREF_KEY = "yoonkee.bgm.prefs";

// 无自定义封面时，按曲名确定性生成温润莫兰迪天光渐变封面
const COVER_GRADIENTS = [
  "linear-gradient(135deg, #8ec5fc 0%, #e0c3fc 100%)",
  "linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 55%, #fbc2eb 100%)",
  "linear-gradient(135deg, #f6d365 0%, #fda085 100%)",
  "linear-gradient(135deg, #84fab0 0%, #8fd3f4 100%)",
  "linear-gradient(135deg, #a18cd1 0%, #fbc2eb 100%)",
];

function coverCssFor(track, idx = 0) {
  if (track?.cover?.trim()) {
    return `url("${track.cover.trim().replace(/"/g, "%22")}")`;
  }
  const seed = [...String(track?.title || idx)].reduce((s, c) => s + c.charCodeAt(0), 0);
  return COVER_GRADIENTS[seed % COVER_GRADIENTS.length];
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "00:00";
  const total = Math.floor(sec);
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export function mountBgmPlayer() {
  const root = document.querySelector("[data-bgm-root]");
  if (!root || root.dataset.bgmBooted === "1") return;
  root.dataset.bgmBooted = "1";

  let tracks = [];
  try {
    tracks = JSON.parse(document.getElementById("bgm-tracks-seed")?.textContent || "[]");
  } catch {}
  if (!Array.isArray(tracks) || !tracks.length) {
    root.hidden = true;
    return;
  }

  const controller = new AbortController();
  const { signal } = controller;

  const audio = root.querySelector("[data-bgm-audio]");
  const backdrop = root.querySelector("[data-bgm-dismiss]");
  const pop = root.querySelector("[data-bgm-pop]");
  const pill = root.querySelector("[data-bgm-pill]");
  const pillMain = root.querySelector("[data-bgm-pill-main]");
  const pillToggle = root.querySelector("[data-bgm-pill-toggle]");
  const pillArt = root.querySelector("[data-bgm-pill-art]");
  const pillTitle = root.querySelector("[data-bgm-pill-title]");

  const popArt = root.querySelector("[data-bgm-pop-art]");
  const popTitle = root.querySelector("[data-bgm-pop-title]");
  const popArtist = root.querySelector("[data-bgm-pop-artist]");
  const modeBtn = root.querySelector("[data-bgm-mode]");
  const modeIcon = root.querySelector("[data-mode-icon]");
  const seekWrap = root.querySelector("[data-bgm-seek-wrap]");
  const seekInput = root.querySelector("[data-bgm-seek]");
  const curEl = root.querySelector("[data-bgm-cur]");
  const durEl = root.querySelector("[data-bgm-dur]");
  const prevBtn = root.querySelector("[data-bgm-prev]");
  const toggleBtn = root.querySelector("[data-bgm-toggle]");
  const nextBtn = root.querySelector("[data-bgm-next]");
  const muteBtn = root.querySelector("[data-bgm-mute]");
  const volInput = root.querySelector("[data-bgm-vol]");
  const listEl = root.querySelector("[data-bgm-list]");

  // 读取本地记忆的曲目索引、音量与循环模式（绝不强制自动出声）
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch {}

  const state = {
    idx: Math.min(Math.max(0, Number(saved.idx) || 0), tracks.length - 1),
    volume: typeof saved.volume === "number" ? Math.min(1, Math.max(0.05, saved.volume)) : 0.65,
    muted: false,
    mode: ["list", "one", "shuffle"].includes(saved.mode) ? saved.mode : "list",
    playing: false,
    open: false,
    hovering: false,
    scrubbing: false,
    pausedByVideo: false,
    collapseTimer: 0,
    fadeRaf: 0,
  };

  function savePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ idx: state.idx, volume: state.volume, mode: state.mode }));
    } catch {}
  }

  // 挂载液态玻璃光照与凸透镜进度条
  trackLight(pill, signal);
  trackLight(pop, signal);
  bindPress(pillToggle, signal);
  bindPress(toggleBtn, signal);
  if (seekWrap) mountLensSlider(seekWrap, signal);

  // ──── 4 秒无操作自动轻收为灵动圆珠（compact）控制 ────
  function setPillExpanded() {
    window.clearTimeout(state.collapseTimer);
    root.dataset.state = "expanded";
  }

  function scheduleCompact(delayMs = 4000) {
    window.clearTimeout(state.collapseTimer);
    if (!state.playing && !root.dataset.hasStarted) {
      root.dataset.state = "idle";
      return;
    }
    if (state.open || state.hovering) return;
    state.collapseTimer = window.setTimeout(() => {
      if (!state.open && !state.hovering) {
        root.dataset.state = state.playing ? "compact" : "idle";
      }
    }, delayMs);
  }

  // ──── 300ms 柔和音量淡入淡出 ────
  function fadeAudioTo(targetVol, durationMs = 280, onDone) {
    cancelAnimationFrame(state.fadeRaf);
    const startVol = audio.volume;
    const diff = targetVol - startVol;
    if (Math.abs(diff) < 0.01 || durationMs <= 0) {
      audio.volume = Math.max(0, Math.min(1, targetVol));
      onDone?.();
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 2);
      audio.volume = Math.max(0, Math.min(1, startVol + diff * eased));
      if (p < 1) {
        state.fadeRaf = requestAnimationFrame(step);
      } else {
        onDone?.();
      }
    };
    state.fadeRaf = requestAnimationFrame(step);
  }

  function syncMediaSession() {
    if (!("mediaSession" in navigator)) return;
    const t = tracks[state.idx];
    if (!t) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.title || "背景音乐",
        artist: t.artist || "",
        artwork: t.cover ? [{ src: t.cover, sizes: "512x512" }] : [],
      });
      navigator.mediaSession.setActionHandler("play", () => playCurrent());
      navigator.mediaSession.setActionHandler("pause", () => pauseCurrent());
      navigator.mediaSession.setActionHandler("previoustrack", () => switchTrack(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => switchTrack(1));
    } catch {}
  }

  function renderTrackList() {
    listEl.innerHTML = tracks
      .map(
        (t, i) => `<li>
          <button type="button" class="bgm-track-btn${i === state.idx ? " is-current" : ""}" data-pick-track="${i}">
            <span class="bgm-track-title">${esc(t.title || `曲目 ${i + 1}`)}</span>
            ${t.artist ? `<span class="bgm-track-artist">${esc(t.artist)}</span>` : ""}
          </button>
        </li>`,
      )
      .join("");
  }

  function applyTrackMeta(loadSrc = false) {
    const t = tracks[state.idx];
    if (!t) return;
    const bg = coverCssFor(t, state.idx);
    pillArt.style.backgroundImage = bg;
    popArt.style.backgroundImage = bg;
    pillTitle.textContent = t.title || "背景音乐";
    popTitle.textContent = t.title || "未命名曲目";
    popArtist.textContent = t.artist || "纯音乐";
    if (loadSrc) {
      const targetUrl = new URL(t.src, location.origin).href;
      if (audio.src !== targetUrl) {
        audio.src = t.src;
        root.style.setProperty("--bgm-p", "0");
        seekWrap?.style.setProperty("--p", "0");
        if (seekInput) seekInput.value = "0";
        curEl.textContent = "00:00";
        durEl.textContent = "00:00";
      }
    }
    renderTrackList();
    syncMediaSession();
  }

  function syncModeUi() {
    const labels = { list: "列表循环", one: "单曲循环", shuffle: "随机播放" };
    modeBtn.title = labels[state.mode];
    if (state.mode === "one") {
      modeIcon.innerHTML = `<polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path><text x="12" y="14.5" text-anchor="middle" font-size="7.5" fill="currentColor" stroke="none" font-weight="800">1</text>`;
    } else if (state.mode === "shuffle") {
      modeIcon.innerHTML = `<polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line>`;
    } else {
      modeIcon.innerHTML = `<polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path>`;
    }
  }

  async function playCurrent() {
    state.pausedByVideo = false;
    applyTrackMeta(true);
    root.dataset.hasStarted = "1";
    audio.muted = state.muted;
    audio.volume = 0.01;
    try {
      await audio.play();
      state.playing = true;
      root.classList.add("is-playing");
      setPillExpanded();
      fadeAudioTo(state.muted ? 0 : state.volume, 300);
      scheduleCompact(4000);
    } catch {
      state.playing = false;
      root.classList.remove("is-playing");
    }
  }

  function pauseCurrent(byVideo = false) {
    state.pausedByVideo = byVideo;
    state.playing = false;
    root.classList.remove("is-playing");
    fadeAudioTo(0, 240, () => {
      audio.pause();
      if (!state.open && !state.hovering) {
        scheduleCompact(byVideo ? 800 : 2200);
      }
    });
  }

  function togglePlay() {
    if (state.playing) pauseCurrent(false);
    else playCurrent();
  }

  function switchTrack(delta, explicitIdx = null) {
    let next = explicitIdx;
    if (next === null) {
      if (state.mode === "shuffle" && tracks.length > 1) {
        do { next = Math.floor(Math.random() * tracks.length); } while (next === state.idx);
      } else {
        next = (state.idx + delta + tracks.length) % tracks.length;
      }
    }
    state.idx = next;
    savePrefs();
    if (state.playing) {
      fadeAudioTo(0, 160, () => {
        applyTrackMeta(true);
        playCurrent();
      });
    } else {
      applyTrackMeta(true);
      playCurrent();
    }
  }

  // ──── 浮层开关逻辑 ────
  function openPopover() {
    if (state.open) return;
    state.open = true;
    backdrop.hidden = false;
    pop.hidden = false;
    pillMain.setAttribute("aria-expanded", "true");
    setPillExpanded();
    requestAnimationFrame(() => root.classList.add("is-open"));
  }

  function closePopover() {
    if (!state.open) return;
    state.open = false;
    root.classList.remove("is-open");
    pillMain.setAttribute("aria-expanded", "false");
    window.setTimeout(() => {
      if (!state.open) {
        backdrop.hidden = true;
        pop.hidden = true;
      }
    }, 260);
    scheduleCompact(state.playing ? 3200 : 800);
  }

  // ──── 胶囊点击与悬停三态交互 ────
  pillMain.addEventListener("click", () => {
    // 1. 从未播放待机态 -> 点击直接柔和起播并展开胶囊 4 秒
    if (!state.playing && !root.dataset.hasStarted) {
      playCurrent();
      return;
    }
    // 2. 触屏在圆珠收起态轻触 -> 先展开胶囊看清歌名，4 秒后自动收回；再点则打开浮层
    if (root.dataset.state === "compact" && !state.open) {
      setPillExpanded();
      scheduleCompact(4000);
      return;
    }
    // 3. 已处于展开胶囊态 -> 切换完整歌单控制浮层
    if (state.open) closePopover();
    else openPopover();
  }, { signal });

  pillToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePlay();
  }, { signal });

  pill.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse") return;
    state.hovering = true;
    if (state.playing || root.dataset.hasStarted) {
      setPillExpanded();
    }
  }, { signal });

  pill.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    state.hovering = false;
    scheduleCompact(2400);
  }, { signal });

  backdrop.addEventListener("click", closePopover, { signal });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.open) closePopover();
  }, { signal });

  // 手机端浮层下拉手势收起
  let sheetDrag = null;
  pop.addEventListener("pointerdown", (ev) => {
    if (window.innerWidth > 720 || ev.button) return;
    if (ev.target.closest("input, button, ol")) return;
    sheetDrag = { y: ev.clientY, id: ev.pointerId };
  }, { signal });
  pop.addEventListener("pointermove", (ev) => {
    if (!sheetDrag || ev.pointerId !== sheetDrag.id) return;
    const dy = Math.max(0, ev.clientY - sheetDrag.y);
    pop.style.translate = `0 ${dy}px`;
  }, { signal });
  const endSheetDrag = (ev) => {
    if (!sheetDrag || ev.pointerId !== sheetDrag.id) return;
    const dy = ev.clientY - sheetDrag.y;
    sheetDrag = null;
    pop.style.translate = "";
    if (dy > 64) closePopover();
  };
  pop.addEventListener("pointerup", endSheetDrag, { signal });
  pop.addEventListener("pointercancel", endSheetDrag, { signal });

  // ──── 音频进度、切歌与音量事件 ────
  audio.addEventListener("loadedmetadata", () => {
    durEl.textContent = fmtTime(audio.duration);
  }, { signal });

  audio.addEventListener("timeupdate", () => {
    if (state.scrubbing) return;
    const dur = audio.duration || 0;
    const cur = audio.currentTime || 0;
    const p = dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;
    root.style.setProperty("--bgm-p", p.toFixed(4));
    seekWrap?.style.setProperty("--p", p.toFixed(4));
    if (seekInput) seekInput.value = String(Math.round(p * 1000));
    curEl.textContent = fmtTime(cur);
    if (dur > 0) durEl.textContent = fmtTime(dur);
  }, { signal });

  audio.addEventListener("ended", () => {
    if (state.mode === "one" || tracks.length === 1) {
      audio.currentTime = 0;
      playCurrent();
    } else {
      switchTrack(1);
    }
  }, { signal });

  seekInput?.addEventListener("pointerdown", () => { state.scrubbing = true; }, { signal });
  const finishScrub = () => {
    if (!state.scrubbing) return;
    state.scrubbing = false;
    const dur = audio.duration || 0;
    if (dur > 0) audio.currentTime = (Number(seekInput.value) / 1000) * dur;
  };
  seekInput?.addEventListener("pointerup", finishScrub, { signal });
  seekInput?.addEventListener("change", finishScrub, { signal });
  seekInput?.addEventListener("input", () => {
    const dur = audio.duration || 0;
    const p = Number(seekInput.value) / 1000;
    root.style.setProperty("--bgm-p", p.toFixed(4));
    if (dur > 0) curEl.textContent = fmtTime(p * dur);
  }, { signal });

  toggleBtn.addEventListener("click", togglePlay, { signal });
  prevBtn.addEventListener("click", () => switchTrack(-1), { signal });
  nextBtn.addEventListener("click", () => switchTrack(1), { signal });

  modeBtn.addEventListener("click", () => {
    const order = ["list", "one", "shuffle"];
    state.mode = order[(order.indexOf(state.mode) + 1) % order.length];
    syncModeUi();
    savePrefs();
  }, { signal });

  volInput.value = String(Math.round(state.volume * 100));
  volInput.addEventListener("input", () => {
    state.volume = Number(volInput.value) / 100;
    state.muted = state.volume === 0;
    audio.muted = state.muted;
    audio.volume = state.volume;
    root.classList.toggle("is-muted", state.muted);
    savePrefs();
  }, { signal });

  muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    root.classList.toggle("is-muted", state.muted);
  }, { signal });

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick-track]");
    if (!btn) return;
    const idx = Number(btn.dataset.pickTrack);
    if (idx === state.idx) togglePlay();
    else switchTrack(0, idx);
  }, { signal });

  // ──── 全站视频播放自动礼貌避让（项目演示视频 & 推文卡片视频） ────
  const hasActiveAudibleVideo = () =>
    [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended && !v.muted);

  document.addEventListener("play", (e) => {
    if (e.target instanceof HTMLVideoElement && !e.target.muted && state.playing) {
      pauseCurrent(true);
    }
  }, { capture: true, signal });

  const tryResumeAfterVideo = () => {
    if (state.pausedByVideo && !hasActiveAudibleVideo()) {
      playCurrent();
    }
  };
  document.addEventListener("pause", (e) => {
    if (e.target instanceof HTMLVideoElement) window.setTimeout(tryResumeAfterVideo, 150);
  }, { capture: true, signal });
  document.addEventListener("ended", (e) => {
    if (e.target instanceof HTMLVideoElement) window.setTimeout(tryResumeAfterVideo, 150);
  }, { capture: true, signal });
  document.addEventListener("astro:after-swap", tryResumeAfterVideo, { signal });

  // 初始化元数据与列表显示
  syncModeUi();
  applyTrackMeta(true);
}
