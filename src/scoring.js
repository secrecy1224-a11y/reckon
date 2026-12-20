// Pure scoring: the multiplier, one shot, the game summary, ranks and the closing readout.

/** Length of a paper plane in world units. */
export const PLANE_LENGTH = 90;
/** Taps this far from the plane are dead on. */
export const DEAD_ON = 0.45 * PLANE_LENGTH;
/** Taps this far from the plane score nothing. */
export const REACH = 3.2 * PLANE_LENGTH;

/** Ranks from `Passenger` up, sorted ascending by `min`. */
export const RANKS = [
  { name: 'Passenger', min: 0 },
  { name: 'Spotter', min: 600 },
  { name: 'Navigator', min: 1200 },
  { name: 'Pathfinder', min: 1900 },
  { name: 'Oracle', min: 2600 },
];

/**
 * Waiting multiplier: rises linearly from 1 at `window.enter` to 3 at `window.exit`,
 * clamped to `[1, 3]` outside the window.
 * @param {number} t seconds
 * @param {{ enter: number, exit: number }} window
 * @returns {number} in [1, 3]
 */
export function multiplierAt(t, window) {
  const span = window.exit - window.enter;
  const ratio = span > 0 ? (t - window.enter) / span : 1;
  return Math.min(3, Math.max(1, 1 + 2 * ratio));
}

/**
 * Scores one tap against the plane's true position. `along` is the tap offset projected
 * on the heading (positive = ahead of the plane), `across` on the heading rotated by
 * +90°, and `leadMs` the ahead/behind time in milliseconds.
 * @param {{ x: number, y: number }} tap the tapped spot
 * @param {{ x: number, y: number, heading: number, speed: number }} actual a `positionAt` result
 * @param {number} multiplier the waiting multiplier
 * @returns {{ distance: number, accuracy: number, points: number, deadOn: boolean,
 *   along: number, across: number, leadMs: number }}
 */
export function scoreShot(tap, actual, multiplier) {
  const dx = tap.x - actual.x;
  const dy = tap.y - actual.y;
  const distance = Math.hypot(dx, dy);
  const deadOn = distance <= DEAD_ON;
  const accuracy = deadOn ? 1 : Math.max(0, 1 - distance / REACH) ** 1.3;
  const points = Math.round(100 * accuracy * multiplier) + (deadOn ? 50 : 0);
  const cos = Math.cos(actual.heading);
  const sin = Math.sin(actual.heading);
  const along = dx * cos + dy * sin;
  const across = -dx * sin + dy * cos;
  const leadMs = actual.speed === 0 ? 0 : Math.round((1000 * along) / actual.speed);
  return { distance, accuracy, points, deadOn, along, across, leadMs };
}

/**
 * Totals for a finished game. A lost plane is `null` in `shots`; the averages use only
 * non-null shots, are rounded to integers, and are `null` when there are none.
 * @param {({ points: number, deadOn: boolean, distance: number, leadMs: number } | null)[]} shots
 * @returns {{ total: number, hits: number, lost: number, deadOns: number, bestPoints: number,
 *   avgDistance: number | null, avgLeadMs: number | null }}
 */
export function summarize(shots) {
  let total = 0;
  let hits = 0;
  let lost = 0;
  let deadOns = 0;
  let bestPoints = 0;
  let distanceSum = 0;
  let leadSum = 0;
  let counted = 0;
  for (const shot of shots) {
    if (shot === null) {
      lost += 1;
      continue;
    }
    total += shot.points;
    if (shot.points > 0) hits += 1;
    if (shot.deadOn) deadOns += 1;
    if (shot.points > bestPoints) bestPoints = shot.points;
    distanceSum += shot.distance;
    leadSum += shot.leadMs;
    counted += 1;
  }
  return {
    total,
    hits,
    lost,
    deadOns,
    bestPoints,
    avgDistance: counted > 0 ? Math.round(distanceSum / counted) : null,
    avgLeadMs: counted > 0 ? Math.round(leadSum / counted) : null,
  };
}

/**
 * The highest rank `total` reaches, from `RANKS`.
 * @param {number} total points scored
 * @returns {{ name: string, min: number }}
 */
export function rankFor(total) {
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (total >= r.min) rank = r;
  }
  return rank;
}

/**
 * One short English sentence about the player's timing habit: no shots, ahead by
 * 60 ms or more, behind by 60 ms or more, or in sync.
 * @param {{ avgLeadMs: number | null }} summary a `summarize` result
 * @returns {string}
 */
export function readout(summary) {
  const ms = summary.avgLeadMs;
  if (ms === null) return 'No taps this time. The planes got away.';
  if (ms >= 60) return `You aim ${ms} ms ahead of the plane. Hold back a little.`;
  if (ms <= -60) return `You aim ${-ms} ms behind the plane. Push further ahead.`;
  return 'You move in sync with planes you cannot see.';
}