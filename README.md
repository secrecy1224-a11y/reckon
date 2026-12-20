# RECKON

**An aim trainer for targets you cannot see.** A paper plane flies into a cloud. Tap where it is *now*.

**Play: https://secrecy1224-a11y.github.io/reckon/** · Second-screen leaderboard: [`/board.html`](https://secrecy1224-a11y.github.io/reckon/board.html)

![Round 10: three planes came out of their clouds, each with the tap that guessed where it was](docs/play.jpg)

Made for Category 3 (Event Mini Game) of the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026. This is an independent entry, not an official product of the organisers.

## The idea

Most booth games test how fast you react to something that appears. RECKON tests the opposite: what you still know about something that has disappeared. Competitive players do this all match long, when an opponent walks behind a wall and they keep the crosshair moving with them.

- **One input.** Mouse or finger, one tap per plane. Arrow keys and Space work too.
- **One tension.** The multiplier climbs from ×1 to ×3 while the plane stays hidden, and your guess gets worse at the same time. Wait too long and the plane is gone.
- **No tutorial.** The first cloud shows a faint outline to tap. The second outline fades. After that you are on your own.
- **45 to 55 seconds.** Ten rounds: straight lines, dives, arcs, waves, a plane that speeds up, then two and three at once, from dawn to night.
- **A result worth talking about.** Besides the score you get your habit in milliseconds ("ahead" or "behind") and a map of every tap around the plane.

## At a booth

- The start screen plays by itself, so people in the queue learn the rule by watching.
- The result screen returns to the start after 25 seconds without input.
- The daily top 10 is stored on the machine only. Nothing is sent anywhere.
- Open `board.html` in a second window of the same browser and drag it to the other monitor. It updates live, with no network.
- After the first visit the game also runs without Wi-Fi (service worker).
- Three-letter tags are entered by touch or keyboard.

## Run it locally

Needs Node 20 or newer. There is nothing to install or build.

```sh
npm start        # http://localhost:4173/
npm test         # unit tests and 400 simulated games
```

Any static file server works too. Opening `index.html` straight from disk does not, because browsers block ES modules there.

## How it is built

Plain ES modules and one canvas. The rules are pure functions, separate from drawing and sound, so whole games can be simulated in tests.

| File | Job |
| --- | --- |
| `src/flight.js` | Paths, position and heading at any time, when a cloud hides a plane |
| `src/scoring.js` | Distance, multiplier, timing error, ranks |
| `src/leaderboard.js` | Daily top 10 on this device |
| `src/waves.js` | The ten rounds and their clouds |
| `src/game.js` | One game as a state machine |
| `src/autopilot.js` | Plays the start screen and the soak test |
| `src/render.js`, `src/audio.js` | Cut-paper drawing and synthesised sound |
| `src/main.js`, `src/board.js` | The two pages |

Who made what, including which parts JetBrains Junie wrote, is in [AI_SHOWCASE.md](AI_SHOWCASE.md).

## Assets and licences

- Code, artwork and sound: original, [MIT](LICENSE). All pictures are drawn by the code or are SVG files in `assets/`. All sound is synthesised at run time; there are no audio files.
- Typeface: [Big Shoulders](https://github.com/xotypeco/big_shoulders), SIL Open Font License 1.1, text in `assets/fonts/OFL.txt`.
- No game company's names, characters, artwork or sounds are used in the game.
