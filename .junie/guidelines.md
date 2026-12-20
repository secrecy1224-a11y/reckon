# Guidelines for Junie

RECKON is a browser mini game with no build step and no runtime dependencies.

- Plain ES modules, modern browsers, Node 20+ for tests. No TypeScript, no packages.
- Files in `src/flight.js`, `src/scoring.js` and `src/leaderboard.js` are pure: no DOM,
  no canvas, no timers, no `Math.random()`, no `Date.now()`. Pass such things in.
- Tests use only `node:test` and `node:assert/strict`, in `test/*.test.js`. Run `node --test`.
- Short JSDoc on every export. Two-space indent, single quotes, semicolons.
- Everything must work offline. Never add a network request.
- The contract for each module is in `docs/SPEC.md`. Follow names and signatures exactly.
- Do not run git commands and do not touch files a task does not name.
