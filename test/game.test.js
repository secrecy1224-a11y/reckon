import test from 'node:test';
import assert from 'node:assert/strict';
import { createAutopilot } from '../src/autopilot.js';
import { createGame, flightTime, isHidden, tap, update } from '../src/game.js';
import { positionAt } from '../src/flight.js';
import { ROUNDS, buildRound, seededRng, worldFor } from '../src/waves.js';

const worlds = [worldFor(1600, 900), worldFor(390, 844)];

function playThrough(world, seed, error) {
  const rng = seededRng(seed);
  const game = createGame({ world, rng });
  const pilot = createAutopilot(rng, error ?? 0);
  let seconds = 0;
  while (!game.done) {
    update(game, 1 / 30);
    seconds += 1 / 30;
    if (error !== null) pilot(game);
    game.events.length = 0;
    assert.ok(seconds < 90, `seed ${seed} did not end`);
  }
  return { game, seconds };
}

test('every plane is fully hidden for a fair time in every round', () => {
  for (const world of worlds) {
    for (let seed = 1; seed <= 100; seed += 1) {
      const rng = seededRng(seed);
      for (let i = 0; i < ROUNDS; i += 1) {
        for (const { window, flight } of buildRound(i, world, rng).planes) {
          assert.ok(window, `round ${i + 1} seed ${seed} never hides`);
          assert.ok(window.enter > 0.8, 'the player sees the plane first');
          assert.ok(window.exit - window.enter > 1.5, 'time to think');
          assert.ok(window.exit < flight.duration, 'the plane comes out again');
        }
      }
    }
  }
});

test('400 games in a row end in 30 to 90 seconds with 13 results each', () => {
  for (const world of worlds) {
    for (let seed = 1; seed <= 100; seed += 1) {
      for (const error of [80, null]) {
        const { game, seconds } = playThrough(world, seed, error);
        assert.ok(seconds >= 30 && seconds <= 90, `${seconds}s`);
        assert.equal(game.shots.length, 13);
      }
    }
  }
});

test('a player who never taps scores 0 and still reaches the end', () => {
  const { game } = playThrough(worlds[0], 7, null);
  assert.equal(game.score, 0);
  assert.ok(game.shots.every((s) => s === null));
});

test('better aim scores higher', () => {
  const average = (error) => {
    let sum = 0;
    for (let seed = 1; seed <= 30; seed += 1) sum += playThrough(worlds[0], seed, error).game.score;
    return sum / 30;
  };
  assert.ok(average(20) > average(80));
  assert.ok(average(80) > average(200));
});

test('a tap before the cloud costs nothing, a tap on the hidden plane counts once', () => {
  const game = createGame({ world: worlds[0], rng: seededRng(3) });
  const [plane] = game.round.planes;
  update(game, 0.1);
  assert.equal(tap(game, { x: 800, y: 450 }), null);
  assert.equal(game.shots.length, 0);
  while (!isHidden(game, plane)) update(game, 1 / 60);
  const spot = positionAt(plane.flight, flightTime(game, plane));
  assert.equal(tap(game, spot).deadOn, true);
  assert.equal(tap(game, spot), null);
  assert.equal(game.shots.length, 1);
});

test('a frozen tab cannot skip ahead', () => {
  const game = createGame({ world: worlds[0], rng: seededRng(4) });
  update(game, 60);
  assert.ok(game.time <= 0.1);
});
