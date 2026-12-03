/* Photo sun, moon and clouds. Positions follow the sky clock.
   Stars are a few static dots. Drift pauses when the tab is hidden. */

const RISE = 390;
const SET = 1110;

function sunAlt(mins) {
  if (mins <= RISE || mins >= SET) {
    const span = 1440 - SET + RISE;
    const night = mins >= SET ? (mins - SET) / span : (mins + (1440 - SET)) / span;
    return -Math.sin(Math.min(1, Math.max(0, night)) * Math.PI) * 0.55;
  }
  return Math.sin(((mins - RISE) / (SET - RISE)) * Math.PI);
}

function dayT(mins) {
  return Math.min(1, Math.max(0, (mins - RISE) / (SET - RISE)));
}

function nightT(mins) {
  const span = 1440 - SET + RISE;
  const m = mins < RISE ? mins + 1440 : mins;
  return Math.min(1, Math.max(0, (m - SET) / span));
}

export function mountCelestial(signal) {
  const root = document.querySelector("[data-celestial]");
  if (!root) return;
  const sun = root.querySelector(".sun");
  const moon = root.querySelector(".moon");
  const clouds = [...root.querySelectorAll(".cloud")];
  const stars = root.querySelector(".stars");
  let frame = 0;

  const place = (now) => {
    const mins = window.__sky?.state?.().minutes ?? 720;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alt = sunAlt(mins);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const day = dayT(mins);
    const night = Math.min(1, Math.max(0, -alt * 1.7));
    const warm = Math.max(0, 1 - Math.max(0, alt) * 2.8);

    const noonT = (724 - RISE) / (SET - RISE);
    const xT = day < noonT ? (day / noonT) * 0.78 : 0.78 + ((day - noonT) / (1 - noonT)) * 0.16;
    const sx = xT * w - 70;
    const sy = (0.58 - Math.max(0, alt) * 0.62) * h - 40;
    sun.style.transform = `translate3d(${sx}px, ${sy}px, 0)`;
    sun.style.opacity = alt > 0.2 ? "1" : alt > -0.02 ? "0.85" : "0";
    sun.style.filter = `sepia(${warm.toFixed(2)}) saturate(${(1 + warm * 0.45).toFixed(2)}) drop-shadow(0 0 28px rgba(255, 176, 90, ${(0.35 * Math.max(0, alt)).toFixed(2)}))`;

    const nt = nightT(mins);
    const mx = (0.72 + Math.sin(nt * Math.PI) * 0.12) * w - 50;
    const my = (0.05 + (1 - Math.sin(nt * Math.PI)) * 0.08) * h;
    moon.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
    moon.style.opacity = String(night);
    moon.style.filter = "drop-shadow(0 0 22px rgba(214, 224, 255, 0.45))";

    root.dataset.tint = night > 0.55 ? "night" : warm > 0.45 ? "warm" : "day";
    if (stars) stars.style.opacity = String(night);

    const drift = reduced ? mins / 18 : now / 1000;
    clouds.forEach((cloud, i) => {
      const speed = [26, 42, 18][i];
      const phase = [0.05, 0.4, 0.72][i];
      const y = [-36, -120, -18][i];
      const span = w + cloud.offsetWidth + 80;
      const x = ((phase + drift / speed) % 1) * span - cloud.offsetWidth;
      cloud.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    });
  };

  const loop = (now) => {
    place(now);
    frame = requestAnimationFrame(loop);
  };
  const start = () => {
    if (frame || document.hidden) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      place(0);
      return;
    }
    frame = requestAnimationFrame(loop);
  };
  const stopLoop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  start();
  window.addEventListener("resize", () => place(performance.now()), { signal });
  window.addEventListener("skychange", () => {
    if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) place(performance.now());
  }, { signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopLoop();
    else start();
  }, { signal });
  signal.addEventListener("abort", stopLoop);
}

function poseFor(mins) {
  const h = mins / 60;
  if (h >= 22 || h < 5) return "sleep";
  if (h < 10) return "stretch";
  if (h < 17) return "work";
  if (h < 19) return "watch";
  return "sit";
}

export function mountCompanion(signal) {
  const root = document.querySelector("[data-companion]");
  if (!root) return;
  const stage = root.querySelector(".companion-stage");
  const hide = root.querySelector(".companion-hide");
  const show = root.querySelector(".companion-show");
  let hop = 0;
  let forced = "";

  const hidden = () => document.documentElement.dataset.cat === "off";
  const applyHidden = () => {
    root.classList.toggle("is-off", hidden());
    if (show) show.hidden = !hidden();
    if (hide) hide.hidden = hidden();
    if (stage) stage.hidden = hidden();
  };
  const paint = () => {
    const mins = window.__sky?.state?.().minutes ?? 720;
    const pose = forced || poseFor(mins);
    root.dataset.pose = pose;
    stage?.querySelectorAll("img").forEach((img) => {
      const on = img.dataset.pose === pose;
      img.classList.toggle("is-on", on);
      if (pose === "watch") {
        const day = Math.min(1, Math.max(0, (mins - RISE) / (SET - RISE)));
        img.classList.toggle("is-flip", on && day > 0.45);
      } else {
        img.classList.remove("is-flip");
      }
    });
  };

  applyHidden();
  paint();
  window.addEventListener("skychange", paint, { signal });
  hide?.addEventListener("click", (event) => {
    event.stopPropagation();
    document.documentElement.dataset.cat = "off";
    try { localStorage.setItem("cat-hidden", "1"); } catch { /* ignore */ }
    applyHidden();
  }, { signal });
  show?.addEventListener("click", () => {
    delete document.documentElement.dataset.cat;
    try { localStorage.removeItem("cat-hidden"); } catch { /* ignore */ }
    applyHidden();
    paint();
  }, { signal });
  stage?.addEventListener("click", () => {
    forced = "sit";
    root.classList.add("is-hop");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      stage?.animate(
        [
          { transform: "translateY(0) scale(1)" },
          { transform: "translateY(-16px) scale(1.06)", offset: 0.35 },
          { transform: "translateY(0) scale(1)" },
        ],
        { duration: 520, easing: "cubic-bezier(0.22, 1.4, 0.36, 1)" },
      );
    }
    paint();
    window.clearTimeout(hop);
    hop = window.setTimeout(() => {
      forced = "";
      root.classList.remove("is-hop");
      paint();
    }, 700);
  }, { signal });
}
