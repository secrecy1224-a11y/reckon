# The prompts Junie received

Copied as sent, in order. Junie's approvals and follow-ups were given in its terminal. The full session of task 5 is in [review-session.md](review-session.md).

## 1. Flight and scoring

Read docs/SPEC.md. Create src/flight.js and src/scoring.js exactly to the contracts in its first two sections, plus test/flight.test.js and test/scoring.test.js. Cover in the tests: all three flight kinds at start, middle and end; heading and speed for each kind checked against a numeric derivative; accel; clamping; the RangeError for an unknown kind; hiddenWindow with no cover, with normal cover, and with cover until the end; score at zero distance, at the DEAD_ON edge, at and beyond REACH; leadMs sign ahead and behind; summarize with lost planes and with no shots; every rank boundary; every readout branch. Run `node --test` and fix what fails. Do not change any other file.

## 2. Leaderboard

Read the "src/leaderboard.js" section of docs/SPEC.md. Create src/leaderboard.js exactly to that contract, plus test/leaderboard.test.js using a small in-memory fake storage. Cover in the tests: order, ties, limit, day rollover, cleanTag including blocked tags, corrupt JSON, JSON of the wrong shape, storage that throws on read and on write, wouldRank agreeing with add, clearToday leaving other days alone, RangeError for bad scores. Run `node --test` and fix what fails. Do not change any other file.

## 3. Second screen

Read docs/SPEC.md, index.html, style.css, src/main.js (how it uses the leaderboard, safeStorage and the BroadcastChannel named 'reckon') and src/render.js (drawShotMap). Create board.html and src/board.js: a leaderboard page for a second monitor at the booth, read from several metres away. Requirements: same colours and font as style.css, own styles in a <style> block in board.html; big RECKON title and today's date; the top 10 of today with rank, tag, score and the rank name from rankFor, best entry clearly largest; next to it the shot map of the best entry (its `shots` field) drawn with drawShotMap and captioned; a friendly empty state when there is no score yet; it updates without reload on BroadcastChannel messages, on the window 'storage' event and every 30 seconds (so a new day starts empty); the newest entry is highlighted for 8 seconds; a small "Clear today" button that only works when held for 2 seconds, with visible progress, and then notifies other pages with { type: 'board' }. Use textContent, never innerHTML with data. It must fit 1920x1080 without scrolling and stay usable on a narrow phone. Do not change any other file.

## 4. Shared-board bug

Review found a bug in src/leaderboard.js. After the first add(), base() always prefers the in-memory copy, so when another page (board.html) clears today's board or another window adds a score, this page never sees it and the next add() writes the old entries back. Fix it: storage is the source of truth whenever it can be read and the last write worked; the in-memory copy is used only after storage threw. Also store only the best `limit` entries, so the data stays small over a long booth day, and extend BLOCKED_TAGS to about 15 common offensive three-letter tags, including digit look-alikes such as A55 and 5EX. Add tests with two leaderboards sharing one fake storage: a clear in one is seen by the other, an add in one is seen by the other, and nothing comes back after a clear. Also test that at most `limit` entries are stored. Change only src/leaderboard.js, test/leaderboard.test.js and src/board.js. Run `node --test`.
Then fix two bugs in src/board.js: on the first paint every stored entry gets the "new" highlight, but only the newest one should; and the date must always be in English ('en-US'), like the rest of the page.

## 5. Pre-release review

Review this whole repository as a senior engineer before its public release at an event booth. Read every file in src/, index.html, board.html, sw.js, style.css, scripts/serve.js and test/. Look for real defects a visitor or booth operator could hit: wrong results, states the game can get stuck in, input problems on touch screens, memory or timer growth over a day of nonstop play, stale or wrong leaderboard data, offline failures, accessibility blockers. Do not report style preferences. Write the result to docs/REVIEW.md: a table with severity, file and line, the concrete way to trigger it, and the suggested fix, most severe first, at most 8 rows, and only defects you confirmed in the code. Change no other file.

## 6. Fixes from the review

Fix rows 1, 6 and 7 of docs/REVIEW.md. Change only src/flight.js, scripts/serve.js, src/leaderboard.js, test/flight.test.js and test/leaderboard.test.js; someone else is fixing the other rows right now, so leave every other file alone. Add a test for row 1 whose edges do not land on a scan step and one for row 7. Run `node --test`.

Junie first answered task 6 with a plan and a question. The reply was: "Yes, implement all three fixes and the two tests now, then run node --test."
