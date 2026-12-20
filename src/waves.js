// Builds the ten rounds of one game: where planes fly and where clouds hide them.
import { hiddenWindow, positionAt } from './flight.js';
import { PLANE_LENGTH } from './scoring.js';

export const ROUNDS = 10;
/** A plane counts as hidden once its whole body, not just its centre, is inside the cloud. */
export const HIDE_MARGIN = PLANE_LENGTH * 0.45;

/** Landscape on booth monitors, portrait on phones. */
export function worldFor(width, height) {
  return width >= height ? { w: 1600, h: 900 } : { w: 900, h: 1500 };
}

/** Small seeded generator, so a game can be replayed and tested. */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each entry: the planes of one round. y values are fractions of the height, `hide` is the
// stretch of the path (fractions of the flight time) covered by cloud.
const SCHEDULE = [
  [{ kind: 'line', y: [0.5, 0.46], duration: 4.4, hide: [0.36, 0.8] }],
  [{ kind: 'line', y: [0.4, 0.5], duration: 4.2, hide: [0.36, 0.8] }],
  [{ kind: 'line', y: [0.6, 0.42], duration: 3.7, hide: [0.34, 0.82] }],
  [{ kind: 'line', y: [0.25, 0.7], duration: 3.9, hide: [0.34, 0.84] }],
  [{ kind: 'arc', duration: 4.2, hide: [0.36, 0.84] }],
  [
    { kind: 'line', y: [0.28, 0.3], duration: 4.1, hide: [0.34, 0.78] },
    { kind: 'line', y: [0.7, 0.66], duration: 4.4, hide: [0.36, 0.8], delay: 0.7, flip: true },
  ],
  [{ kind: 'wave', y: [0.48, 0.5], duration: 4.4, hide: [0.36, 0.84] }],
  [{ kind: 'line', y: [0.62, 0.36], duration: 4.2, hide: [0.36, 0.84], accel: 0.6 }],
  [{ kind: 'arc', duration: 3.4, hide: [0.32, 0.84] }],
  [
    { kind: 'line', y: [0.22, 0.24], duration: 3.9, hide: [0.34, 0.78] },
    { kind: 'line', y: [0.5, 0.48], duration: 4.1, hide: [0.34, 0.8], delay: 0.55, flip: true },
    { kind: 'line', y: [0.76, 0.74], duration: 4.2, hide: [0.36, 0.82], delay: 1.1 },
  ],
];

function makeFlight(spec, world, flip, rng) {
  const { w, h } = world;
  const jitter = () => (rng() - 0.5) * 0.06 * h;
  const pad = 80;
  if (spec.kind === 'arc') {
    // A shallow bow that enters low on one side and leaves low on the other.
    const radius = w * 0.62;
    const rise = h * (0.3 + rng() * 0.08);
    const center = { x: w / 2, y: rise + radius };
    const half = Math.asin(Math.min(0.98, (w / 2 + pad) / radius));
    const [a, b] = [-Math.PI / 2 - half, -Math.PI / 2 + half];
    return { kind: 'arc', center, radius, startAngle: flip ? b : a, endAngle: flip ? a : b, duration: spec.duration };
  }
  const left = { x: -pad, y: spec.y[0] * h + jitter() };
  const right = { x: w + pad, y: spec.y[1] * h + jitter() };
  const flight = {
    kind: spec.kind, duration: spec.duration, accel: spec.accel ?? 0,
    from: flip ? right : left, to: flip ? left : right,
  };
  if (spec.kind === 'wave') Object.assign(flight, { amplitude: h * 0.13, cycles: 1.5 });
  return flight;
}

// `slim` clouds leave room for each other in rounds with several planes.
function makeCloud(flight, hide, world, rng, slim) {
  const size = slim ? { gap: 40, jitter: 16, r: 76, extra: 14, side: 34, sideR: 40 } : { gap: 52, jitter: 24, r: 92, extra: 26, side: 50, sideR: 62 };
  const [start, end] = hide.map((f) => f * flight.duration);
  const puffs = [];
  // Puffs strung along the path guarantee the hidden stretch has no gaps.
  let last = null;
  for (let t = start; t <= end; t += 1 / 60) {
    const p = positionAt(flight, t);
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < size.gap && t + 1 / 60 <= end) continue;
    puffs.push({
      x: p.x + (rng() - 0.5) * size.jitter,
      y: p.y + (rng() - 0.5) * size.jitter,
      r: size.r + rng() * size.extra,
    });
    last = p;
  }
  // Extra puffs blur the outline so the cloud does not simply draw the path.
  const outside = [];
  for (let t = 0; t <= flight.duration; t += 1 / 30) {
    if (t < start - 0.04 || t > end + 0.04) outside.push(positionAt(flight, t));
  }
  const core = puffs.length;
  for (let i = 0; i < core * 2; i += 1) {
    const base = puffs[Math.floor(rng() * core)];
    const side = rng() < 0.5 ? -1 : 1;
    const puff = { x: base.x + (rng() - 0.5) * 120, y: base.y + side * size.side * (1 + rng() * 1.4), r: size.sideR * (1 + rng() * 0.75) };
    const clear = outside.every((p) => Math.hypot(p.x - puff.x, p.y - puff.y) > puff.r + 10);
    if (clear && puff.y > puff.r * 0.6 && puff.y < world.h - puff.r * 0.6) puffs.push(puff);
  }
  return puffs;
}

/** Builds round `index` (0-based). Directions and heights vary with `rng`. */
export function buildRound(index, world, rng) {
  const mirrored = rng() < 0.5;
  const planes = SCHEDULE[index].map((spec) => {
    const flight = makeFlight(spec, world, mirrored !== Boolean(spec.flip), rng);
    const puffs = makeCloud(flight, spec.hide, world, rng, SCHEDULE[index].length > 1);
    const window = hiddenWindow(flight, puffs, HIDE_MARGIN);
    return { flight, puffs, window, delay: spec.delay ?? 0, status: 'flying', shot: null };
  });
  // Round one keeps a faint outline in the cloud, round two lets it fade: the tutorial.
  const ghost = index === 0 ? 'steady' : index === 1 ? 'fading' : 'none';
  return { index, planes, ghost };
}
