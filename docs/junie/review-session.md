# Session transcript

## User

Review this whole repository as a senior engineer before its public release at an event booth. Read every file in src/, index.html, board.html, sw.js, style.css, scripts/serve.js and test/. Look for real defects a visitor or booth operator could hit: wrong results, states the game can get stuck in, input problems on touch screens, memory or timer growth over a day of nonstop play, stale or wrong leaderboard data, offline failures, accessibility blockers. Do not report style preferences. Write the result to docs/REVIEW.md: a table with severity, file and line, the concrete way to trigger it, and the suggested fix, most severe first, at most 8 rows, and only defects you confirmed in the code. Change no other file.

### Searched **/*

```text
.gitignore
.junie\guidelines.md
LICENSE
README.md
assets\fonts\BigShoulders.ttf
assets\fonts\OFL.txt
assets\icon.svg
assets\sound-off.svg
assets\sound-on.svg
board.html
docs\SPEC.md
index.html
manifest.webmanifest
package.json
scripts\serve.js
src\audio.js
src\autopilot.js
src\board.js
src\flight.js
src\game.js
src\leaderboard.js
src\main.js
src\render.js
src\scoring.js
src\waves.js
style.css
sw.js
test\flight.test.js
test\game.test.js
test\leaderboard.test.js
test\scoring.test.js
```

### Read docs\SPEC.md

### Read src\flight.js

### Read src\scoring.js

### Read src\leaderboard.js

### Read src\game.js

### Read src\waves.js

### Read src\main.js [1-231]

### Read src\render.js [1-333]

### Read src\board.js

### Read src\audio.js

### Read src\autopilot.js

### Read index.html

### Read board.html

### Read sw.js

### Read scripts\serve.js

### Read style.css

### Read test\game.test.js

### Read test\flight.test.js

### Read test\leaderboard.test.js

### Read test\scoring.test.js

### Read manifest.webmanifest

## Thinking

Now let me verify my suspicion about `hiddenWindow`'s enter-edge refinement with a quick script, and run the test suite:

### Ran node -e "import('./src/flight.js').then(m => { const flight = { kind: 'line', from: {x:0,y:0}, to: {x:120,y:0}, duration: 1 }; const w = m.hiddenWindow(flight, [{x:60.5,y:0,r:20}]); console.log('true enter = 40.5/120 =', 40.5/120); console.log('got enter =', w.enter, 'error =', Math.abs(w.enter - 40.5/120)); console.log('true exit = 80.5/120 =', 80.5/120); console.log('got exit =', w.exit, 'error =', Math.abs(w.exit - 80.5/120)); })"

```text
true enter = 40.5/120 = 0.3375
got enter = 0.3416666666666669 error = 0.004166666666666874
true exit = 80.5/120 = 0.6708333333333333
got exit = 0.6713541666666667 error = 0.0005208333333334147
```

## Thinking

Confirmed: the `enter` edge is off by 4.2 ms (> 1 ms spec) while `exit` refines fine — the enter bisection bracket is inverted. Let me run the test suite and check the README:

### Ran node --test

```text
✔ line: start, middle and end land on from, the midpoint and to (0.5035ms)
✔ arc: start, middle and end sit on the circle, direction follows the sweep (0.0812ms)
✔ wave: start, middle and end land on the base line, the bulge sits on the normal (0.1019ms)
✔ heading and speed match the numeric derivative for every kind (11.0385ms)
✔ accel bends progress: positive starts slow and ends fast, negative the other way (0.1089ms)
✔ progress and position clamp outside [0, duration] (0.0563ms)
✔ an unknown kind throws a RangeError (0.1985ms)
✔ isCovered: inside, on the edge, and with a margin (0.0687ms)
✔ hiddenWindow: no cover at all returns null (0.2479ms)
✔ hiddenWindow: normal cover refines both edges to within 1 ms (0.1721ms)
✔ hiddenWindow: cover from t = 0 keeps enter at 0 (0.0679ms)
✔ hiddenWindow: cover until the end exits at duration (0.5169ms)
✔ every plane is fully hidden for a fair time in every round (308.7108ms)
✔ 400 games in a row end in 30 to 90 seconds with 13 results each (605.9983ms)
✔ a player who never taps scores 0 and still reaches the end (1.9235ms)
✔ better aim scores higher (206.3053ms)
✔ a tap before the cloud costs nothing, a tap on the hidden plane counts once (0.3087ms)
✔ a frozen tab cannot skip ahead (0.1663ms)
✔ cleanTag uppercases, filters, cuts, pads and blocks (0.5006ms)
✔ top() keeps entries best first and ties in entry order (0.6115ms)
✔ the limit caps both the rank and the top list (0.5204ms)
✔ add stores the cleaned tag, the score and an ISO time under today's key (0.1596ms)
✔ bad scores throw a RangeError (0.279ms)
✔ wouldRank agrees with the rank add returns (0.1051ms)
✔ corrupt or foreign JSON counts as an empty board and never throws (0.1259ms)
✔ storage that throws on read still lets the board work (0.0754ms)
✔ storage that throws on write keeps the board in memory (0.1479ms)
✔ boards roll over at the day change and clearToday leaves other days alone (0.1762ms)
✔ two boards sharing one storage see each other's adds and clears (0.0725ms)
✔ at most limit entries are stored, so a long booth day stays small (0.2478ms)
✔ the constants follow the spec (0.6594ms)
✔ multiplierAt rises 1 to 3 across the window and clamps outside (0.0993ms)
✔ scoreShot: zero distance is dead on (0.0824ms)
✔ scoreShot: the DEAD_ON edge still counts as dead on (0.0569ms)
✔ scoreShot: at and beyond REACH the shot scores nothing (0.5513ms)
✔ scoreShot: points round to whole numbers (0.1129ms)
✔ leadMs is positive ahead of the plane and negative behind it (0.1138ms)
✔ across projects on the heading rotated by +90 degrees (0.0462ms)
✔ leadMs falls back to 0 when speed is 0 (0.0442ms)
✔ summarize counts lost planes and averages over shots only (0.1278ms)
✔ summarize with no shots has no totals and null averages (0.0473ms)
✔ rankFor covers every rank boundary (0.0452ms)
✔ readout covers all four branches (0.1152ms)
ℹ tests 43
ℹ suites 0
ℹ pass 43
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1185.4162
```

### Read package.json

### Read README.md

## Thinking

All 43 tests pass. Now let me smoke-test the server and confirm two more suspected defects before writing the review:

### Ran node scripts/serve.js 4199

```text
RECKON: http://localhost:4199/   leaderboard: http://localhost:4199/board.html
```

### Ran try { (Invoke-WebRequest -Uri 'http://localhost:4199/' -UseBasicParsing -TimeoutSec 5).StatusCode } catch { $_.Exception.Message }; try { (Invoke-WebRequest -Uri 'http://localhost:4199/..%2f..%2fwindows%2fwin.ini' -UseBasicParsing -TimeoutSec 5).StatusCode } catch { 'blocked-or-404: ' + $_.Exception.Response.StatusCode }

```text
200
blocked-or-404: NotFound
```

### Failed to run node -e "const {createServer}=require('http'); const s=createServer(); s.on('error',(e)=>{console.log('listen error:',e.message); process.exit(0);}); s.listen(Number('abc'),'127.0.0.1',()=>{console.log('listened on', s.address().port); process.exit(0);}); setTimeout(()=>{console.log('no callback, port=',s.address());process.exit(0);},1500)"

```text
node:internal/errors:547
      throw error;
      ^

RangeError [ERR_SOCKET_BAD_PORT]: options.port should be >= 0 and < 65536. Received type number (NaN).
    at Server.listen (node:net:2620:5)
    at [eval]:1:144
    at runScriptInThisContext (node:internal/vm:219:10)
    at node:internal/process/execution:485:12
    at [eval]-wrapper:6:24
    at runScriptInContext (node:internal/process/execution:483:60)
    at evalFunction (node:internal/process/execution:317:30)
    at evalTypeScript (node:internal/process/execution:329:3)
    at node:internal/main/eval_string:71:3 {
  code: 'ERR_SOCKET_BAD_PORT'
}

Node.js v26.15.1
```

## Thinking

The server guard is working, and I've confirmed that an invalid port argument crashes with an uncaught `RangeError`. I've now verified all the candidates. I'm currently creating a review document:

### Edited docs\REVIEW.md +17

#### docs\REVIEW.md

```diff
--- a/docs\REVIEW.md
+++ b/docs\REVIEW.md
@@ -1,0 +1,17 @@
+# RECKON pre-release review
+
+Reviewed `src/`, `index.html`, `board.html`, `sw.js`, `style.css`, `scripts/serve.js` and
+`test/` against `docs/SPEC.md` and the booth scenario. Full test suite passes (43/43).
+Defects below were confirmed in the code; each was reproduced or traced line by line.
+Most severe first.
+
+| # | Severity | File and line | Defect and how to trigger it | Suggested fix |
+| --- | --- | --- | --- | --- |
+| 1 | Medium | `src/flight.js:130-138` | `hiddenWindow` never refines the `enter` edge, violating the 1 ms guarantee in `docs/SPEC.md`. `lastUncovered` keeps being overwritten by the uncovered sample that ends the window, so at refinement time `lo` (the exit sample) is greater than `hi` (`enter`), the `while (hi - lo > EDGE_TOL)` loop never runs, and `enter` stays on the raw 1/120 s scan grid. Reproduced: for a 0→120 flight over 1 s with one puff at x = 60.5, r = 20, the true window is t ∈ [0.3375, 0.6708] but `enter` comes back 0.3417 — 4.2 ms late (worst case one scan step, 8.3 ms). The game uses this window for the ×1–×3 multiplier ramp, the `isHidden` tap boundary and the tick sound, so taps just inside the start of the hidden window get a slightly wrong multiplier or are rejected with "Wait for the cloud". The existing test passes only because its edge happens to land exactly on a scan sample. | Record the last uncovered sample *before* `enter` is first found (update `lastUncovered` only while `enter === null`, or snapshot it when `enter` is set) and bisect between that sample and `enter`. |
+| 2 | Medium | `sw.js:21-31` | Network-first with no timeout: the cached fallback in `.catch()` only runs once `fetch` *rejects*. On a stalled network — venue captive portal, weak access point — navigation and every module fetch hang until TCP gives up (tens of seconds of blank page) even though a full copy of the app is already cached. This breaks the booth's "keeps working without Wi-Fi" promise in exactly the flaky-network case. | Race the fetch against a short timeout (e.g. ~1.5 s via `AbortController`) and fall back to `caches.match` on timeout, or serve the app shell cache-first and revalidate in the background. |
+| 3 | Medium | `src/main.js:184-188` (with `index.html:14`) | Accessibility blocker: the only way to shoot a plane is `pointerdown` on the canvas; there is no keyboard path. A keyboard-only visitor can activate TAP TO PLAY (it is a real `<button>`), the game runs, and every plane is lost — the score is always 0 with no hint why. | Add a keyboard input path (e.g. arrow keys move a reticle in world units, Enter/Space taps it) or another equivalent accessible control; at minimum make the canvas focusable and describe the input method. |
+| 4 | Low | `src/render.js:38` (with `src/main.js:230`) | `view` is initialised without a `dpr` key, and the frame loop only starts after `document.fonts.load(...)` settles. A tap inside that window (font decoding, slow disk, first paint) passes the `screen === 'play'` check, and `toWorld` multiplies by `view.dpr === undefined`, producing NaN coordinates — every tap silently becomes a miss ("Wait for the cloud") while the game runs invisibly. | Initialise `dpr: 1` in `view`, and/or ignore taps until the first `resize` has run (`view.width > 0`). |
+| 5 | Low | `src/main.js:190-193` and `:196` | PLAY AGAIN and SAVE SCORE ignore presses for the first 500 ms of the result screen (the accidental last-shot guard) with no disabled state or feedback. A visitor who taps straight after their final shot reads the button as broken and may tap harder or leave. | Reflect the guard in the UI — render the buttons disabled (or visibly inert) until `resultSince + 500 ms` — or queue the first press instead of dropping it. |
+| 6 | Low | `scripts/serve.js:8` | `Number(process.argv[2] ?? process.env.PORT ?? 4173)` crashes the server with an uncaught `RangeError [ERR_SOCKET_BAD_PORT]` when the port argument or `PORT` env var is non-numeric (verified: `listen(NaN)` throws on Node 20+). An operator who typos the port or has a stray `PORT` in the environment loses the booth server with no useful message. | Parse and validate (`Number.isFinite` and `0 < port < 65536`), falling back to 4173 with a warning. |
+| 7 | Low | `src/leaderboard.js:65` | `readStorage` keeps any object whose `score` is a number, so a corrupted entry such as `{ "score": 5 }` survives the "corrupt data is an empty board" rule. The board page then renders a row with an empty tag, and keys highlight dedup on `entry.at === undefined` (`src/board.js:34-41`), so several such entries collapse into one `seen` key. Triggered by any hand-edited or partially written storage key. | Validate the rest of the entry shape in the filter (at least `typeof e.at === 'string'`), or re-derive a safe fallback for missing fields. |
+| 8 | Low | `index.html:35` | The result screen's shot-map canvas has no accessible name or role, unlike the board page's (`board.html:121` has `role="img"` and `aria-label`). Screen-reader users encounter an unlabelled graphic; the "behind / your taps / ahead" wording lives in a separate `figcaption` not associated with it. | Add `role="img"` and an `aria-label` such as "Map of your taps around the plane" to `#map`. |
```

## Task result

Wrote `docs/REVIEW.md`: a senior-engineer pre-release review of the whole RECKON codebase, with 8 confirmed defects in a severity-ordered table (file/line, trigger, fix). No other file was changed.

### Changes
- Added `docs/REVIEW.md` only, per the task scope.
- Top findings, each verified in code:
  - `src/flight.js:130-138` — `hiddenWindow`'s enter-edge bisection bracket is inverted (`lastUncovered` ends up as the exit sample, so `lo > hi` and refinement never runs), leaving `enter` up to one 1/120 s scan step off; reproduced a 4.2 ms error and showed the existing test masks it by sample alignment. Violates the 1 ms guarantee in `docs/SPEC.md`.
  - `sw.js:21-31` — network-first service worker with no timeout stalls page loads on flaky/portal networks instead of falling back to cache.
  - `src/main.js:184-188` — accessibility blocker: shooting is pointer-only, so keyboard-only visitors can start the game but can never score.
  - Plus lower-severity confirmed items: NaN taps before the first frame (`view` lacks `dpr`), the silent 500 ms dead zone on PLAY AGAIN/SAVE SCORE, `serve.js` crashing on a non-numeric port (verified `listen(NaN)` throws), corrupt leaderboard entries rendering empty rows, and the unnamed `#map` canvas in `index.html`.
- Categories checked and found clean (no rows written for them): timer/memory growth over long play (all intervals/timeouts cleared, rAF single-chain, event queues drained), leaderboard day rollover/tie-breaking, touch input (`touch-action: none`, primary-pointer filtering), path-traversal guard in `serve.js` (tested live), scoring math vs spec.

### Verification
- Ran `node --test`: 43/43 pass.
- Reproduced the `hiddenWindow` enter-edge bug with a direct script (error 4.17 ms vs 0.52 ms on the exit edge) and the `serve.js` port crash with a Node one-liner; smoke-tested the server (200 on `/`, 404 on traversal attempt) before writing the review.
