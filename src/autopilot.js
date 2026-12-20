// Plays the game by itself for the attract screen and for soak tests.
import { positionAt } from './flight.js';
import { flightTime, isHidden, tap } from './game.js';

/** `error` is the size of its aiming mistakes in world units. */
export function createAutopilot(rng, error = 60) {
  const plans = new WeakMap();
  return (game) => {
    for (const plane of game.round.planes) {
      if (!isHidden(game, plane)) continue;
      if (!plans.has(plane)) {
        plans.set(plane, {
          when: 0.45 + rng() * 0.4,
          dx: (rng() - 0.5) * 2 * error,
          dy: (rng() - 0.5) * 2 * error,
        });
      }
      const plan = plans.get(plane);
      const t = flightTime(game, plane);
      const { enter, exit } = plane.window;
      if ((t - enter) / (exit - enter) < plan.when) continue;
      const p = positionAt(plane.flight, t);
      return tap(game, { x: p.x + plan.dx, y: p.y + plan.dy });
    }
    return null;
  };
}
