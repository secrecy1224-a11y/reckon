# RECKON module contracts

A paper plane crosses the sky and flies into a cloud. The player taps the spot where they
believe the hidden plane is **right now**. Waiting longer raises the multiplier, but the
guess gets harder. A plane that leaves the cloud before the tap is lost.

Distances are world units, angles are radians, times are seconds. The y axis points down.

## `src/flight.js`

A flight is a plain object with `duration` (seconds, > 0) and a `kind`:

| kind | extra fields | path |
| --- | --- | --- |
| `line` | `from: {x, y}`, `to: {x, y}` | straight |
| `arc` | `center: {x, y}`, `radius`, `startAngle`, `endAngle` | along a circle, angle interpolated linearly; direction follows the sign of `endAngle - startAngle` |
| `wave` | `from`, `to`, `amplitude`, `cycles` | the line from `from` to `to` plus `amplitude * sin(2π * cycles * u)` along the unit normal `(-dy, dx) / length` |

Optional `accel` in `[-0.9, 0.9]` (default 0) bends progress: for raw progress
`p = t / duration`, use `u = p + accel * p * (p - 1)`. Positive accel starts slow and ends fast.

- `progressAt(flight, t)` returns `u`. Clamp `t` to `[0, duration]` first.
- `positionAt(flight, t)` returns `{ x, y, heading, speed }`. `heading` is `atan2` of the
  velocity; `speed` is the velocity magnitude in units per second. Compute the velocity
  analytically, not by finite differences. An unknown `kind` throws a `RangeError`.
- `isCovered(point, puffs, margin = 0)` is true when `point` lies inside any puff, where a
  puff is `{ x, y, r }`, and "inside" means distance `<= r - margin`.
- `hiddenWindow(flight, puffs, margin = 0)` returns `{ enter, exit }`: the first time the
  plane becomes covered and the time it is next uncovered. Scan in steps of 1/120 s, then
  refine both edges by bisection to within 1 ms. If the plane is never covered return
  `null`. If it is still covered at the end, `exit` is `duration`.

## `src/scoring.js`

- `PLANE_LENGTH = 90`, `REACH = 3.2 * PLANE_LENGTH`, `DEAD_ON = 0.45 * PLANE_LENGTH`.
- `multiplierAt(t, window)` rises linearly from 1 at `window.enter` to 3 at `window.exit`,
  clamped outside.
- `scoreShot(tap, actual, multiplier)` where `actual` is the result of `positionAt` returns
  `{ distance, accuracy, points, deadOn, along, across, leadMs }`:
  - `accuracy = max(0, 1 - distance / REACH) ** 1.3`, but exactly 1 when `distance <= DEAD_ON`.
  - `points = round(100 * accuracy * multiplier)`, plus 50 when dead on.
  - `along` is the tap offset projected on the heading (positive = ahead of the plane),
    `across` is the offset projected on the heading rotated by +90° (`(-sin, cos)`).
  - `leadMs = round(1000 * along / speed)`, or 0 when `speed` is 0.
- `summarize(shots)` takes a list of shots, where a lost plane is `null`, and returns
  `{ total, hits, lost, deadOns, bestPoints, avgDistance, avgLeadMs }`. `hits` counts shots
  with `points > 0`. The averages use only non-null shots and are rounded to integers; they
  are `null` when there are none.
- `rankFor(total)` returns `{ name, min }`, the highest rank reached, from the exported
  `RANKS`, sorted ascending: 0 `Passenger`, 600 `Spotter`, 1200 `Navigator`, 1900 `Pathfinder`,
  2600 `Oracle`.
- `readout(summary)` returns one short English sentence about the player's habit: no shots,
  ahead by 60 ms or more, behind by 60 ms or more, or in sync. It must contain the number of
  milliseconds for the ahead and behind cases.

## `src/leaderboard.js`

Local only. `createLeaderboard({ storage, now, limit = 10 })`, where `storage` has the
`getItem` / `setItem` / `removeItem` methods of `localStorage` and `now()` returns a `Date`.

- Entries are stored as JSON under `reckon:board:YYYY-MM-DD`, using the local date of `now()`.
- `cleanTag(raw)` (a named export) uppercases, keeps only A–Z and 0–9, cuts to 3 characters
  and pads with `A`. Tags on the small exported `BLOCKED_TAGS` set become `AAA`.
- `add({ tag, score, summary, shots })` stores a finished game and returns
  `{ rank, entry }`. `rank` is 1-based, or `null` if it did not make the top `limit`. Ties
  rank below the earlier entry. Scores must be finite numbers `>= 0`, otherwise `RangeError`.
  `entry` is `{ tag, score, at, summary, shots }`, with `at` as an ISO string.
- `top()` returns today's entries, best first, at most `limit`. Corrupt or foreign data in
  storage counts as an empty board and never throws.
- `wouldRank(score)` returns the rank the score would get, or `null`.
- `clearToday()` removes only today's board.
- If `storage` throws (private mode, quota), the board keeps working in memory.
