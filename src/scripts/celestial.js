/* Procedural sky: sun arc, moon, a few stars, soft clouds, a low hill.
   Driven by the same minutes as the sky color. No image assets. */

const STAR_COUNT = 28;
const stars = Array.from({ length: STAR_COUNT }, (_, i) => {
  const n = Math.sin(i * 12.9898) * 43758.5453;
  const f = n - Math.floor(n);
  const m = Math.sin(i * 78.233) * 24634.634;
  const g = m - Math.floor(m);
  return {
    x: (i * 37 + f * 80) % 100,
    y: 4 + (g * 48),
    r: 0.6 + (f % 1) * 1.1,
    phase: f * Math.PI * 2,
    speed: 0.6 + g * 1.4,
  };
});

let shot = null;
let shotAt = 0;

function sunAlt(mins) {
  const rise = 390;
  const set = 1110;
  if (mins <= rise || mins >= set) {
    const night = mins >= set ? (mins - set) / (1440 - set + rise) : (mins + (1440 - set)) / (1440 - set + rise);
    return -Math.sin(Math.min(1, night) * Math.PI) * 0.55;
  }
  const t = (mins - rise) / (set - rise);
  return Math.sin(t * Math.PI);
}

function sunT(mins) {
  const rise = 390;
  const set = 1110;
  return Math.min(1, Math.max(0, (mins - rise) / (set - rise)));
}

export function mountCelestial(signal) {
  const canvas = document.querySelector("[data-celestial]");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let frame = 0;
  let running = true;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  };

  const draw = (mins, now) => {
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alt = sunAlt(mins);
    const day = sunT(mins);
    const drift = reduced ? mins / 1440 : now / 80000;

    ctx.save();
    ctx.globalAlpha = 0.14;
    for (let i = 0; i < 3; i += 1) {
      const cx = ((drift * (12 + i * 7) + i * 0.33) % 1.3 - 0.15) * w;
      const cy = h * (0.05 + i * 0.035);
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * (0.12 + i * 0.02), h * 0.035, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
    }
    ctx.restore();

    const horizon = h * 0.78;
    const sx = w * (0.1 + day * 0.8);
    const sy = horizon - Math.max(0, alt) * h * 0.62;
    if (alt > -0.05) {
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, w * 0.18);
      glow.addColorStop(0, `rgba(255, 236, 210, ${0.55 * Math.max(0, alt)})`);
      glow.addColorStop(1, "rgba(255, 236, 210, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, w * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = alt > 0.25 ? "#fffaf3" : "#ffd7b0";
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(8, w * 0.012), 0, Math.PI * 2);
      ctx.fill();
    }

    const night = Math.min(1, Math.max(0, -alt * 1.6));
    if (night > 0.02) {
      const mx = w * (0.78 - night * 0.18);
      const my = h * (0.16 + (1 - night) * 0.08);
      ctx.save();
      ctx.globalAlpha = night;
      ctx.fillStyle = "#f4f1ea";
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(10, w * 0.014), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(mx + 7, my - 3, Math.max(9, w * 0.012), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.fillStyle = "#fff";
      stars.forEach((star) => {
        const tw = reduced ? 0.75 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(now / 1000 * star.speed + star.phase));
        ctx.globalAlpha = night * tw * 0.85;
        ctx.beginPath();
        ctx.arc((star.x / 100) * w, (star.y / 100) * h, star.r * (w / 1440) * 1.4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      if (!reduced && shot && now - shotAt < 900) {
        const u = (now - shotAt) / 900;
        ctx.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.7})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(shot.x, shot.y);
        ctx.lineTo(shot.x - u * w * 0.12, shot.y + u * h * 0.04);
        ctx.stroke();
      }
    }

    ctx.fillStyle = "rgba(18, 16, 28, 0.16)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.9);
    ctx.quadraticCurveTo(w * 0.18, h * 0.84, w * 0.36, h * 0.9);
    ctx.quadraticCurveTo(w * 0.62, h * 0.97, w * 0.82, h * 0.88);
    ctx.quadraticCurveTo(w * 0.94, h * 0.84, w, h * 0.9);
    ctx.lineTo(w, h);
    ctx.fill();
  };

  const loop = (now) => {
    if (!running) return;
    const mins = window.__sky?.state?.().minutes ?? 720;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && sunAlt(mins) < -0.2 && !shot && Math.random() < 0.004) {
      shot = { x: canvas.width * (0.2 + Math.random() * 0.6), y: canvas.height * (0.08 + Math.random() * 0.2) };
      shotAt = now;
    }
    if (shot && now - shotAt > 1000) shot = null;
    draw(mins, now);
    frame = requestAnimationFrame(loop);
  };

  const start = () => {
    if (frame || document.hidden) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(window.__sky?.state?.().minutes ?? 720, 0);
      return;
    }
    frame = requestAnimationFrame(loop);
  };
  const stop = () => {
    running = false;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  resize();
  start();
  window.addEventListener("resize", () => {
    resize();
    draw(window.__sky?.state?.().minutes ?? 720, performance.now());
  }, { signal });
  window.addEventListener("skychange", () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) {
      draw(window.__sky?.state?.().minutes ?? 720, performance.now());
    }
  }, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    } else {
      running = true;
      start();
    }
  }, { signal });
  signal.addEventListener("abort", stop);
}

export function mountCompanion(signal) {
  const cat = document.querySelector("[data-companion]");
  if (!cat) return;
  const pupils = [...cat.querySelectorAll(".pupil")];
  const applyPhase = () => {
    const mins = window.__sky?.state?.().minutes ?? 720;
    const h = mins / 60;
    let phase = "sleep";
    if (h >= 5 && h < 9) phase = "wake";
    else if (h >= 9 && h < 16.5) phase = "work";
    else if (h >= 16.5 && h < 20) phase = "watch";
    cat.dataset.phase = phase;
  };
  applyPhase();
  window.addEventListener("skychange", applyPhase, { signal });
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  cat.addEventListener("pointermove", (event) => {
    const box = cat.getBoundingClientRect();
    const dx = Math.max(-2.2, Math.min(2.2, (event.clientX - (box.left + box.width / 2)) / 28));
    const dy = Math.max(-1.6, Math.min(1.6, (event.clientY - (box.top + box.height / 2)) / 36));
    pupils.forEach((pupil) => {
      pupil.style.transform = `translate(${dx}px, ${dy}px)`;
    });
  }, { signal });
  cat.addEventListener("pointerleave", () => {
    pupils.forEach((pupil) => {
      pupil.style.transform = "";
    });
  }, { signal });
}
