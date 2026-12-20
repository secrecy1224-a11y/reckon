import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenWindow, isCovered, positionAt, progressAt } from '../src/flight.js';

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} !~ ${b}`);

/** Chord slope of the path at `t`, clamped at the flight edges. */
function numericVelocity(flight, t) {
  const h = 1e-4;
  const lo = Math.max(0, t - h);
  const hi = Math.min(flight.duration, t + h);
  const a = positionAt(flight, lo);
  const b = positionAt(flight, hi);
  return { vx: (b.x - a.x) / (hi - lo), vy: (b.y - a.y) / (hi - lo) };
}

function assertMatchesDerivative(flight, t) {
  const { heading, speed } = positionAt(flight, t);
  const { vx, vy } = numericVelocity(flight, t);
  const numHeading = Math.atan2(vy, vx);
  const turn = Math.abs(Math.atan2(Math.sin(heading - numHeading), Math.cos(heading - numHeading)));
  assert.ok(turn < 1e-2, `heading at t=${t}: ${heading} vs ${numHeading}`);
  const numSpeed = Math.hypot(vx, vy);
  assert.ok(Math.abs(speed - numSpeed) <= 1e-2 * Math.max(1, numSpeed), `speed at t=${t}: ${speed} vs ${numSpeed}`);
}

test('line: start, middle and end land on from, the midpoint and to', () => {
  const flight = { kind: 'line', from: { x: 100, y: 100 }, to: { x: 400, y: 500 }, duration: 3 };
  const start = positionAt(flight, 0);
  close(start.x, 100);
  close(start.y, 100);
  const mid = positionAt(flight, 1.5);
  close(mid.x, 250);
  close(mid.y, 300);
  const end = positionAt(flight, 3);
  close(end.x, 400);
  close(end.y, 500);
});

test('arc: start, middle and end sit on the circle, direction follows the sweep', () => {
  const flight = { kind: 'arc', center: { x: 300, y: 300 }, radius: 100, startAngle: -Math.PI / 2, endAngle: Math.PI / 2, duration: 2 };
  const start = positionAt(flight, 0);
  close(start.x, 300);
  close(start.y, 200);
  const mid = positionAt(flight, 1);
  close(mid.x, 400);
  close(mid.y, 300);
  const end = positionAt(flight, 2);
  close(end.x, 300);
  close(end.y, 400);
  // The other sweep direction runs the same circle the other way.
  const flipped = { ...flight, startAngle: Math.PI / 2, endAngle: -Math.PI / 2 };
  const midFlipped = positionAt(flipped, 1);
  close(midFlipped.x, 400);
  close(midFlipped.y, 300);
});

test('wave: start, middle and end land on the base line, the bulge sits on the normal', () => {
  const flight = { kind: 'wave', from: { x: 0, y: 0 }, to: { x: 600, y: 0 }, amplitude: 60, cycles: 1, duration: 4 };
  const start = positionAt(flight, 0);
  close(start.x, 0);
  close(start.y, 0);
  // At u = 1/4 the sine peaks at +1 along the normal (-dy, dx)/length = (0, 1).
  const quarter = positionAt(flight, 1);
  close(quarter.x, 150);
  close(quarter.y, 60);
  const mid = positionAt(flight, 2);
  close(mid.x, 300);
  close(mid.y, 0, 1e-9);
  const threeQuarters = positionAt(flight, 3);
  close(threeQuarters.x, 450);
  close(threeQuarters.y, -60);
  const end = positionAt(flight, 4);
  close(end.x, 600);
  close(end.y, 0, 1e-9);
});

test('heading and speed match the numeric derivative for every kind', () => {
  const flights = [
    { kind: 'line', from: { x: 0, y: 0 }, to: { x: 600, y: -200 }, duration: 4, accel: 0.5 },
    { kind: 'arc', center: { x: 300, y: 300 }, radius: 120, startAngle: -Math.PI / 2, endAngle: Math.PI / 2, duration: 3 },
    { kind: 'arc', center: { x: 300, y: 300 }, radius: 120, startAngle: Math.PI / 2, endAngle: -Math.PI / 2, duration: 3 },
    { kind: 'wave', from: { x: 50, y: 400 }, to: { x: 650, y: 300 }, amplitude: 55, cycles: 1.5, duration: 4, accel: -0.4 },
  ];
  for (const flight of flights) {
    for (const t of [0, flight.duration * 0.25, flight.duration * 0.5, flight.duration * 0.75, flight.duration]) {
      assertMatchesDerivative(flight, t);
    }
  }
});

test('accel bends progress: positive starts slow and ends fast, negative the other way', () => {
  const base = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 1000, y: 0 }, duration: 4 };
  close(progressAt(base, 2), 0.5);
  const fast = { ...base, accel: 0.6 };
  const slow = { ...base, accel: -0.6 };
  close(progressAt(fast, 0), 0);
  close(progressAt(fast, 4), 1);
  close(progressAt(slow, 0), 0);
  close(progressAt(slow, 4), 1);
  close(progressAt(fast, 2), 0.35);
  close(progressAt(slow, 2), 0.65);
  // With positive accel the last quarter covers more ground than the first.
  const firstQuarter = progressAt(fast, 1) - progressAt(fast, 0);
  const lastQuarter = progressAt(fast, 4) - progressAt(fast, 3);
  assert.ok(lastQuarter > firstQuarter);
  assert.ok(positionAt(fast, 3.9).speed > positionAt(fast, 0.1).speed);
  assert.ok(positionAt(slow, 3.9).speed < positionAt(slow, 0.1).speed);
});

test('progress and position clamp outside [0, duration]', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 100, y: 0 }, duration: 2 };
  close(progressAt(flight, -5), 0);
  close(progressAt(flight, 7), 1);
  const before = positionAt(flight, -5);
  const start = positionAt(flight, 0);
  close(before.x, start.x);
  close(before.y, start.y);
  close(before.heading, start.heading);
  close(before.speed, start.speed);
  const after = positionAt(flight, 7);
  const end = positionAt(flight, 2);
  close(after.x, end.x);
  close(after.y, end.y);
  close(after.heading, end.heading);
  close(after.speed, end.speed);
});

test('an unknown kind throws a RangeError', () => {
  assert.throws(() => positionAt({ kind: 'spiral', duration: 1 }, 0), RangeError);
  assert.throws(() => positionAt({ duration: 1 }, 0), RangeError);
});

test('isCovered: inside, on the edge, and with a margin', () => {
  const puffs = [{ x: 0, y: 0, r: 10 }];
  assert.ok(isCovered({ x: 0, y: 0 }, puffs));
  assert.ok(isCovered({ x: 6, y: 8 }, puffs));
  assert.ok(!isCovered({ x: 10.001, y: 0 }, puffs));
  assert.ok(isCovered({ x: 8, y: 0 }, puffs, 2));
  assert.ok(!isCovered({ x: 9, y: 0 }, puffs, 2));
});

test('hiddenWindow: no cover at all returns null', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 120, y: 0 }, duration: 1 };
  assert.equal(hiddenWindow(flight, [{ x: 0, y: 500, r: 10 }]), null);
  assert.equal(hiddenWindow(flight, []), null);
});

test('hiddenWindow: normal cover refines both edges to within 1 ms', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 120, y: 0 }, duration: 1 };
  // Covered while |x - 60| <= 20, that is t in [1/3, 2/3].
  const window = hiddenWindow(flight, [{ x: 60, y: 0, r: 20 }]);
  assert.ok(window);
  assert.ok(Math.abs(window.enter - 1 / 3) <= 0.001, `enter ${window.enter}`);
  assert.ok(Math.abs(window.exit - 2 / 3) <= 0.001, `exit ${window.exit}`);
  // A margin shrinks the effective radius, so the window narrows to t in [5/12, 7/12].
  const tight = hiddenWindow(flight, [{ x: 60, y: 0, r: 20 }], 10);
  assert.ok(tight);
  assert.ok(Math.abs(tight.enter - 5 / 12) <= 0.001, `enter ${tight.enter}`);
  assert.ok(Math.abs(tight.exit - 7 / 12) <= 0.001, `exit ${tight.exit}`);
});

test('hiddenWindow: edges between scan samples are still refined to 1 ms', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 120, y: 0 }, duration: 1 };
  // Covered while |x - 60.5| <= 20, that is t in [40.5/120, 80.5/120]: neither edge
  // lands on a 1/120 s scan sample, so both refinements must run.
  const window = hiddenWindow(flight, [{ x: 60.5, y: 0, r: 20 }]);
  assert.ok(window);
  assert.ok(Math.abs(window.enter - 40.5 / 120) <= 0.001, `enter ${window.enter}`);
  assert.ok(Math.abs(window.exit - 80.5 / 120) <= 0.001, `exit ${window.exit}`);
  // The old bug left `enter` on the raw grid one scan step late.
  assert.notEqual(window.enter, 41 / 120);
});

test('hiddenWindow: cover from t = 0 keeps enter at 0', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 120, y: 0 }, duration: 1 };
  // Covered while x <= 30, that is t in [0, 1/4].
  const window = hiddenWindow(flight, [{ x: 0, y: 0, r: 30 }]);
  assert.ok(window);
  close(window.enter, 0);
  assert.ok(Math.abs(window.exit - 0.25) <= 0.001, `exit ${window.exit}`);
});

test('hiddenWindow: cover until the end exits at duration', () => {
  const flight = { kind: 'line', from: { x: 0, y: 0 }, to: { x: 120, y: 0 }, duration: 1 };
  // Covered while x >= 70, that is t in [7/12, 1].
  const window = hiddenWindow(flight, [{ x: 120, y: 0, r: 50 }]);
  assert.ok(window);
  assert.ok(Math.abs(window.enter - 7 / 12) <= 0.001, `enter ${window.enter}`);
  assert.equal(window.exit, flight.duration);
});