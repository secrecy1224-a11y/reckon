// Page wiring: screens, input, the frame loop and the booth reset.
import { createAudio } from './audio.js';
import { createAutopilot } from './autopilot.js';
import { createGame, drainEvents, flightTime, isHidden, tap, update } from './game.js';
import { createLeaderboard } from './leaderboard.js';
import { createRenderer, drawShotMap } from './render.js';
import { multiplierAt, rankFor, readout } from './scoring.js';
import { seededRng, worldFor } from './waves.js';

const IDLE_SECONDS = 25;
const $ = (id) => document.getElementById(id);
const canvas = $('sky');
const renderer = createRenderer(canvas);
const audio = createAudio();
const board = createLeaderboard({ storage: safeStorage(), now: () => new Date() });
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('reckon') : null;

let screen = 'attract';
let game;
let pilot;
let idle = 0;
let shownScore = 0;
let lastTick = 0;
let letters = ['A', 'A', 'A'];
let aim = null;
const held = new Set();

function safeStorage() {
  // Reading localStorage can itself throw when storage is blocked.
  // The stand-in throws too, which makes the leaderboard keep its entries in memory.
  const blocked = () => { throw new Error('storage is blocked'); };
  try { return window.localStorage; } catch { return { getItem: blocked, setItem: blocked, removeItem: blocked }; }
}

const newGame = () => createGame({
  world: worldFor(canvas.clientWidth, canvas.clientHeight),
  rng: seededRng((Math.random() * 2 ** 32) >>> 0),
});

function show(name) {
  screen = name;
  document.body.dataset.screen = name;
}

function attract() {
  show('attract');
  game = newGame();
  pilot = createAutopilot(Math.random, 70);
  drawBest();
}

function drawBest() {
  const [best] = board.top();
  $('best').textContent = best ? `Today's best: ${best.tag} ${best.score}` : 'No score yet today. Be the first.';
}

function play() {
  audio.unlock();
  game = newGame();
  shownScore = 0;
  aim = null;
  $('score').textContent = '0';
  renderer.resetDay();
  show('play');
  audio.launch();
}

function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('on'), 900);
}

function finish(summary) {
  audio.finish();
  show('result');
  idle = 0;
  // The last shot of a game must not press a button by accident, so they start inert.
  $('again').disabled = true;
  $('save').disabled = true;
  setTimeout(() => {
    $('again').disabled = false;
    $('save').disabled = false;
    ($('sign').hidden ? $('again') : $('save')).focus({ preventScroll: true });
  }, 500);
  letters = ['A', 'A', 'A'];
  $('rank').textContent = rankFor(summary.total).name;
  $('total').textContent = summary.total;
  $('readout').textContent = readout(summary);
  $('facts').textContent = `${summary.hits} of 13 planes hit, ${summary.deadOns} dead on`;
  const rank = board.wouldRank(summary.total);
  const canSign = rank !== null && summary.total > 0;
  $('sign').hidden = !canSign;
  $('place').textContent = canSign ? `You are #${rank} today. Sign it.` : '';
  $('sign').dataset.state = 'open';
  finish.summary = summary;
  finish.shots = game.shots.map((s) => s && { along: Math.round(s.along), across: Math.round(s.across), points: s.points });
  drawLetters();
  drawTop(null);
  drawShotMap($('map'), finish.shots);
  channel?.postMessage({ type: 'game', score: summary.total });
}

function drawLetters() {
  letters.forEach((letter, i) => { $('letters').children[i].querySelector('output').textContent = letter; });
}

function drawTop(mine) {
  const rows = board.top().slice(0, $('sign').hidden ? 8 : 3);
  $('top').replaceChildren(...rows.map((entry, i) => {
    const li = document.createElement('li');
    li.classList.toggle('me', i + 1 === mine);
    for (const value of [i + 1, entry.tag, entry.score]) {
      li.append(Object.assign(document.createElement('span'), { textContent: value }));
    }
    return li;
  }));
}

function buildLetters() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  for (let i = 0; i < 3; i += 1) {
    const cell = document.createElement('div');
    const turn = (step) => {
      letters[i] = abc[(abc.indexOf(letters[i]) + step + abc.length) % abc.length];
      drawLetters();
    };
    const button = (name, step) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', className: name });
      b.setAttribute('aria-label', `Letter ${i + 1} ${step > 0 ? 'next' : 'previous'}`);
      b.addEventListener('click', () => turn(step));
      return b;
    };
    cell.append(button('up', 1), document.createElement('output'), button('down', -1));
    $('letters').append(cell);
  }
}

function handle(event) {
  const live = screen === 'play';
  switch (event.type) {
    case 'round': if (live) audio.launch(); break;
    case 'enter': if (live) audio.enter(); break;
    case 'lost': if (live) audio.lost(); break;
    case 'early': if (live) { audio.early(); toast('Wait for the cloud'); } break;
    case 'shot':
      if (!live) break;
      if (event.shot.points > 0) audio.hit(event.shot); else audio.miss();
      $('score').classList.remove('bump');
      void $('score').offsetWidth;
      $('score').classList.add('bump');
      break;
    case 'done': if (live) finish(event.summary); else if (screen === 'attract') attract(); break;
  }
}

function tickSound(now) {
  const hidden = game.round.planes.find((p) => isHidden(game, p));
  if (!hidden || screen !== 'play') return;
  const { enter, exit } = hidden.window;
  const part = (flightTime(game, hidden) - enter) / (exit - enter);
  if (now - lastTick < 220 - 130 * part) return;
  lastTick = now;
  audio.tick((multiplierAt(flightTime(game, hidden), hidden.window) - 1) / 2);
}

// Keyboard play: arrow keys move a reticle, Space or Enter taps.
function moveAim(dt) {
  if (screen !== 'play' || held.size === 0) return;
  const { w, h } = game.world;
  aim ??= { x: w / 2, y: h / 2 };
  const step = dt * 900;
  const axis = (minus, plus) => (held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0);
  aim.x = Math.min(w, Math.max(0, aim.x + step * axis('ArrowLeft', 'ArrowRight')));
  aim.y = Math.min(h, Math.max(0, aim.y + step * axis('ArrowUp', 'ArrowDown')));
}

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - previous) / 1000));
  previous = now;
  if (screen === 'result') {
    idle += dt;
    $('idle').style.transform = `scaleX(${Math.max(0, 1 - idle / IDLE_SECONDS)})`;
    if (idle >= IDLE_SECONDS) attract();
  } else {
    update(game, dt);
    moveAim(dt);
    if (screen === 'attract') pilot(game);
    tickSound(now);
  }
  const events = drainEvents(game);
  const live = screen === 'play';
  renderer.draw(game, dt, { hints: live, hud: live, labelTop: live ? 64 : game.world.h * 0.31, aim: live ? aim : null });
  events.forEach(handle);
  if (shownScore !== game.score && screen === 'play') {
    shownScore = Math.min(game.score, shownScore + Math.max(1, Math.ceil((game.score - shownScore) * 0.2)));
    $('score').textContent = shownScore;
  }
  requestAnimationFrame(frame);
}

canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play' || !e.isPrimary) return;
  e.preventDefault();
  tap(game, renderer.toWorld(e.clientX, e.clientY));
});
$('start').addEventListener('click', play);
$('again').addEventListener('click', () => {
  play();
});
$('sign').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('sign').dataset.state !== 'open') return;
  $('sign').dataset.state = 'saved';
  const { rank } = board.add({
    tag: letters.join(''), score: finish.summary.total, summary: finish.summary, shots: finish.shots,
  });
  $('sign').hidden = true;
  drawTop(rank);
  channel?.postMessage({ type: 'board' });
});
$('mute').addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  $('mute').setAttribute('aria-pressed', audio.muted);
});
for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { idle = 0; });
window.addEventListener('keydown', (e) => {
  if (screen === 'play' && document.activeElement !== $('mute')) {
    if (e.key.startsWith('Arrow')) {
      held.add(e.key);
      e.preventDefault();
    } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      aim ??= { x: game.world.w / 2, y: game.world.h / 2 };
      tap(game, aim);
    }
  }
  if (screen === 'result' && /^[a-z0-9]$/i.test(e.key) && !$('sign').hidden && !e.ctrlKey && !e.metaKey) {
    letters = [...letters.slice(1), e.key.toUpperCase()];
    drawLetters();
  }
});
window.addEventListener('keyup', (e) => held.delete(e.key));
window.addEventListener('blur', () => held.clear());
window.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('resize', () => {
  if (screen === 'attract') attract();
  if (screen === 'result') drawShotMap($('map'), finish.shots);
});
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

channel?.addEventListener('message', () => { if (screen === 'attract') drawBest(); });

buildLetters();
attract();
document.fonts.load('800 60px "Big Shoulders"').finally(() => requestAnimationFrame(frame));
