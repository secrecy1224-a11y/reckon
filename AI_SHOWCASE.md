# How RECKON was built with Junie

Two AI agents built this game in one working session: **JetBrains Junie** (CLI 26.12.2) and **Anthropic Claude**, which also operated Junie. The entrant set the goal and the limits. This page says who did what, what went wrong, and what we would do again. The git history matches it: every commit made from Junie's work says so.

## Setup: free, offline, no account

Junie ran in its terminal interface with **Junie Local**. The model, Qwen4 35B A3B, ran on the entrant's own RTX 4090. That costs nothing, needs no card and no sign-in, and the code never left the machine. A game that has to survive without Wi-Fi was partly written by an agent that does not need it either.

Two files in this repository steered the work:

- [`.junie/guidelines.md`](.junie/guidelines.md): house rules. Pure modules, no packages, tests with `node:test`, never touch files the task does not name.
- [`docs/SPEC.md`](docs/SPEC.md): the contract for each module, with exact names, formulas and edge cases.

Every prompt is in [`docs/junie/prompts.md`](docs/junie/prompts.md).

## Who made what

| Part | Made by |
| --- | --- |
| `src/flight.js`, `src/scoring.js` and their tests | Junie, from the spec. Claude reworded the sentences in `readout()` |
| `src/leaderboard.js` and its tests | Junie, from the spec. Claude edited the blocked-tag list |
| `board.html`, `src/board.js` (second screen) | Junie, from a one-paragraph brief. Claude adjusted colours and type sizes |
| `docs/REVIEW.md` (pre-release review) | Junie |
| Fixes for review rows 1, 6 and 7 | Junie |
| Fixes for review rows 2, 3, 4, 5 and 8 | Claude |
| Game idea, spec, rounds, state machine, drawing, sound, start and result screens | Claude |
| `test/game.test.js` (400 simulated games) | Claude |
| Playing the game in a real browser with mouse, touch and keyboard | Claude |

We did not use a JetBrains IDE or JetBrains Air.

## Four tasks, four lessons

**1. A precise contract pays twice.** Flight paths and scoring took Junie 5 minutes 23 seconds. The rest of the game had been written against the same spec at the same time, before Junie's files existed. When they arrived, all 31 tests passed on the first run, including 400 simulated games that use both sides of the contract.

**2. Review the agent.** Junie's first leaderboard passed its tests but kept a private copy in memory. If the operator cleared the board on the second screen, the next finished game would have brought the old scores back. Claude found this by reading the code and described it. Junie fixed it, added tests with two pages sharing one store, and then rebuilt the old behaviour in a scratch file to prove that the new tests would have caught it.

**3. Then let the agent review you, and itself.** Before release Junie read the whole repository and listed eight defects. All eight were real. Number one was in its own code: the moment a plane enters a cloud was never refined, so it could be up to 8 ms late. Its own test had missed that because the example fell exactly on a scan step. It also found that the game could not be played with a keyboard, and that the offline copy did not help when the network stalls instead of failing.

**4. Keep a hand on the wheel.** Junie asks before it runs commands. Claude read each request and allowed test runs, syntax checks and a local server. Before Junie stopped a process, Claude checked that the process was Junie's own.

## Numbers

| Task | Junie's time | Result |
| --- | --- | --- |
| Flight and scoring modules with tests | 5 min 23 s | 2 modules, 2 test files |
| Leaderboard with tests | 1 min 42 s | 1 module, 1 test file |
| Second-screen leaderboard | about 4 min | 1 page, 1 module |
| Shared-board bug | about 4 min | fix, 2 tests |
| Full review | about 5 min | 8 confirmed defects |
| Review rows 1, 6 and 7 | about 2 min | 3 fixes, 2 tests |

Times are from Junie's task results where it printed them and otherwise from our clock, including the waits for approval.
