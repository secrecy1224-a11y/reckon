import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKED_TAGS, cleanTag, createLeaderboard } from '../src/leaderboard.js';

/** A small in-memory stand-in for localStorage. */
function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

/** A clock the test can move between local dates. */
function clock(first) {
  let current = first;
  return { now: () => current, set: (d) => { current = d; } };
}

const day1 = new Date(2026, 11, 21, 10, 0, 0);
const day2 = new Date(2026, 11, 22, 10, 0, 0);
const key1 = 'reckon:board:2026-12-21';
const key2 = 'reckon:board:2026-12-22';

test('cleanTag uppercases, filters, cuts, pads and blocks', () => {
  assert.equal(cleanTag('abc'), 'ABC');
  assert.equal(cleanTag('a1b2c3'), 'A1B');
  assert.equal(cleanTag('ab'), 'ABA');
  assert.equal(cleanTag(''), 'AAA');
  assert.equal(cleanTag('x!y z?'), 'XYZ');
  assert.equal(cleanTag('abcdef'), 'ABC');
  assert.equal(cleanTag(123), '123');
  for (const blocked of BLOCKED_TAGS) {
    assert.equal(cleanTag(blocked), 'AAA');
    assert.equal(cleanTag(blocked.toLowerCase()), 'AAA');
    assert.equal(cleanTag(` ${blocked.toLowerCase()}! `), 'AAA');
  }
});

test('top() keeps entries best first and ties in entry order', () => {
  const board = createLeaderboard({ storage: fakeStorage(), now: clock(day1).now });
  assert.equal(board.add({ tag: 'abc', score: 100 }).rank, 1);
  assert.equal(board.add({ tag: 'def', score: 100 }).rank, 2);
  assert.equal(board.add({ tag: 'ghi', score: 150 }).rank, 1);
  const top = board.top();
  assert.deepEqual(top.map((e) => e.score), [150, 100, 100]);
  assert.deepEqual(top.map((e) => e.tag), ['GHI', 'ABC', 'DEF']);
});

test('the limit caps both the rank and the top list', () => {
  const board = createLeaderboard({ storage: fakeStorage(), now: clock(day1).now, limit: 3 });
  assert.equal(board.add({ tag: 'aaa', score: 100 }).rank, 1);
  assert.equal(board.add({ tag: 'bbb', score: 90 }).rank, 2);
  assert.equal(board.add({ tag: 'ccc', score: 80 }).rank, 3);
  assert.equal(board.add({ tag: 'ddd', score: 70 }).rank, null);
  assert.equal(board.add({ tag: 'eee', score: 95 }).rank, 2);
  const top = board.top();
  assert.equal(top.length, 3);
  assert.deepEqual(top.map((e) => e.score), [100, 95, 90]);
});

test('add stores the cleaned tag, the score and an ISO time under today\'s key', () => {
  const storage = fakeStorage();
  const board = createLeaderboard({ storage, now: clock(day1).now });
  const { entry } = board.add({ tag: 'ab', score: 42, summary: { total: 42 }, shots: [] });
  assert.equal(entry.tag, 'ABA');
  assert.equal(entry.score, 42);
  assert.equal(entry.at, day1.toISOString());
  assert.deepEqual(entry.summary, { total: 42 });
  assert.deepEqual(entry.shots, []);
  assert.ok(storage.map.has(key1), 'the board lives under reckon:board:YYYY-MM-DD');
  assert.deepEqual(JSON.parse(storage.getItem(key1)), [entry]);
});

test('bad scores throw a RangeError', () => {
  const board = createLeaderboard({ storage: fakeStorage(), now: clock(day1).now });
  assert.throws(() => board.add({ tag: 'ab', score: -1 }), RangeError);
  assert.throws(() => board.add({ tag: 'ab', score: NaN }), RangeError);
  assert.throws(() => board.add({ tag: 'ab', score: Infinity }), RangeError);
  assert.throws(() => board.add({ tag: 'ab', score: '10' }), RangeError);
  assert.throws(() => board.add({ tag: 'ab' }), RangeError);
  assert.throws(() => board.wouldRank(-1), RangeError);
  assert.throws(() => board.wouldRank('10'), RangeError);
  assert.equal(board.add({ tag: 'ab', score: 0 }).rank, 1);
});

test('wouldRank agrees with the rank add returns', () => {
  const board = createLeaderboard({ storage: fakeStorage(), now: clock(day1).now, limit: 3 });
  for (const score of [50, 10, 40, 30, 60, 5]) {
    const expected = board.wouldRank(score);
    const { rank } = board.add({ tag: 'ab', score });
    assert.equal(rank, expected, `score ${score}`);
  }
});

test('corrupt or foreign JSON counts as an empty board and never throws', () => {
  const storage = fakeStorage();
  const board = createLeaderboard({ storage, now: clock(day1).now });
  for (const junk of ['{not json', '{"foreign": true}', '[1, 2, 3]', 'null', '"a string"', undefined]) {
    if (junk === undefined) storage.map.delete(key1);
    else storage.setItem(key1, junk);
    assert.deepEqual(board.top(), [], String(junk));
    assert.equal(board.wouldRank(10), 1, String(junk));
  }
  assert.equal(board.add({ tag: 'abc', score: 10 }).rank, 1);
  assert.deepEqual(board.top().map((e) => e.score), [10]);
  assert.equal(JSON.parse(storage.getItem(key1)).length, 1);
});

test('partial entries with a missing timestamp or a bad score count as corrupt', () => {
  const storage = fakeStorage();
  const board = createLeaderboard({ storage, now: clock(day1).now });
  // Hand-edited or half-written storage must not survive the corrupt-data rule.
  storage.setItem(key1, JSON.stringify([
    { score: 5 },
    { score: 7, at: 123 },
    { score: NaN, at: '2026-12-21T10:00:00.000Z' },
  ]));
  assert.deepEqual(board.top(), []);
  assert.equal(board.wouldRank(10), 1);
  // A well-formed entry still counts.
  storage.setItem(key1, JSON.stringify([
    { score: 5 },
    { score: 7, at: '2026-12-21T10:00:00.000Z', tag: 'ABC' },
  ]));
  assert.deepEqual(board.top().map((e) => e.score), [7]);
});

test('storage that throws on read still lets the board work', () => {
  const storage = fakeStorage();
  storage.getItem = () => {
    throw new Error('private mode');
  };
  const board = createLeaderboard({ storage, now: clock(day1).now });
  assert.deepEqual(board.top(), []);
  assert.equal(board.add({ tag: 'abc', score: 10 }).rank, 1);
  assert.equal(board.add({ tag: 'def', score: 20 }).rank, 1);
  assert.deepEqual(board.top().map((e) => e.score), [20, 10]);
});

test('storage that throws on write keeps the board in memory', () => {
  const storage = fakeStorage();
  storage.setItem = () => {
    throw new Error('quota exceeded');
  };
  const board = createLeaderboard({ storage, now: clock(day1).now });
  assert.equal(board.add({ tag: 'abc', score: 10 }).rank, 1);
  assert.equal(board.add({ tag: 'def', score: 30 }).rank, 1);
  assert.equal(storage.getItem(key1), null, 'nothing was persisted');
  assert.deepEqual(board.top().map((e) => e.score), [30, 10]);
  assert.equal(board.wouldRank(35), 1);
  assert.equal(board.wouldRank(20), 2);
  assert.equal(board.wouldRank(5), 3);
});

test('boards roll over at the day change and clearToday leaves other days alone', () => {
  const storage = fakeStorage();
  const ref = clock(day1);
  const board = createLeaderboard({ storage, now: ref.now });
  board.add({ tag: 'abc', score: 100 });
  ref.set(day2);
  assert.deepEqual(board.top(), [], 'a new day starts empty');
  assert.ok(storage.map.has(key1));
  board.add({ tag: 'def', score: 50 });
  assert.deepEqual(JSON.parse(storage.getItem(key1)).map((e) => e.score), [100]);
  board.clearToday();
  assert.equal(storage.getItem(key2), null, 'only the day board is removed');
  assert.notEqual(storage.getItem(key1), null);
  assert.deepEqual(board.top(), []);
  ref.set(day1);
  assert.deepEqual(board.top().map((e) => e.score), [100], 'yesterday survives');
});

test('two boards sharing one storage see each other\'s adds and clears', () => {
  const storage = fakeStorage();
  const now = clock(day1).now;
  const a = createLeaderboard({ storage, now });
  const b = createLeaderboard({ storage, now });
  a.add({ tag: 'aaa', score: 100 });
  assert.deepEqual(b.top().map((e) => e.score), [100], 'an add in one board is seen by the other');
  b.add({ tag: 'bbb', score: 200 });
  assert.deepEqual(a.top().map((e) => e.score), [200, 100], 'an add in the other is seen by the first');
  a.clearToday();
  assert.deepEqual(b.top(), [], 'a clear in one board is seen by the other');
  assert.deepEqual(a.top(), [], 'and nothing comes back after a clear');
});

test('at most limit entries are stored, so a long booth day stays small', () => {
  const storage = fakeStorage();
  const board = createLeaderboard({ storage, now: clock(day1).now, limit: 3 });
  for (let score = 0; score < 30; score += 1) board.add({ tag: `t${score}`, score });
  const stored = JSON.parse(storage.getItem(key1));
  assert.ok(stored.length <= 3, 'storage never grows past the limit');
  assert.deepEqual(stored.map((e) => e.score), [29, 28, 27]);
  assert.deepEqual(board.top().map((e) => e.score), [29, 28, 27]);
});