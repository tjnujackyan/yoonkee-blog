// 常驻液态玻璃双模播放器（本地歌单 + Spotify Web Playback SDK PKCE 双擎驱动 · 跨页不断连 · 视频自动避让）

import { bindPress, mountLensSlider } from "./controls.js";
import { trackLight } from "./glass.js";
import { createBubbleLyricStage, fetchSyncedLyrics } from "./lyrics.js";
import { createSpotifyController, getStoredClientId, setStoredClientId } from "./spotify-sdk.js";

const PREF_KEY = "yoonkee.bgm.prefs";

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
  if (!root) return;
  if (root.dataset.bgmBooted === "1") {
    root._syncFromSeed?.();
    return;
  }
  root.dataset.bgmBooted = "1";

  const readSeed = () => {
    try {
      const raw = JSON.parse(document.getElementById("bgm-tracks-seed")?.textContent || "{}");
      if (Array.isArray(raw)) {
        return { tracks: raw.filter((t) => Boolean(t?.src?.trim())), spotifyClientId: "" };
      }
      const tracks = Array.isArray(raw?.tracks) ? raw.tracks.filter((t) => Boolean(t?.src?.trim())) : [];
      return { tracks, spotifyClientId: String(raw?.spotifyClientId || "").trim() };
    } catch {
      return { tracks: [], spotifyClientId: "" };
    }
  };

  let seed = readSeed();
  let tracks = seed.tracks;
  let siteSpotifyCid = seed.spotifyClientId;

  const controller = new AbortController();
  const { signal } = controller;

  // 使用独立于 <body> DOM 树的常驻 Audio 单例，避免移动端浏览器在跨页交换 <body> 时暂停音频
  const audio = window.__yoonkeeBgmAudio || (window.__yoonkeeBgmAudio = new Audio());
  audio.preload = "metadata";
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
  const lyricToggleBtn = root.querySelector("[data-bgm-lyric-toggle]");
  const lyricStageEl = root.querySelector("[data-bgm-lyric-stage]");
  const modeBtn = root.querySelector("[data-bgm-mode]");
  const modeIcon = root.querySelector("[data-mode-icon]");
  const spSwitchBtn = root.querySelector("[data-bgm-sp-switch]");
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

  // Spotify 面板节点
  const spPane = root.querySelector("[data-bgm-sp-pane]");
  const spGuest = root.querySelector("[data-sp-guest]");
  const spHint = root.querySelector("[data-sp-hint]");
  const spCidInput = root.querySelector("[data-sp-cid-input]");
  const spLoginBtn = root.querySelector("[data-sp-login]");
  const spBackLocalBtn = root.querySelector("[data-sp-back-local]");
  const spAuthed = root.querySelector("[data-sp-authed]");
  const spSearchInput = root.querySelector("[data-sp-search]");
  const spLogoutBtn = root.querySelector("[data-sp-logout]");
  const spStatusEl = root.querySelector("[data-sp-status]");
  const spListEl = root.querySelector("[data-sp-list]");

  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch {}

  const state = {
    engine: tracks.length > 0 ? "local" : "spotify", // 当前面板与控制对应的引擎
    idx: tracks.length ? Math.min(Math.max(0, Number(saved.idx) || 0), tracks.length - 1) : 0,
    volume: typeof saved.volume === "number" ? Math.min(1, Math.max(0.05, saved.volume)) : 0.65,
    muted: false,
    mode: ["list", "one", "shuffle"].includes(saved.mode) ? saved.mode : "list",
    lyricsEnabled: saved.lyrics !== false,
    lyricKey: "",
    lyricReqId: 0,
    lyricTimer: 0,
    playing: false,
    open: false,
    hovering: false,
    scrubbing: false,
    pausedByVideo: false,
    collapseTimer: 0,
    fadeRaf: 0,
    // Spotify 运行时状态
    spTracks: [],
    spCurrentTrack: null,
    spPosMs: 0,
    spDurMs: 0,
    spSyncedAt: 0,
    spTickTimer: 0,
    spSearchTimer: 0,
  };

  function hasUrlAuthParams() {
    const p = new URLSearchParams(location.search);
    return p.has("code") || p.has("sp_start_login") || p.has("error");
  }

  function refreshVisibility() {
    const anyAvailable = tracks.length > 0 || Boolean(siteSpotifyCid) || Boolean(getStoredClientId()) || sp.hasSession() || hasUrlAuthParams();
    root.hidden = !anyAvailable;
    if (spBackLocalBtn) spBackLocalBtn.hidden = tracks.length === 0;
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({ idx: state.idx, volume: state.volume, mode: state.mode, lyrics: state.lyricsEnabled }),
      );
    } catch {}
  }

  // ──── 气泡歌词舞台与毫秒级同步时钟 ────
  const lyricStage = lyricStageEl ? createBubbleLyricStage(lyricStageEl) : null;

  function syncLyricToggleUi() {
    if (!lyricToggleBtn) return;
    lyricToggleBtn.classList.toggle("is-active", state.lyricsEnabled);
    lyricToggleBtn.setAttribute("aria-pressed", state.lyricsEnabled ? "true" : "false");
    lyricStage?.setEnabled(state.lyricsEnabled);
  }

  function currentPlaybackPosMs() {
    if (state.engine === "spotify") {
      if (!state.spCurrentTrack) return 0;
      const extra = state.playing ? performance.now() - state.spSyncedAt : 0;
      return Math.min(state.spDurMs || Infinity, Math.max(0, state.spPosMs + extra));
    }
    return Math.max(0, (audio.currentTime || 0) * 1000);
  }

  function syncLyricClock() {
    window.clearInterval(state.lyricTimer);
    if (state.playing && state.lyricsEnabled) {
      lyricStage?.tick(currentPlaybackPosMs());
      state.lyricTimer = window.setInterval(() => {
        if (!state.playing || !state.lyricsEnabled) return;
        lyricStage?.tick(currentPlaybackPosMs());
      }, 60);
    }
  }

  async function ensureLyricsLoaded(forceReload = false) {
    if (!lyricStage || !state.lyricsEnabled) return;

    let title = "";
    let artist = "";
    let durationSec = 0;

    if (state.engine === "spotify") {
      if (!state.spCurrentTrack) {
        state.lyricKey = "";
        lyricStage.clearAll(false);
        return;
      }
      title = state.spCurrentTrack.title || "";
      artist = state.spCurrentTrack.artist || "";
      durationSec = (state.spDurMs || state.spCurrentTrack.durationMs || 0) / 1000;
    } else {
      const t = tracks[state.idx];
      if (!t) {
        state.lyricKey = "";
        lyricStage.clearAll(false);
        return;
      }
      title = t.title || "";
      artist = t.artist || "";
      durationSec = Number.isFinite(audio.duration) ? audio.duration : 0;
    }

    const key = `${state.engine}:${title}|${artist}`;
    if (!forceReload && key === state.lyricKey && lyricStage.hasLyrics()) return;
    state.lyricKey = key;
    const reqId = ++state.lyricReqId;

    const lines = await fetchSyncedLyrics({ title, artist, durationSec });
    if (reqId !== state.lyricReqId) return;
    lyricStage.setLyrics(lines);
    if (state.playing) {
      lyricStage.tick(currentPlaybackPosMs());
      syncLyricClock();
    }
  }

  trackLight(pill, signal);
  trackLight(pop, signal);
  bindPress(pillToggle, signal);
  bindPress(toggleBtn, signal);
  if (seekWrap) mountLensSlider(seekWrap, signal);

  // ──── 4 秒自动轻收圆珠控制 ────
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

  function updateProgressUi(curSec, durSec) {
    if (state.scrubbing) return;
    const p = durSec > 0 ? Math.min(1, Math.max(0, curSec / durSec)) : 0;
    root.style.setProperty("--bgm-p", p.toFixed(4));
    seekWrap?.style.setProperty("--p", p.toFixed(4));
    if (seekInput) seekInput.value = String(Math.round(p * 1000));
    curEl.textContent = fmtTime(curSec);
    durEl.textContent = fmtTime(durSec);
  }

  function setHeaderMeta(track, fallbackIdx = 0, fallbackArtist = "纯音乐") {
    const bg = coverCssFor(track, fallbackIdx);
    pillArt.style.backgroundImage = bg;
    popArt.style.backgroundImage = bg;
    pillTitle.textContent = track?.title || "播放音乐";
    popTitle.textContent = track?.title || "未选择曲目";
    popArtist.textContent = track?.artist || fallbackArtist;
  }

  // ──── Spotify 控制器接入 ────
  function setSpNotice(msg, isErr = false) {
    if (sp.hasSession()) {
      if (!msg) {
        spStatusEl.hidden = true;
      } else {
        spStatusEl.hidden = false;
        spStatusEl.textContent = msg;
        spStatusEl.classList.toggle("is-err", isErr);
      }
    } else if (spHint) {
      spHint.textContent = msg || "连接 Spotify Premium 账号，即可在站内搜索曲库并跨页续播。";
      spHint.classList.toggle("is-err", isErr);
    }
  }

  function renderSpotifyTrackList() {
    if (!spListEl) return;
    if (!state.spTracks.length) {
      spListEl.innerHTML = `<li style="padding:12px 6px;font-size:12px;color:var(--ink-faint)">输入歌名或歌手即可搜索 Spotify 曲库</li>`;
      return;
    }
    const curUri = state.spCurrentTrack?.uri || "";
    spListEl.innerHTML = state.spTracks
      .map(
        (t, i) => `<li>
          <button type="button" class="bgm-track-btn${t.uri === curUri ? " is-current" : ""}" data-pick-sp="${i}">
            ${t.cover ? `<img class="bgm-sp-thumb" src="${esc(t.cover)}" alt="" loading="lazy" />` : `<span class="bgm-sp-thumb" style="background:${coverCssFor(t, i)}"></span>`}
            <span class="bgm-track-title">${esc(t.title)}</span>
            ${t.artist ? `<span class="bgm-track-artist">${esc(t.artist)}</span>` : ""}
          </button>
        </li>`,
      )
      .join("");
  }

  function syncSpotifyPaneAuthUi() {
    const authed = sp.hasSession();
    spGuest.hidden = authed;
    spAuthed.hidden = !authed;
    if (!authed && spCidInput) {
      spCidInput.hidden = Boolean(siteSpotifyCid);
      if (!siteSpotifyCid && !spCidInput.value) {
        spCidInput.value = getStoredClientId();
      }
    }
  }

  function syncSpotifyTick() {
    window.clearInterval(state.spTickTimer);
    if (state.engine === "spotify" && state.playing) {
      state.spTickTimer = window.setInterval(() => {
        if (state.engine !== "spotify" || !state.playing || state.scrubbing) return;
        const elapsed = performance.now() - state.spSyncedAt;
        const curMs = Math.min(state.spDurMs || 0, state.spPosMs + elapsed);
        updateProgressUi(curMs / 1000, (state.spDurMs || 0) / 1000);
      }, 250);
    }
  }

  const sp = createSpotifyController({
    getClientId: () => siteSpotifyCid,
    initialVolume: state.muted ? 0 : state.volume,
    onStatus: (msg) => {
      if (msg === "Spotify 已就绪") setSpNotice("", false);
      else setSpNotice(msg, false);
    },
    onReady: async () => {
      syncSpotifyPaneAuthUi();
      setSpNotice("", false);
      if (!state.spTracks.length) {
        try {
          const recent = await sp.fetchRecentTracks();
          if (recent.length && !state.spTracks.length) {
            state.spTracks = recent;
            renderSpotifyTrackList();
            if (state.engine === "spotify" && !state.spCurrentTrack) {
              setHeaderMeta(recent[0], 0, recent[0].artist || "Spotify");
            }
          }
        } catch {}
      }
    },
    onState: ({ paused, positionMs, durationMs, track }) => {
      state.spCurrentTrack = track;
      state.spPosMs = positionMs;
      state.spDurMs = durationMs;
      state.spSyncedAt = performance.now();

      if (state.engine !== "spotify" && !paused) {
        // 若通过手机/桌面 Spotify Connect 投射到了当前博客网页，自动切至 Spotify 视图并暂停本地音频
        audio.pause();
        setEngine("spotify", false);
      }

      if (state.engine === "spotify") {
        root.dataset.hasStarted = "1";
        const wasPlaying = state.playing;
        state.playing = !paused;
        root.classList.toggle("is-playing", state.playing);
        if (track) setHeaderMeta(track, 0, track.artist || "Spotify");
        updateProgressUi(positionMs / 1000, durationMs / 1000);
        renderSpotifyTrackList();
        syncSpotifyTick();
        ensureLyricsLoaded(false);
        syncLyricClock();
        if (state.playing && !wasPlaying) {
          setPillExpanded();
          scheduleCompact(4000);
        } else if (!state.playing && wasPlaying) {
          scheduleCompact(2200);
        }
      }
    },
    onError: (msg) => {
      syncSpotifyPaneAuthUi();
      setSpNotice(msg, true);
    },
  });

  // ──── 本地音频控制 ────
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
      if (p < 1) state.fadeRaf = requestAnimationFrame(step);
      else onDone?.();
    };
    state.fadeRaf = requestAnimationFrame(step);
  }

  function syncMediaSession() {
    if (!("mediaSession" in navigator) || state.engine !== "local") return;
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

  function renderLocalTrackList() {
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

  function applyLocalTrackMeta(loadSrc = false) {
    const t = tracks[state.idx];
    if (!t) return;
    if (state.engine === "local") {
      setHeaderMeta(t, state.idx, "本地歌单");
    }
    if (loadSrc) {
      const targetUrl = new URL(t.src, location.origin).href;
      if (audio.src !== targetUrl) {
        audio.src = t.src;
        if (state.engine === "local") updateProgressUi(0, 0);
      }
    }
    renderLocalTrackList();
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

  // ──── 引擎切换（local <-> spotify） ────
  function setEngine(nextEngine, pauseOther = true) {
    if (nextEngine === "local" && !tracks.length) return;
    state.engine = nextEngine;
    root.dataset.engine = nextEngine;
    spSwitchBtn.title = nextEngine === "spotify" ? (tracks.length ? "切回本地歌单" : "Spotify 播放器") : "切换至 Spotify 播放器";

    if (nextEngine === "spotify") {
      if (pauseOther && !audio.paused) {
        fadeAudioTo(0, 180, () => audio.pause());
      }
      listEl.hidden = true;
      spPane.hidden = false;
      syncSpotifyPaneAuthUi();
      renderSpotifyTrackList();

      if (state.spCurrentTrack) {
        setHeaderMeta(state.spCurrentTrack, 0, state.spCurrentTrack.artist || "Spotify");
        updateProgressUi(state.spPosMs / 1000, state.spDurMs / 1000);
      } else {
        state.playing = false;
        root.classList.remove("is-playing");
        setHeaderMeta({ title: "Spotify", artist: sp.hasSession() ? "选择曲目或搜索播放" : "未连接账号", cover: "" }, 1, "Spotify");
        updateProgressUi(0, 0);
      }

      if (sp.hasSession() && !sp.isReady()) {
        sp.connectPlayer().catch(() => {});
      }
      syncSpotifyTick();
      ensureLyricsLoaded(true);
      syncLyricClock();
    } else {
      if (pauseOther) {
        try { sp.pause(); } catch {}
      }
      window.clearInterval(state.spTickTimer);
      spPane.hidden = true;
      listEl.hidden = false;
      state.playing = !audio.paused;
      root.classList.toggle("is-playing", state.playing);
      applyLocalTrackMeta(true);
      updateProgressUi(audio.currentTime || 0, audio.duration || 0);
      ensureLyricsLoaded(true);
      syncLyricClock();
    }
  }

  async function playCurrent() {
    state.pausedByVideo = false;
    if (state.engine === "spotify") {
      if (!sp.hasSession()) {
        openPopover();
        return;
      }
      await sp.activate();
      if (state.spCurrentTrack) {
        await sp.resume();
      } else if (state.spTracks.length) {
        await sp.playUris(state.spTracks.map((t) => t.uri), 0);
      } else {
        openPopover();
        spSearchInput?.focus();
      }
      return;
    }

    if (!tracks.length) {
      setEngine("spotify");
      openPopover();
      return;
    }

    applyLocalTrackMeta(true);
    root.dataset.hasStarted = "1";
    audio.muted = state.muted;
    audio.volume = 0.01;
    try {
      await audio.play();
      state.playing = true;
      root.classList.add("is-playing");
      setPillExpanded();
      fadeAudioTo(state.muted ? 0 : state.volume, 300);
      ensureLyricsLoaded(false);
      syncLyricClock();
      scheduleCompact(4000);
    } catch {
      state.playing = false;
      root.classList.remove("is-playing");
    }
  }

  function pauseCurrent(byVideo = false) {
    state.pausedByVideo = byVideo;
    if (state.engine === "spotify") {
      state.playing = false;
      root.classList.remove("is-playing");
      syncSpotifyTick();
      syncLyricClock();
      sp.pause();
      if (!state.open && !state.hovering) scheduleCompact(byVideo ? 800 : 2200);
      return;
    }

    state.playing = false;
    root.classList.remove("is-playing");
    syncLyricClock();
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
    if (state.engine === "spotify") {
      if (delta < 0) sp.previousTrack();
      else sp.nextTrack();
      return;
    }
    if (!tracks.length) return;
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
        applyLocalTrackMeta(true);
        playCurrent();
      });
    } else {
      applyLocalTrackMeta(true);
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
    if (!state.playing && !root.dataset.hasStarted) {
      if (tracks.length > 0 && state.engine === "local") {
        playCurrent();
      } else {
        openPopover();
      }
      return;
    }
    if (root.dataset.state === "compact" && !state.open) {
      setPillExpanded();
      scheduleCompact(4000);
      return;
    }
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
    if (state.playing || root.dataset.hasStarted) setPillExpanded();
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
    if (state.engine === "local") {
      durEl.textContent = fmtTime(audio.duration);
      if (!lyricStage?.hasLyrics()) ensureLyricsLoaded(true);
    }
  }, { signal });

  audio.addEventListener("timeupdate", () => {
    if (state.engine !== "local" || state.scrubbing) return;
    updateProgressUi(audio.currentTime || 0, audio.duration || 0);
  }, { signal });

  audio.addEventListener("ended", () => {
    if (state.engine !== "local") return;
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
    const ratio = Number(seekInput.value) / 1000;
    if (state.engine === "spotify") {
      if (state.spDurMs > 0) {
        const targetMs = ratio * state.spDurMs;
        state.spPosMs = targetMs;
        state.spSyncedAt = performance.now();
        sp.seek(targetMs);
      }
      return;
    }
    const dur = audio.duration || 0;
    if (dur > 0) audio.currentTime = ratio * dur;
  };
  seekInput?.addEventListener("pointerup", finishScrub, { signal });
  seekInput?.addEventListener("change", finishScrub, { signal });
  seekInput?.addEventListener("input", () => {
    const p = Number(seekInput.value) / 1000;
    root.style.setProperty("--bgm-p", p.toFixed(4));
    const dur = state.engine === "spotify" ? (state.spDurMs || 0) / 1000 : audio.duration || 0;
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

  lyricToggleBtn?.addEventListener("click", () => {
    state.lyricsEnabled = !state.lyricsEnabled;
    syncLyricToggleUi();
    savePrefs();
    if (state.lyricsEnabled) {
      ensureLyricsLoaded(true);
      syncLyricClock();
    } else {
      window.clearInterval(state.lyricTimer);
    }
  }, { signal });

  volInput.value = String(Math.round(state.volume * 100));
  volInput.addEventListener("input", () => {
    state.volume = Number(volInput.value) / 100;
    state.muted = state.volume === 0;
    audio.muted = state.muted;
    audio.volume = state.volume;
    sp.setVolume(state.muted ? 0 : state.volume);
    root.classList.toggle("is-muted", state.muted);
    savePrefs();
  }, { signal });

  muteBtn.addEventListener("click", () => {
    state.muted = !state.muted;
    audio.muted = state.muted;
    sp.setVolume(state.muted ? 0 : state.volume);
    root.classList.toggle("is-muted", state.muted);
  }, { signal });

  listEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick-track]");
    if (!btn) return;
    if (state.engine !== "local") setEngine("local");
    const idx = Number(btn.dataset.pickTrack);
    if (idx === state.idx) togglePlay();
    else switchTrack(0, idx);
  }, { signal });

  // ──── Spotify 面板交互绑定 ────
  spSwitchBtn?.addEventListener("click", () => {
    if (state.engine === "spotify") {
      if (tracks.length > 0) setEngine("local");
    } else {
      setEngine("spotify");
    }
  }, { signal });

  spBackLocalBtn?.addEventListener("click", () => {
    if (tracks.length > 0) setEngine("local");
  }, { signal });

  spCidInput?.addEventListener("input", () => {
    setStoredClientId(spCidInput.value);
  }, { signal });

  spLoginBtn?.addEventListener("click", async () => {
    const manualCid = spCidInput?.value?.trim() || "";
    try {
      setSpNotice("正在跳转至 Spotify 授权…", false);
      await sp.startLogin(manualCid);
    } catch (err) {
      setSpNotice(err?.message || "登录发起失败", true);
      spCidInput?.focus();
    }
  }, { signal });

  spLogoutBtn?.addEventListener("click", () => {
    sp.disconnect();
    state.spCurrentTrack = null;
    state.spTracks = [];
    state.playing = false;
    root.classList.remove("is-playing");
    window.clearInterval(state.spTickTimer);
    syncSpotifyPaneAuthUi();
    setSpNotice("已断开 Spotify 连接", false);
    if (tracks.length > 0) setEngine("local", false);
    else refreshVisibility();
  }, { signal });

  const runSpotifySearch = async () => {
    const q = spSearchInput?.value?.trim() || "";
    if (!q) {
      try {
        const recent = await sp.fetchRecentTracks();
        state.spTracks = recent;
        renderSpotifyTrackList();
        setSpNotice("", false);
      } catch {}
      return;
    }
    setSpNotice(`正在搜索「${q}」…`, false);
    try {
      const items = await sp.searchTracks(q);
      state.spTracks = items;
      renderSpotifyTrackList();
      setSpNotice(items.length ? "" : "未找到匹配的 Spotify 歌曲", false);
    } catch (err) {
      setSpNotice(err?.message || "搜索失败", true);
    }
  };

  spSearchInput?.addEventListener("input", () => {
    window.clearTimeout(state.spSearchTimer);
    state.spSearchTimer = window.setTimeout(runSpotifySearch, 360);
  }, { signal });

  spSearchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      window.clearTimeout(state.spSearchTimer);
      runSpotifySearch();
    }
  }, { signal });

  spListEl?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-pick-sp]");
    if (!btn) return;
    const idx = Number(btn.dataset.pickSp);
    const chosen = state.spTracks[idx];
    if (!chosen) return;
    if (!audio.paused) fadeAudioTo(0, 150, () => audio.pause());
    if (chosen.uri === state.spCurrentTrack?.uri) {
      togglePlay();
      return;
    }
    setSpNotice(`正在播放 ${chosen.title}…`, false);
    try {
      await sp.playUris(state.spTracks.map((t) => t.uri), idx);
      setSpNotice("", false);
    } catch (err) {
      setSpNotice(err?.message || "播放失败", true);
    }
  }, { signal });

  // ──── 全站视频播放自动礼貌避让 ────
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

  // ──── 跨页路由更新歌单与配置同步 ────
  root._syncFromSeed = () => {
    const fresh = readSeed();
    siteSpotifyCid = fresh.spotifyClientId;
    const curSrc = tracks[state.idx]?.src;
    tracks = fresh.tracks;
    refreshVisibility();
    if (tracks.length) {
      const hitIdx = curSrc ? tracks.findIndex((t) => t.src === curSrc) : -1;
      state.idx = hitIdx >= 0 ? hitIdx : Math.min(state.idx, tracks.length - 1);
      if (state.engine === "local") applyLocalTrackMeta(!state.playing);
      else renderLocalTrackList();
    } else if (state.engine === "local") {
      if (!audio.paused) audio.pause();
      setEngine("spotify", false);
    }
    syncSpotifyPaneAuthUi();
  };

  // ──── 启动初始化与 PKCE 授权回调拦截 ────
  syncModeUi();
  syncLyricToggleUi();
  refreshVisibility();
  if (tracks.length > 0) {
    setEngine("local", false);
  } else {
    setEngine("spotify", false);
  }

  sp.handleUrlCallback()
    .then(({ handled, shouldOpen }) => {
      refreshVisibility();
      if (handled) {
        setEngine("spotify", true);
        if (shouldOpen) openPopover();
      }
    })
    .catch((err) => {
      refreshVisibility();
      setEngine("spotify", false);
      openPopover();
      setSpNotice(err?.message || "Spotify 授权失败", true);
    });
}
