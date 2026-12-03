/* Spring integrator adapted from glisse (MIT).
   Copyright (c) 2026 Kelvin Zhang. See README for the license notice.
   https://github.com/0kzh/glisse */

const moving = new Set();
let frame = 0;
let last = 0;

function reduced() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function advance(s, dt) {
  const x = s.value - s.target;
  const v = s.velocity;
  const half = s.damping / 2;
  const disc = half * half - s.stiffness;
  if (disc > 0) {
    const root = Math.sqrt(disc);
    const r1 = -half + root;
    const r2 = -half - root;
    const a = (v - r2 * x) / (r1 - r2);
    const b = x - a;
    s.value = s.target + a * Math.exp(r1 * dt) + b * Math.exp(r2 * dt);
    s.velocity = a * r1 * Math.exp(r1 * dt) + b * r2 * Math.exp(r2 * dt);
  } else {
    const omega = Math.sqrt(Math.max(1e-6, -disc));
    const decay = Math.exp(-half * dt);
    const cos = Math.cos(omega * dt);
    const sin = Math.sin(omega * dt);
    s.value = s.target + decay * (x * cos + ((v + half * x) / omega) * sin);
    s.velocity = decay * (v * cos - ((half * v + s.stiffness * x) / omega) * sin);
  }
}

function tick(time) {
  frame = 0;
  const dt = Math.min(0.032, Math.max(0, (time - last) / 1000));
  last = time;
  for (const s of moving) {
    advance(s, dt);
    if (Math.abs(s.value - s.target) < 0.05 && Math.abs(s.velocity) < 0.05) {
      s.value = s.target;
      s.velocity = 0;
      moving.delete(s);
    }
    s.paint(s.value, s.velocity);
  }
  if (moving.size) frame = requestAnimationFrame(tick);
}

export const springPresets = {
  snappy: { down: [680, 34], up: [460, 13] },
  default: { down: [520, 32], up: [280, 12] },
  bouncy: { down: [480, 30], up: [168, 8.5] },
};

export function createSpring(value, stiffness, damping, paint) {
  const s = { value, target: value, velocity: 0, stiffness, damping, paint };
  return {
    set(target, instant = false) {
      s.target = target;
      if (instant || reduced()) {
        s.value = target;
        s.velocity = 0;
        moving.delete(s);
        paint(target, 0);
        return;
      }
      moving.add(s);
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    tune(nextStiffness, nextDamping) {
      s.stiffness = nextStiffness;
      s.damping = nextDamping;
    },
    stop() {
      moving.delete(s);
    },
  };
}
