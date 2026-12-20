// One game as a pure state machine: no DOM, no clock. The page calls update() and tap().
import { positionAt } from './flight.js';
import { multiplierAt, scoreShot, summarize } from './scoring.js';
import { ROUNDS, buildRound } from './waves.js';

const INTRO = 0.35;
const REVEAL = 1.15;

/** Time of the plane's own flight, which starts after its delay. */
export const flightTime = (game, plane) => game.time - INTRO - plane.delay;

/** True while the plane is fully inside its cloud and has not been shot at. */
export function isHidden(game, plane) {
  const t = flightTime(game, plane);
  return plane.status === 'flying' && t >= plane.window.enter && t < plane.window.exit;
}

export function createGame({ world, rng }) {
  return {
    world, rng, round: buildRound(0, world, rng), time: 0, settledAt: null,
    score: 0, shots: [], done: false, events: [],
  };
}

function settle(game) {
  if (game.settledAt === null && game.round.planes.every((p) => p.status !== 'flying')) {
    game.settledAt = game.time;
  }
}

/** Advances by `dt` seconds. Long stalls are cut so a frozen tab cannot skip a round. */
export function update(game, dt) {
  if (game.done) return;
  game.time += Math.min(Math.max(dt, 0), 0.1);
  for (const plane of game.round.planes) {
    const t = flightTime(game, plane);
    if (plane.status !== 'flying') continue;
    if (!plane.entered && t >= plane.window.enter) {
      plane.entered = true;
      game.events.push({ type: 'enter', plane });
    }
    if (t >= plane.window.exit) {
      plane.status = 'lost';
      game.shots.push(null);
      game.events.push({ type: 'lost', plane });
    }
  }
  settle(game);
  if (game.settledAt !== null && game.time - game.settledAt >= REVEAL) nextRound(game);
}

function nextRound(game) {
  const index = game.round.index + 1;
  if (index >= ROUNDS) {
    game.done = true;
    game.events.push({ type: 'done', summary: summarize(game.shots) });
    return;
  }
  game.round = buildRound(index, game.world, game.rng);
  game.time = 0;
  game.settledAt = null;
  game.events.push({ type: 'round', index });
}

/** Handles a tap in world units. Only hidden planes can be shot; the nearest one is taken. */
export function tap(game, point) {
  if (game.done) return null;
  let best = null;
  for (const plane of game.round.planes) {
    if (!isHidden(game, plane)) continue;
    const actual = positionAt(plane.flight, flightTime(game, plane));
    const distance = Math.hypot(point.x - actual.x, point.y - actual.y);
    if (!best || distance < best.distance) best = { plane, actual, distance };
  }
  if (!best) {
    if (game.settledAt === null) game.events.push({ type: 'early', point });
    return null;
  }
  const { plane, actual } = best;
  const t = flightTime(game, plane);
  const multiplier = multiplierAt(t, plane.window);
  const result = scoreShot(point, actual, multiplier);
  plane.status = 'shot';
  plane.shot = { ...result, multiplier, tap: { x: point.x, y: point.y }, actual, at: game.time };
  game.score += result.points;
  game.shots.push(result);
  game.events.push({ type: 'shot', plane, shot: plane.shot });
  settle(game);
  return plane.shot;
}

/** Takes the queued events. The page turns them into sound and motion. */
export function drainEvents(game) {
  return game.events.splice(0);
}
