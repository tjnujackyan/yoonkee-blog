/* Edge refraction for a few glass surfaces.
   The displacement map follows the bezel idea in glisse (MIT, Kelvin Zhang):
   light bends inward at the rim and is left alone in the middle.
   https://github.com/0kzh/glisse
   Blink can use it as a backdrop-filter. Safari and Firefox keep blur and the rim. */

const supportsDisplace = typeof CSS !== "undefined"
  && CSS.supports("backdrop-filter", "blur(1px)")
  && typeof window.chrome !== "undefined";

function roundedDistance(x, y, w, h, r) {
  const cx = Math.min(Math.max(x, r), w - r);
  const cy = Math.min(Math.max(y, r), h - r);
  const dx = x - cx;
  const dy = y - cy;
  const outside = Math.hypot(dx, dy) - r;
  if (x >= r && x <= w - r) return Math.min(y, h - y) * -1;
  if (y >= r && y <= h - r) return Math.min(x, w - x) * -1;
  return -outside;
}

function mapFor(width, height, radius) {
  const density = 0.45;
  const columns = Math.max(8, Math.round(width * density));
  const rows = Math.max(8, Math.round(height * density));
  const canvas = document.createElement("canvas");
  canvas.width = columns;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "";
  const image = ctx.createImageData(columns, rows);
  const band = Math.min(28, Math.min(width, height) * 0.22);
  const scale = 18;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const x = ((col + 0.5) / columns) * width;
      const y = ((row + 0.5) / rows) * height;
      const inside = -roundedDistance(x, y, width, height, radius);
      let dx = 0;
      let dy = 0;
      if (inside > 0 && inside < band) {
        const nx = x < width / 2 ? -1 : 1;
        const ny = y < height / 2 ? -1 : 1;
        const along = 1 - inside / band;
        const mag = along * along * scale;
        const edgeX = Math.min(x, width - x);
        const edgeY = Math.min(y, height - y);
        dx = (edgeX < edgeY ? nx : 0) * mag * 0.35;
        dy = (edgeY <= edgeX ? ny : 0) * mag * 0.35;
      }
      const i = (row * columns + col) * 4;
      image.data[i] = Math.max(0, Math.min(255, 128 + dx * 4));
      image.data[i + 1] = Math.max(0, Math.min(255, 128 + dy * 4));
      image.data[i + 2] = 128;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

let svgHost = null;

function host() {
  if (svgHost) return svgHost;
  svgHost = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svgHost.setAttribute("aria-hidden", "true");
  svgHost.setAttribute("width", "0");
  svgHost.setAttribute("height", "0");
  svgHost.style.position = "absolute";
  document.body.prepend(svgHost);
  return svgHost;
}

function attach(el, index) {
  const box = el.getBoundingClientRect();
  if (box.width > 480 || box.height > 280) return;
  const width = Math.max(48, Math.round(box.width));
  const height = Math.max(32, Math.round(box.height));
  const radius = Math.min(parseFloat(getComputedStyle(el).borderRadius) || 24, Math.min(width, height) / 2);
  const id = `lg-refract-${index}`;
  let filter = host().querySelector(`#${id}`);
  if (!filter) {
    filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
    filter.id = id;
    filter.setAttribute("x", "-5%");
    filter.setAttribute("y", "-5%");
    filter.setAttribute("width", "110%");
    filter.setAttribute("height", "110%");
    filter.innerHTML = `<feImage result="map" preserveAspectRatio="none" /><feDisplacementMap in="SourceGraphic" in2="map" scale="14" xChannelSelector="R" yChannelSelector="G" />`;
    host().append(filter);
  }
  const image = filter.querySelector("feImage");
  image?.setAttribute("href", mapFor(width, height, radius));
  el.style.setProperty("--lg-filter", `url(#${id})`);
  el.classList.add("liquid-refract");
}

export function mountGlass(root = document) {
  if (!supportsDisplace) return () => {};
  const nodes = [...root.querySelectorAll("[data-liquid]")];
  let timer = 0;
  const paint = () => nodes.forEach((el, index) => attach(el, index));
  paint();
  const onResize = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(paint, 180);
  };
  window.addEventListener("resize", onResize);
  return () => {
    window.removeEventListener("resize", onResize);
    window.clearTimeout(timer);
  };
}

export function trackLight(el, signal) {
  let frame = 0;
  el.addEventListener("pointermove", (event) => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      el.style.setProperty("--lg-x", `${((event.clientX - box.left) / box.width) * 100}%`);
      el.style.setProperty("--lg-y", `${((event.clientY - box.top) / box.height) * 100}%`);
    });
  }, { signal });
}
