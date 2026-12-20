// Pure flight math: paths, progress, heading, and the stretch of sky a cloud hides.
// No DOM, no canvas, no timers, no randomness — every input arrives as an argument.

const STEP = 1 / 120;
const EDGE_TOL = 0.001;

/** Raw progress with `t` clamped to `[0, duration]`. */
function rawProgress(t, duration) {
  return Math.min(Math.max(t / duration, 0), 1);
}

/**
 * Progress `u` of a flight at time `t`, with `t` clamped to `[0, duration]` first.
 * Optional `accel` in `[-0.9, 0.9]` bends progress: positive accel starts slow, ends fast.
 * @param {{ duration: number, accel?: number }} flight
 * @param {number} t seconds
 * @returns {number} u in [0, 1]
 */
export function progressAt(flight, t) {
  const p = rawProgress(t, flight.duration);
  const a = flight.accel ?? 0;
  return p + a * p * (p - 1);
}

/**
 * Position, heading and speed of a flight at time `t` (clamped like `progressAt`).
 * Velocity is computed analytically, never by finite differences.
 * @param {{ kind: string, duration: number }} flight a `line`, `arc` or `wave` flight
 * @param {number} t seconds
 * @returns {{ x: number, y: number, heading: number, speed: number }}
 * @throws {RangeError} when `kind` is unknown
 */
export function positionAt(flight, t) {
  const p = rawProgress(t, flight.duration);
  const a = flight.accel ?? 0;
  const u = p + a * p * (p - 1);
  const rate = (1 + a * (2 * p - 1)) / flight.duration;
  let x;
  let y;
  let dxdu;
  let dydu;
  switch (flight.kind) {
    case 'line': {
      const dx = flight.to.x - flight.from.x;
      const dy = flight.to.y - flight.from.y;
      x = flight.from.x + dx * u;
      y = flight.from.y + dy * u;
      dxdu = dx;
      dydu = dy;
      break;
    }
    case 'arc': {
      const da = flight.endAngle - flight.startAngle;
      const angle = flight.startAngle + da * u;
      x = flight.center.x + flight.radius * Math.cos(angle);
      y = flight.center.y + flight.radius * Math.sin(angle);
      dxdu = -flight.radius * Math.sin(angle) * da;
      dydu = flight.radius * Math.cos(angle) * da;
      break;
    }
    case 'wave': {
      const dx = flight.to.x - flight.from.x;
      const dy = flight.to.y - flight.from.y;
      const length = Math.hypot(dx, dy);
      const nx = length > 0 ? -dy / length : 0;
      const ny = length > 0 ? dx / length : 0;
      const phase = 2 * Math.PI * flight.cycles * u;
      const offset = flight.amplitude * Math.sin(phase);
      x = flight.from.x + dx * u + offset * nx;
      y = flight.from.y + dy * u + offset * ny;
      const bend = flight.amplitude * 2 * Math.PI * flight.cycles * Math.cos(phase);
      dxdu = dx + bend * nx;
      dydu = dy + bend * ny;
      break;
    }
    default:
      throw new RangeError(`unknown flight kind: ${flight.kind}`);
  }
  const vx = dxdu * rate;
  const vy = dydu * rate;
  return { x, y, heading: Math.atan2(vy, vx), speed: Math.hypot(vx, vy) };
}

/**
 * True when `point` lies inside any puff, where inside means distance <= r - margin.
 * @param {{ x: number, y: number }} point
 * @param {{ x: number, y: number, r: number }[]} puffs
 * @param {number} margin
 * @returns {boolean}
 */
export function isCovered(point, puffs, margin = 0) {
  for (const puff of puffs) {
    if (Math.hypot(point.x - puff.x, point.y - puff.y) <= puff.r - margin) return true;
  }
  return false;
}

/**
 * `{ enter, exit }`: the first time the plane becomes covered and the time it is next
 * uncovered, or `null` when it is never covered. Scanned in steps of 1/120 s, then both
 * edges are refined by bisection to within 1 ms. Still covered at the end means
 * `exit` is `duration`.
 * @param {{ kind: string, duration: number }} flight
 * @param {{ x: number, y: number, r: number }[]} puffs
 * @param {number} margin
 * @returns {{ enter: number, exit: number } | null}
 */
export function hiddenWindow(flight, puffs, margin = 0) {
  const covered = (t) => isCovered(positionAt(flight, t), puffs, margin);
  let enter = null;
  let exit = null;
  let lastCovered = null;
  let lastUncovered = null;
  for (let t = 0; ; t += STEP) {
    const tt = Math.min(t, flight.duration);
    if (covered(tt)) {
      lastCovered = tt;
      if (enter === null) enter = tt;
    } else {
      // Only uncovered samples before `enter` matter for refining it; the sample that
      // ends the window would invert the bisect bracket.
      if (enter === null) lastUncovered = tt;
      if (enter !== null) {
        exit = tt;
        break;
      }
    }
    if (tt >= flight.duration) break;
  }
  if (enter === null) return null;
  if (exit === null) exit = flight.duration;
  if (enter > 0 && lastUncovered !== null) {
    let lo = lastUncovered;
    let hi = enter;
    while (hi - lo > EDGE_TOL) {
      const mid = (lo + hi) / 2;
      if (covered(mid)) hi = mid;
      else lo = mid;
    }
    enter = hi;
  }
  if (lastCovered !== null && lastCovered < exit) {
    let lo = lastCovered;
    let hi = exit;
    while (hi - lo > EDGE_TOL) {
      const mid = (lo + hi) / 2;
      if (covered(mid)) lo = mid;
      else hi = mid;
    }
    exit = hi;
  }
  return { enter, exit };
}