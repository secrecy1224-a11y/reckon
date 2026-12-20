// Board page wiring: today's top ten, the best entry's shot map, and every refresh trigger.
import { createLeaderboard } from './leaderboard.js';
import { drawShotMap } from './render.js';
import { rankFor } from './scoring.js';

const HOLD_MS = 2000;
const FRESH_MS = 8000;
const REFRESH_MS = 30000;
const $ = (id) => document.getElementById(id);

const board = createLeaderboard({ storage: safeStorage(), now: () => new Date() });
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('reckon') : null;

// Entry timestamps already rendered, so only genuinely new entries get the highlight.
const seen = new Set();
// `at` -> the moment its highlight ends.
const freshUntil = new Map();
let booted = false;
let cleanup = 0;

function safeStorage() {
  // Reading localStorage can itself throw when storage is blocked.
  // The stand-in throws too, which makes the leaderboard keep its entries in memory.
  const blocked = () => { throw new Error('storage is blocked'); };
  try { return window.localStorage; } catch { return { getItem: blocked, setItem: blocked, removeItem: blocked }; }
}

/** Marks the entries that arrived since the last render, then draws the page. */
function refresh() {
  const now = Date.now();
  const rows = board.top();
  if (!booted) {
    // First paint: everything is already known, so only the newest entry gets the welcome.
    for (const entry of rows) seen.add(entry.at);
    if (rows.length > 0) freshUntil.set(rows.reduce((a, b) => (b.at > a.at ? b : a)).at, now + FRESH_MS);
    booted = true;
  } else {
    for (const entry of rows) {
      if (!seen.has(entry.at)) {
        seen.add(entry.at);
        freshUntil.set(entry.at, now + FRESH_MS);
      }
    }
  }
  render(now);
}

/** Draws the date, the top ten, the shot map and the empty state. */
function render(now = Date.now()) {
  const rows = board.top();
  $('date').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  $('empty').hidden = rows.length > 0;
  $('live').hidden = rows.length === 0;
  $('top').replaceChildren(...rows.map((entry, i) => {
    const li = document.createElement('li');
    if (i === 0) li.classList.add('best');
    if ((freshUntil.get(entry.at) || 0) > now) li.classList.add('new');
    const cells = [
      { value: i + 1, className: 'rank' },
      { value: entry.tag, className: 'tag' },
      { value: entry.score, className: 'score' },
      { value: rankFor(entry.score).name, className: 'name' },
    ];
    for (const cell of cells) {
      li.append(Object.assign(document.createElement('span'), { textContent: cell.value, className: cell.className }));
    }
    return li;
  }));
  drawMap(rows[0]);
  // Drop expired highlights and redraw once the last one ends.
  clearTimeout(cleanup);
  let end = Infinity;
  for (const [at, until] of freshUntil) {
    if (until <= now) freshUntil.delete(at);
    else end = Math.min(end, until);
  }
  if (end !== Infinity) cleanup = setTimeout(() => render(), end - now + 80);
}

/** Draws the shot map of the best entry, or explains that there is none. */
function drawMap(best) {
  const canvas = $('map');
  const caption = $('map-caption');
  if (!best) {
    canvas.hidden = true;
    caption.textContent = '';
    return;
  }
  canvas.hidden = !Array.isArray(best.shots);
  caption.textContent = `Best today: ${best.tag}, ${best.score} points`;
  if (canvas.hidden) return;
  drawShotMap(canvas, best.shots);
}

const clear = $('clear');
const fill = $('clear-fill');
let holdStart = 0;
let holdFrame = 0;

/** Fills the hold bar; once the button was held long enough, clears today's board. */
function holdStep(now) {
  const held = Math.min(1, (now - holdStart) / HOLD_MS);
  fill.style.transform = `scaleX(${held})`;
  if (held < 1) {
    holdFrame = requestAnimationFrame(holdStep);
    return;
  }
  cancelHold();
  board.clearToday();
  channel?.postMessage({ type: 'board' });
  refresh();
}

function startHold() {
  if (holdFrame) return;
  holdStart = performance.now();
  clear.classList.add('holding');
  holdFrame = requestAnimationFrame(holdStep);
}

function cancelHold() {
  if (!holdFrame) return;
  cancelAnimationFrame(holdFrame);
  holdFrame = 0;
  clear.classList.remove('holding');
  fill.style.transform = 'scaleX(0)';
}

clear.addEventListener('pointerdown', (e) => { if (e.button === 0) startHold(); });
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) clear.addEventListener(type, cancelHold);
clear.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); }
});
clear.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancelHold(); });
window.addEventListener('blur', cancelHold);
clear.addEventListener('contextmenu', (e) => e.preventDefault());

// Keep the board fresh without a reload: other pages, other tabs, and midnight.
channel?.addEventListener('message', refresh);
window.addEventListener('storage', refresh);
setInterval(refresh, REFRESH_MS);
window.addEventListener('resize', () => render());
refresh();