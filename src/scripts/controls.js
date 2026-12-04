/* 液态玻璃交互物理组件：按压生长拉伸、导航/分段放大透镜、滑块凸透镜
   物理参数与状态机参照 glisse (MIT License, Copyright (c) 2026 Kelvin Zhang)
   https://github.com/0kzh/glisse */

import { createSpring, springPresets } from "./spring.js";
import { buildRimUrl, canRefractBackdrop, ensureRefractFilter } from "./glass.js";

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 参照 glisse press.ts 的鼠标与触屏按压手感常数
const POINTER_FEEL = { grow: 6, press: [417.6, 29.2], release: [230, 23.7] };
const TOUCH_FEEL = { grow: 15, press: [515, 27.3], release: [250, 11.8] };
const KEY_HELD_MS = 120;

function resolveFeel(el, pointerType) {
  const explicit = el.dataset.spring;
  if (explicit && springPresets[explicit]) {
    // 显式指定弹簧预设时（如 /motion 对照页），加大生长幅度以便直观对比三档回弹曲线差异
    return {
      grow: 10,
      press: springPresets[explicit].down,
      release: springPresets[explicit].up,
    };
  }
  return pointerType === "mouse" ? POINTER_FEEL : TOUCH_FEEL;
}

// 为交互式玻璃按钮/控件绑定按下生长、拖拽橡皮筋拉伸与释放回弹
export function bindPress(el, signal) {
  const vec = [1, 1, 0, 0];
  const paint = () => {
    const [sx, sy, tx, ty] = vec;
    if (Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4 && Math.abs(tx) < 0.02 && Math.abs(ty) < 0.02) {
      el.style.removeProperty("scale");
      el.style.removeProperty("translate");
      return;
    }
    el.style.scale = `${sx.toFixed(4)} ${sy.toFixed(4)}`;
    el.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
  };

  const springs = vec.map((init, idx) =>
    createSpring(
      init,
      POINTER_FEEL.release[0],
      POINTER_FEEL.release[1],
      (val) => {
        vec[idx] = val;
        paint();
      },
      idx < 2 ? 1e-4 : 0.01,
    ),
  );

  const drive = (next, [stiff, damp]) => {
    springs.forEach((sp, i) => {
      sp.tune(stiff, damp);
      sp.set(next[i] ?? 0);
    });
  };

  let gesture = null;

  const updatePointer = (ev) => {
    if (!gesture) return;
    const { box, feel, canStretch } = gesture;
    const w = Math.max(1, box.width);
    const h = Math.max(1, box.height);
    el.style.setProperty("--lg-x", `${((ev.clientX - box.left) / w) * 100}%`);
    el.style.setProperty("--lg-y", `${((ev.clientY - box.top) / h) * 100}%`);

    const base = 1 + feel.grow / Math.max(w, h);
    const aspect = w / h;
    const dx = (ev.clientX - gesture.startX) / aspect;
    const dy = ev.clientY - gesture.startY;
    const dist = Math.hypot(dx, dy);
    if (!dist || !canStretch) {
      drive([base, base, 0, 0], feel.press);
      return;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    const rubber = 1 - 1 / (1 + dist / h / (5 * aspect));
    const stretch = 1 + (6 / h) * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
    const horiz = Math.abs(nx) > Math.abs(ny);
    drive(
      [
        base * (horiz ? stretch : 1 / stretch),
        base * (horiz ? 1 / stretch : stretch),
        nx * 8 * rubber,
        ny * 8 * rubber,
      ],
      feel.press,
    );
  };

  const onMove = (ev) => {
    if (gesture && ev.pointerId === gesture.id) updatePointer(ev);
  };

  const onEnd = (ev) => {
    if (ev && gesture && ev.pointerId !== gesture.id) return;
    if (!gesture) return;
    const { feel } = gesture;
    gesture = null;
    delete el.dataset.pressed;
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onEnd);
    window.removeEventListener("pointercancel", onEnd);
    drive([1, 1, 0, 0], feel.release);
  };

  el.addEventListener(
    "pointerdown",
    (ev) => {
      if (!ev.isPrimary || ev.button !== 0 || gesture || el.matches(":disabled, [aria-disabled='true']")) return;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const canStretch = getComputedStyle(el).getPropertyValue("--lg-press-stretch").trim() !== "none";
      gesture = {
        id: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        box,
        feel: resolveFeel(el, ev.pointerType),
        canStretch,
      };
      el.dataset.pressed = "";
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onEnd);
      window.addEventListener("pointercancel", onEnd);
      updatePointer(ev);
    },
    { signal },
  );

  // 键盘 Enter / Space 触发中心点发光生长
  let keyTimer = 0;
  el.addEventListener(
    "keydown",
    (ev) => {
      if (ev.repeat || gesture || (ev.key !== "Enter" && ev.key !== " ")) return;
      if (ev.key === " " && el.tagName === "A") return;
      const box = el.getBoundingClientRect();
      const feel = resolveFeel(el, "mouse");
      const base = 1 + feel.grow / Math.max(box.width, box.height, 1);
      el.style.setProperty("--lg-x", "50%");
      el.style.setProperty("--lg-y", "50%");
      el.dataset.pressed = "";
      drive([base, base, 0, 0], feel.press);
      window.clearTimeout(keyTimer);
      keyTimer = window.setTimeout(() => {
        delete el.dataset.pressed;
        drive([1, 1, 0, 0], feel.release);
      }, KEY_HELD_MS);
    },
    { signal },
  );

  signal.addEventListener("abort", () => {
    onEnd();
    window.clearTimeout(keyTimer);
    springs.forEach((sp) => sp.stop());
  });
}

// 参照 glisse segments.tsx 的分段/导航滑动与抬起透镜常数
const SEG_REST = [1024, 58.9, 676, 47.8];
const SEG_DRAG = [2500, 94, 576, 44.2];

// 缓存圆角胶囊遮罩 SVG data URL，用于按 glisse lens.ts 的 mask-composite: exclude 挖除透镜下方原文字防重影
const holeMaskCache = new Map();
function getCapsuleHoleUrl(w, h) {
  const rw = Math.max(8, Math.round(w));
  const rh = Math.max(8, Math.round(h));
  const key = `${rw}x${rh}`;
  if (holeMaskCache.has(key)) return holeMaskCache.get(key);
  const r = Math.min(rw, rh) / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${rw}" height="${rh}" viewBox="0 0 ${rw} ${rh}"><rect width="${rw}" height="${rh}" rx="${r}" ry="${r}" fill="#000"/></svg>`;
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  holeMaskCache.set(key, url);
  return url;
}

function clearHoleMask(el) {
  ["image", "size", "position", "repeat", "composite"].forEach((k) => {
    el.style.removeProperty(`-webkit-mask-${k}`);
    el.style.removeProperty(`mask-${k}`);
  });
}

function applyHoleMask(el, holeImg, vw, vh, relX, relY) {
  const img = `linear-gradient(#000, #000), ${holeImg}`;
  const size = `100% 100%, ${vw.toFixed(1)}px ${vh.toFixed(1)}px`;
  const pos = `0 0, ${relX.toFixed(2)}px ${relY.toFixed(2)}px`;
  el.style.setProperty("-webkit-mask-image", img);
  el.style.setProperty("mask-image", img);
  el.style.setProperty("-webkit-mask-size", size);
  el.style.setProperty("mask-size", size);
  el.style.setProperty("-webkit-mask-position", pos);
  el.style.setProperty("mask-position", pos);
  el.style.setProperty("-webkit-mask-repeat", "no-repeat");
  el.style.setProperty("mask-repeat", "no-repeat");
  el.style.setProperty("-webkit-mask-composite", "xor");
  el.style.setProperty("mask-composite", "exclude");
}

/**
 * 将导航栏或分段控件升级为支持悬停弹簧滑移、按住抬起变透明放大透镜、横向拖拽切换的液态胶囊
 * 严格遵循 Apple / glisse 光学结构：
 * 1. 底层原文字永远静止不动，仅在透镜覆盖窗口内通过 mask-composite: exclude 挖空避免重影；
 * 2. 放大文字层 (.lg-lens-stage) 与 bar 共享同一静止坐标系，仅通过 clip-path 露出胶囊窗口并以透镜中心原位放大，误差严格为 0。
 */
export function mountLensBar(bar, options, signal) {
  const {
    items,
    pill,
    hoverPreview = false,
    onSelect,
    growX = 16,
    growY = 10,
  } = options;
  if (!bar || !pill || !items.length) return { select: () => {}, refresh: () => {} };

  bar.classList.add("lg-lens-bar");
  pill.classList.add("lg-lens-pill");
  pill.innerHTML = "";

  // 禁用内部 <a> 标签的浏览器原生网址拖放，防止横向拖拽透镜时触发 pointercancel 中断手势
  items.forEach((item) => {
    if (item.tagName === "A") item.setAttribute("draggable", "false");
  });
  bar.addEventListener("dragstart", (ev) => ev.preventDefault(), { signal });

  // 在 bar 同级静止坐标系下创建放大镜成像层（绝不放入正在缩放的 pill 内）
  let stage = bar.querySelector(":scope > .lg-lens-stage");
  if (!stage) {
    stage = document.createElement("span");
    stage.className = "lg-lens-stage";
    stage.setAttribute("aria-hidden", "true");
    stage.innerHTML = `<span class="lg-lens-canvas"></span>`;
    bar.append(stage);
  }
  const canvas = stage.querySelector(".lg-lens-canvas");

  let metrics = [];
  let barGeom = { width: 1, height: 1, borderLeft: 0, borderTop: 0, pillTop: 0, pillH: 32 };
  let activeIdx = options.activeIndex ?? -1;
  let state = { x: 0, w: 0, lift: 0, vx: 0 };
  let gesture = null;
  let maskingActive = false;

  const rebuildStage = () => {
    const cs = getComputedStyle(bar);
    const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
    const borderTop = parseFloat(cs.borderTopWidth) || 0;
    const barRect = bar.getBoundingClientRect();
    const pillH = pill.offsetHeight || 32;
    // 计算胶囊在 bar 内部坐标系下的静态垂直中心位置
    const pillTop = pill.offsetTop;

    barGeom = {
      width: bar.clientWidth || barRect.width || 1,
      height: bar.clientHeight || barRect.height || 1,
      borderLeft,
      borderTop,
      pillTop,
      pillH,
    };

    canvas.innerHTML = "";
    metrics = items.map((item) => {
      const r = item.getBoundingClientRect();
      const is = getComputedStyle(item);
      const left = r.left - barRect.left - borderLeft;
      const top = r.top - barRect.top - borderTop;
      const copy = document.createElement("span");
      copy.className = `${item.className} lg-lens-item-copy`.trim();
      // 原样克隆内部子节点并同步字号、字重、字距，确保未放大前与原文字 0 像素重合
      item.childNodes.forEach((node) => copy.append(node.cloneNode(true)));
      copy.style.left = `${left}px`;
      copy.style.top = `${top}px`;
      copy.style.width = `${r.width}px`;
      copy.style.height = `${r.height}px`;
      copy.style.fontSize = is.fontSize;
      copy.style.fontWeight = is.fontWeight;
      copy.style.letterSpacing = is.letterSpacing;
      canvas.append(copy);
      return { left, top, width: r.width, height: r.height, center: left + r.width / 2 };
    });
  };

  const applyLensRim = (w, h) => {
    const r = Math.min(w, h) / 2;
    const rim = buildRimUrl(w, h, r, 0.56);
    if (rim) pill.style.setProperty("--lg-rim-bright", rim);
  };

  const STAGE_PAD = 24;

  const clearAllMasks = () => {
    if (!maskingActive) return;
    maskingActive = false;
    items.forEach(clearHoleMask);
    stage.style.clipPath = "inset(0 100% 0 0 round 999px)";
  };

  const paint = () => {
    const baseW = Math.max(16, state.w);
    const baseH = barGeom.pillH || 32;
    const lift = clamp(state.lift, 0, 1.25);
    const unitLift = clamp(lift, 0, 1);

    // 结合运动速度的中心对称液态微拉伸 + 按住抬起时的透镜膨胀
    const velStretch = clamp(Math.abs(state.vx) * 0.00016, 0, 0.14) * (1 - unitLift * 0.6);
    const sx = (1 + (growX / baseW) * lift) * (1 + velStretch);
    const sy = (1 + (growY / baseH) * lift) / (1 + velStretch * 0.45);

    // 严格将滑块位置钳制在首尾选项边界之内，禁止越界滑向相邻区域（如顶栏右侧分隔线与搜索按钮）
    const minTrackX = metrics.length ? metrics[0].left : 0;
    const lastM = metrics.length ? metrics[metrics.length - 1] : null;
    const maxTrackX = lastM ? Math.max(minTrackX, lastM.left + lastM.width - baseW) : barGeom.width - baseW;
    const clampedX = clamp(state.x, minTrackX, maxTrackX);

    pill.style.width = `${baseW.toFixed(2)}px`;
    pill.style.transform = `translate3d(${clampedX.toFixed(2)}px, 0, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    pill.style.setProperty("--lg-lift", unitLift.toFixed(3));

    const isLensing = unitLift > 0.03 && !pill.hidden;
    bar.toggleAttribute("data-lensing", isLensing);

    if (!isLensing) {
      clearAllMasks();
      return;
    }

    maskingActive = true;
    // 胶囊当前在 bar 内部坐标系下的真实视觉包围盒（以胶囊自身中心等比膨胀 sx, sy）
    const vw = baseW * sx;
    const vh = baseH * sy;
    const vcx = clampedX + baseW / 2;
    const vcy = barGeom.pillTop + baseH / 2;
    const vx = vcx - vw / 2;
    const vy = vcy - vh / 2;

    // 1. 在外扩 STAGE_PAD 的静止画布上裁剪出精确的圆角胶囊窗口（即使胶囊越出栏框也绝不削边）
    const stageW = barGeom.width + STAGE_PAD * 2;
    const stageH = barGeom.height + STAGE_PAD * 2;
    const leftInset = vx + STAGE_PAD;
    const topInset = vy + STAGE_PAD;
    const rightInset = stageW - (leftInset + vw);
    const bottomInset = stageH - (topInset + vh);
    stage.style.clipPath = `inset(${topInset.toFixed(2)}px ${rightInset.toFixed(2)}px ${bottomInset.toFixed(2)}px ${leftInset.toFixed(2)}px round 999px)`;

    // 2. 固定 transform-origin: 0 0，围绕透镜中心 (vcx, vcy) 执行零偏移光学放大（中心处位移恒为 0，无抖动）
    const zoom = 1 + 0.18 * unitLift;
    const tx = vcx * (1 - zoom);
    const ty = vcy * (1 - zoom);
    canvas.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${zoom.toFixed(4)})`;

    // 3. 在底层静止原按钮上精准挖出同一块胶囊孔，外侧文字纹丝不动，内侧无叠影
    const holeImg = getCapsuleHoleUrl(vw, vh);
    items.forEach((item, i) => {
      const m = metrics[i];
      if (!m) return;
      if (vx + vw < m.left || vx > m.left + m.width) {
        clearHoleMask(item);
      } else {
        applyHoleMask(item, holeImg, vw, vh, vx - m.left, vy - m.top);
      }
    });
  };

  const xSpring = createSpring(
    0,
    SEG_REST[0],
    SEG_REST[1],
    (val, vel) => {
      state.x = val;
      state.vx = vel;
      paint();
    },
    0.02,
  );

  const wSpring = createSpring(
    0,
    SEG_REST[0],
    SEG_REST[1],
    (val) => {
      state.w = val;
      paint();
    },
    0.02,
  );

  const liftSpring = createSpring(
    0,
    SEG_REST[2],
    SEG_REST[3],
    (val) => {
      state.lift = val;
      paint();
    },
    1e-4,
  );

  const moveToIndex = (idx, lifted = false, instant = false) => {
    if (!metrics.length) rebuildStage();
    if (idx < 0 || idx >= metrics.length) {
      pill.hidden = true;
      clearAllMasks();
      return;
    }
    pill.hidden = false;
    const m = metrics[idx];
    const [sx, dx, sl, dl] = gesture ? SEG_DRAG : SEG_REST;
    xSpring.tune(sx, dx);
    wSpring.tune(sx, dx);
    liftSpring.tune(sl, dl);
    xSpring.set(m.left, instant);
    wSpring.set(m.width, instant);
    liftSpring.set(lifted ? 1 : 0, instant);
    if (lifted) applyLensRim(m.width + growX, (barGeom.pillH || 32) + growY);
  };

  rebuildStage();
  moveToIndex(activeIdx, false, true);

  if (hoverPreview) {
    items.forEach((item, idx) => {
      item.addEventListener(
        "mouseenter",
        () => {
          if (!gesture) moveToIndex(idx, false, false);
        },
        { signal },
      );
    });
    bar.addEventListener(
      "mouseleave",
      () => {
        if (!gesture) moveToIndex(activeIdx, false, false);
      },
      { signal },
    );
  }

  const nearestIndexAt = (localX) => {
    let best = 0;
    let bestDist = Infinity;
    metrics.forEach((m, i) => {
      const d = Math.abs(localX - m.center);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    return best;
  };

  // 横向拖拽经过不同宽度槽位时平滑插值胶囊宽度
  const widthAt = (centerPos) => {
    if (metrics.length === 1) return metrics[0].width;
    if (centerPos <= metrics[0].center) return metrics[0].width;
    const last = metrics[metrics.length - 1];
    if (centerPos >= last.center) return last.width;
    for (let i = 0; i < metrics.length - 1; i += 1) {
      const a = metrics[i];
      const b = metrics[i + 1];
      if (centerPos >= a.center && centerPos <= b.center) {
        const t = (centerPos - a.center) / Math.max(1, b.center - a.center);
        return a.width + (b.width - a.width) * t;
      }
    }
    return metrics[0].width;
  };

  let suppressClick = false;

  bar.addEventListener(
    "pointerdown",
    (ev) => {
      const targetItem = ev.target.closest("a, button");
      const idx = items.indexOf(targetItem);
      if (!ev.isPrimary || ev.button !== 0 || gesture || idx < 0) return;
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;

      rebuildStage();
      const rect = bar.getBoundingClientRect();
      const startM = metrics[idx];
      gesture = {
        id: ev.pointerId,
        startX: ev.clientX,
        startCenter: startM.center,
        startIdx: idx,
        moved: false,
        rect,
      };
      suppressClick = false;
      bar.dataset.lifted = "";
      moveToIndex(idx, true, pill.hidden);
    },
    { signal },
  );

  bar.addEventListener(
    "pointermove",
    (ev) => {
      if (!gesture || ev.pointerId !== gesture.id) return;
      const dx = ev.clientX - gesture.startX;
      if (!gesture.moved && Math.abs(dx) > 5) {
        gesture.moved = true;
        try {
          bar.setPointerCapture(ev.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (gesture.moved) {
        const minC = metrics[0].center;
        const maxC = metrics[metrics.length - 1].center;
        // 参照 glisse segments.tsx：严格钳制在首尾槽位中心范围内，禁止越出栏框
        const clampedC = clamp(gesture.startCenter + dx, minC, maxC);
        const w = widthAt(clampedC);
        xSpring.tune(SEG_DRAG[0], SEG_DRAG[1]);
        wSpring.tune(SEG_DRAG[0], SEG_DRAG[1]);
        xSpring.set(clampedC - w / 2);
        wSpring.set(w);
        pill.style.setProperty("--lg-x", "50%");
      }
    },
    { signal },
  );

  const finishGesture = (ev) => {
    if (!gesture || (ev && ev.pointerId !== gesture.id)) return;
    const { moved, rect, startIdx } = gesture;
    const pid = gesture.id;
    gesture = null;
    delete bar.dataset.lifted;
    try {
      if (bar.hasPointerCapture(pid)) bar.releasePointerCapture(pid);
    } catch {
      /* ignore */
    }

    if (ev && ev.type === "pointerup") {
      const nearY = ev.clientY >= rect.top - 28 && ev.clientY <= rect.bottom + 28;
      if (moved) {
        suppressClick = true;
        const localX = ev.clientX - rect.left - barGeom.borderLeft;
        const landed = nearestIndexAt(localX);
        activeIdx = landed;
        moveToIndex(landed, false, false);
        onSelect?.(items[landed], landed, true);
        return;
      }
      if (nearY) {
        activeIdx = startIdx;
        moveToIndex(startIdx, false, false);
        return;
      }
    }
    moveToIndex(activeIdx, false, false);
  };

  bar.addEventListener("pointerup", finishGesture, { signal });
  bar.addEventListener("pointercancel", finishGesture, { signal });
  bar.addEventListener(
    "click",
    (ev) => {
      if (suppressClick) {
        suppressClick = false;
        ev.preventDefault();
        ev.stopPropagation();
      }
    },
    { capture: true, signal },
  );

  const refresh = () => {
    rebuildStage();
    moveToIndex(activeIdx, false, true);
  };
  window.addEventListener("resize", refresh, { signal });
  document.fonts?.ready?.then(refresh);

  signal.addEventListener("abort", () => {
    clearAllMasks();
    xSpring.stop();
    wSpring.stop();
    liftSpring.stop();
  });

  return {
    select(idx, instant = false) {
      activeIdx = idx;
      if (!gesture) moveToIndex(idx, false, instant);
    },
    refresh,
  };
}

/**
 * 参照 glisse slider.tsx（lift 弹簧 [2000, 80]）：
 * 按住滑块时拇指膨胀并褪去白瓷表层化为透明凸透镜，透出下方加粗放大的轨道
 */
export function mountLensSlider(wrap, signal) {
  const input = wrap?.querySelector("input[type='range']");
  if (!wrap || !input) return;
  wrap.classList.add("lg-slider-host");

  let thumb = wrap.querySelector(".sky-range-thumb, .lg-range-thumb");
  if (!thumb) {
    const track = document.createElement("div");
    track.className = "lg-range-track";
    track.setAttribute("aria-hidden", "true");
    track.innerHTML = `<span class="lg-range-fill"></span>`;
    thumb = document.createElement("div");
    thumb.className = "lg-range-thumb";
    thumb.setAttribute("aria-hidden", "true");
    wrap.prepend(track, thumb);
  }

  let face = thumb.querySelector(".lg-thumb-face");
  if (!face) {
    face = document.createElement("span");
    face.className = "lg-thumb-face";
    thumb.append(face);
  }

  const syncProgress = () => {
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const val = Number(input.value) || 0;
    const p = max > min ? clamp((val - min) / (max - min), 0, 1) : 0;
    wrap.style.setProperty("--p", p.toFixed(4));
  };
  syncProgress();
  input.addEventListener("input", syncProgress, { signal });
  input.addEventListener("change", syncProgress, { signal });

  const fitThumbLens = () => {
    const w = thumb.offsetWidth || 48;
    const h = thumb.offsetHeight || 26;
    const r = Math.min(w, h) / 2;
    const rim = buildRimUrl(w, h, r, 0.58);
    if (rim) thumb.style.setProperty("--lg-rim-bright", rim);
    if (canRefractBackdrop()) {
      const f = ensureRefractFilter(w, h, r, true);
      if (f) thumb.style.setProperty("--lg-thumb-filter", f);
    }
  };
  fitThumbLens();

  // 参照 glisse slider.tsx: createSpring(0, 2000, 80)
  const lift = createSpring(
    0,
    2000,
    80,
    (val) => {
      const u = clamp(val, 0, 1);
      const scale = 1 + 0.26 * val;
      thumb.style.scale = scale.toFixed(4);
      face.style.opacity = (1 - 0.88 * u).toFixed(3);
      wrap.style.setProperty("--lg-lift", u.toFixed(3));
      wrap.toggleAttribute("data-lifted", u > 0.02);
      wrap.toggleAttribute("data-lensing", u > 0.02);
    },
    1e-4,
  );

  let grabbing = false;
  const hold = () => {
    if (input.disabled || grabbing) return;
    grabbing = true;
    fitThumbLens();
    syncProgress();
    lift.set(1);
  };
  const release = () => {
    if (!grabbing) return;
    grabbing = false;
    syncProgress();
    lift.set(0);
  };

  wrap.addEventListener("pointerdown", hold, { capture: true, signal });
  wrap.addEventListener("mousedown", hold, { capture: true, signal });
  wrap.addEventListener("touchstart", hold, { capture: true, passive: true, signal });
  window.addEventListener("pointerup", release, { signal });
  window.addEventListener("mouseup", release, { signal });
  window.addEventListener("touchend", release, { signal });
  window.addEventListener("blur", release, { signal });

  signal.addEventListener("abort", () => {
    grabbing = false;
    lift.stop();
  });
}
