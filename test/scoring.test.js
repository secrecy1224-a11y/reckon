import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEAD_ON, PLANE_LENGTH, RANKS, REACH, multiplierAt, rankFor, readout, scoreShot, summarize,
} from '../src/scoring.js';

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} !~ ${b}`);

test('the constants follow the spec', () => {
  assert.equal(PLANE_LENGTH, 90);
  assert.equal(REACH, 288);
  assert.equal(DEAD_ON, 40.5);
  assert.deepEqual(RANKS.map((r) => r.min), [0, 600, 1200, 1900, 2600]);
});

test('multiplierAt rises 1 to 3 across the window and clamps outside', () => {
  const window = { enter: 1, exit: 4 };
  close(multiplierAt(1, window), 1);
  close(multiplierAt(2.5, window), 2);
  close(multiplierAt(4, window), 3);
  close(multiplierAt(-2, window), 1);
  close(multiplierAt(9, window), 3);
});

test('scoreShot: zero distance is dead on', () => {
  const actual = { x: 100, y: 100, heading: 0, speed: 100 };
  const shot = scoreShot({ x: 100, y: 100 }, actual, 2);
  close(shot.distance, 0);
  close(shot.accuracy, 1);
  assert.ok(shot.deadOn);
  assert.equal(shot.points, 250);
  close(shot.along, 0);
  close(shot.across, 0);
  close(shot.leadMs, 0);
});

test('scoreShot: the DEAD_ON edge still counts as dead on', () => {
  const actual = { x: 0, y: 0, heading: 0, speed: 100 };
  const edge = scoreShot({ x: DEAD_ON, y: 0 }, actual, 1);
  close(edge.distance, DEAD_ON);
  assert.ok(edge.deadOn);
  close(edge.accuracy, 1);
  assert.equal(edge.points, 150);
  const past = scoreShot({ x: DEAD_ON + 0.5, y: 0 }, actual, 1);
  assert.ok(!past.deadOn);
  close(past.accuracy, Math.max(0, 1 - (DEAD_ON + 0.5) / REACH) ** 1.3);
});

test('scoreShot: at and beyond REACH the shot scores nothing', () => {
  const actual = { x: 0, y: 0, heading: 0, speed: 100 };
  const reach = scoreShot({ x: REACH, y: 0 }, actual, 2);
  close(reach.accuracy, 0);
  assert.ok(!reach.deadOn);
  assert.equal(reach.points, 0);
  const beyond = scoreShot({ x: REACH + 100, y: 0 }, actual, 3);
  assert.equal(beyond.accuracy, 0);
  assert.equal(beyond.points, 0);
});

test('scoreShot: points round to whole numbers', () => {
  const shot = scoreShot({ x: 0, y: 0 }, { x: 0, y: 0, heading: 0, speed: 10 }, 1.234);
  assert.equal(shot.points, 173);
});

test('leadMs is positive ahead of the plane and negative behind it', () => {
  const right = { x: 0, y: 0, heading: 0, speed: 100 };
  close(scoreShot({ x: 30, y: 0 }, right, 1).leadMs, 300);
  close(scoreShot({ x: -30, y: 0 }, right, 1).leadMs, -300);
  // The heading decides: a plane flying left counts a tap to its left as ahead.
  const left = { x: 0, y: 0, heading: Math.PI, speed: 100 };
  close(scoreShot({ x: -30, y: 0 }, left, 1).leadMs, 300);
  close(scoreShot({ x: 30, y: 0 }, left, 1).leadMs, -300);
});

test('across projects on the heading rotated by +90 degrees', () => {
  const actual = { x: 0, y: 0, heading: 0, speed: 100 };
  close(scoreShot({ x: 0, y: 30 }, actual, 1).across, 30);
  close(scoreShot({ x: 0, y: -30 }, actual, 1).across, -30);
  close(scoreShot({ x: 30, y: 0 }, actual, 1).across, 0);
});

test('leadMs falls back to 0 when speed is 0', () => {
  const shot = scoreShot({ x: 30, y: 0 }, { x: 0, y: 0, heading: 0, speed: 0 }, 1);
  close(shot.leadMs, 0);
});

test('summarize counts lost planes and averages over shots only', () => {
  const shots = [
    { points: 120, deadOn: true, distance: 10, leadMs: 50 },
    null,
    { points: 0, deadOn: false, distance: 300, leadMs: -40 },
    { points: 200, deadOn: false, distance: 20, leadMs: 30 },
  ];
  const summary = summarize(shots);
  assert.equal(summary.total, 320);
  assert.equal(summary.hits, 2);
  assert.equal(summary.lost, 1);
  assert.equal(summary.deadOns, 1);
  assert.equal(summary.bestPoints, 200);
  assert.equal(summary.avgDistance, 110);
  assert.equal(summary.avgLeadMs, 13);
});

test('summarize with no shots has no totals and null averages', () => {
  const empty = summarize([]);
  assert.equal(empty.total, 0);
  assert.equal(empty.hits, 0);
  assert.equal(empty.lost, 0);
  assert.equal(empty.deadOns, 0);
  assert.equal(empty.bestPoints, 0);
  assert.equal(empty.avgDistance, null);
  assert.equal(empty.avgLeadMs, null);
  const allLost = summarize([null, null]);
  assert.equal(allLost.lost, 2);
  assert.equal(allLost.total, 0);
  assert.equal(allLost.avgDistance, null);
  assert.equal(allLost.avgLeadMs, null);
});

test('rankFor covers every rank boundary', () => {
  assert.equal(rankFor(0).name, 'Passenger');
  assert.equal(rankFor(599).name, 'Passenger');
  assert.equal(rankFor(600).name, 'Spotter');
  assert.equal(rankFor(1199).name, 'Spotter');
  assert.equal(rankFor(1200).name, 'Navigator');
  assert.equal(rankFor(1899).name, 'Navigator');
  assert.equal(rankFor(1900).name, 'Pathfinder');
  assert.equal(rankFor(2599).name, 'Pathfinder');
  assert.equal(rankFor(2600).name, 'Oracle');
  assert.equal(rankFor(9999).name, 'Oracle');
});

test('readout covers all four branches', () => {
  assert.match(readout({ avgLeadMs: null }), /no shots/i);
  assert.match(readout({ avgLeadMs: 60 }), /ahead by 60 ms/);
  assert.match(readout({ avgLeadMs: 150 }), /ahead by 150 ms/);
  assert.match(readout({ avgLeadMs: -60 }), /behind by 60 ms/);
  assert.match(readout({ avgLeadMs: -250 }), /behind by 250 ms/);
  assert.match(readout({ avgLeadMs: 0 }), /in sync/i);
  assert.match(readout({ avgLeadMs: 59 }), /in sync/i);
  assert.match(readout({ avgLeadMs: -59 }), /in sync/i);
});