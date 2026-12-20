// Cut-paper look drawn on one canvas. Everything here is original vector art.
import { positionAt } from './flight.js';
import { flightTime, isHidden } from './game.js';
import { multiplierAt, PLANE_LENGTH } from './scoring.js';
import { ROUNDS } from './waves.js';

const INK = '#16233f';
const RED = '#e4442b';
const CREAM = '#fff6e6';

// The sky moves from dawn to night over the ten rounds.
const SKY = [
  { at: 0, top: '#5fb0c9', mid: '#f6dfc4', low: '#ffb98a', sun: '#fff2c4', hills: ['#e79a73', '#c46a5c', '#7d3f56'] },
  { at: 0.45, top: '#3f9fd0', mid: '#8fd0e0', low: '#d8f0dc', sun: '#fffbe2', hills: ['#79b79c', '#448f85', '#22616c'] },
  { at: 0.55, top: '#e59a4e', mid: '#f7c877', low: '#ffe6ad', sun: '#fff3c8', hills: ['#d98a4c', '#a85f45', '#66384a'] },
  { at: 0.67, top: '#d5584a', mid: '#f08a5d', low: '#ffcf7d', sun: '#ffe9a8', hills: ['#b64a55', '#7c3358', '#432250'] },
  { at: 1, top: '#1d2a5c', mid: '#4b4487', low: '#a565a0', sun: '#fdf3d8', hills: ['#4a3f7d', '#2f2b62', '#1a1b45'] },
];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => `rgb(${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * k)).join(',')})`;

function skyAt(day) {
  const next = Math.max(1, SKY.findIndex((s) => s.at >= day));
  const [a, b] = [SKY[next - 1], SKY[next]];
  const k = (day - a.at) / (b.at - a.at);
  return {
    top: mix(a.top, b.top, k), mid: mix(a.mid, b.mid, k), low: mix(a.low, b.low, k), sun: mix(a.sun, b.sun, k),
    hills: a.hills.map((c, i) => mix(c, b.hills[i], k)),
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (v) => 1 - (1 - clamp01(v)) ** 3;
const pop = (v) => { const k = clamp01(v); return 1 + 1.6 * (1 - k) ** 2 * Math.sin(k * 5) - (1 - k) ** 3; };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, width: 0, height: 0, dpr: 1 };
  let day = 0;

  /** Fits the world into the window; the sky and hills bleed past it. */
  function resize(world) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { clientWidth: cw, clientHeight: ch } = canvas;
    const [pw, ph] = [Math.round(cw * dpr), Math.round(ch * dpr)];
    if (canvas.width !== pw || canvas.height !== ph) Object.assign(canvas, { width: pw, height: ph });
    const scale = Math.min(pw / world.w, ph / world.h);
    view = { scale, ox: (pw - world.w * scale) / 2, oy: (ph - world.h * scale) / 2, width: pw, height: ph, dpr };
  }

  /** Client pixels to world units. */
  function toWorld(clientX, clientY) {
    const box = canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) * view.dpr - view.ox) / view.scale,
      y: ((clientY - box.top) * view.dpr - view.oy) / view.scale,
    };
  }

  function drawSky(world) {
    const { width, height } = view;
    const sky = skyAt(day);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const fill = ctx.createLinearGradient(0, 0, 0, height);
    fill.addColorStop(0, sky.top);
    fill.addColorStop(0.5, sky.mid);
    fill.addColorStop(0.85, sky.low);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    const unit = Math.max(width, height);
    const sunX = width * (0.18 + 0.64 * day);
    const sunY = height * (0.84 - 0.64 * Math.sin(Math.PI * (0.05 + 0.88 * day)));
    for (const [r, alpha] of [[0.13, 0.16], [0.095, 0.24], [0.062, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sky.sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, unit * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    sky.hills.forEach((color, i) => {
      const base = height * (0.82 + i * 0.06);
      const path = new Path2D();
      path.moveTo(0, height);
      for (let x = 0; x <= width + 24; x += 24) {
        const s = x / unit;
        path.lineTo(x, base - unit * 0.028 * (Math.sin(s * (7 + i * 3) + i * 2.1) + 0.6 * Math.sin(s * (17 - i * 2) + i)));
      }
      path.lineTo(width, height);
      ctx.save();
      ctx.shadowColor = 'rgba(22,35,63,.28)';
      ctx.shadowBlur = unit * 0.008;
      ctx.shadowOffsetY = -unit * 0.002;
      ctx.fillStyle = color;
      ctx.fill(path);
      ctx.restore();
    });
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  }

  const circles = (puffs, dx, dy, dr) => {
    const path = new Path2D();
    for (const p of puffs) {
      const r = Math.max(4, p.r + dr);
      path.moveTo(p.x + dx + r, p.y + dy);
      path.arc(p.x + dx, p.y + dy, r, 0, Math.PI * 2);
    }
    return path;
  };

  function drawCloud(plane) {
    plane.art ??= {
      shadow: circles(plane.puffs, 10, 18, 2), base: circles(plane.puffs, 0, 0, 0),
      mid: circles(plane.puffs, -5, -9, -13), top: circles(plane.puffs, -10, -18, -32),
    };
    ctx.fillStyle = 'rgba(22,35,63,.2)';
    ctx.fill(plane.art.shadow);
    ctx.fillStyle = '#efd9c6';
    ctx.fill(plane.art.base);
    ctx.fillStyle = CREAM;
    ctx.fill(plane.art.mid);
    ctx.fillStyle = '#ffffff';
    ctx.fill(plane.art.top);
  }

  function drawPlane(p, { alpha = 1, scale = 1, flat = false, color = INK } = {}) {
    const L = (PLANE_LENGTH / 2) * scale;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = alpha;
    const shape = (points, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * L, y * L));
      ctx.closePath();
      ctx.fill();
    };
    if (!flat) {
      ctx.save();
      ctx.translate(8 * scale, 14 * scale);
      ctx.rotate(p.heading);
      shape([[1, 0], [-1, -0.72], [-0.72, 0], [-1, 0.72]], 'rgba(22,35,63,.22)');
      ctx.restore();
    }
    ctx.rotate(p.heading);
    shape([[1, 0], [-1, -0.72], [-0.7, -0.08]], flat ? color : RED);
    shape([[1, 0], [-1, 0.72], [-0.7, 0.08]], flat ? color : '#b92f1d');
    shape([[1, 0], [-0.7, -0.08], [-0.92, 0], [-0.7, 0.08]], flat ? color : '#ff8a6b');
    ctx.restore();
  }

  function drawTrail(game, plane, t) {
    // Dots are dropped at a fixed beat, so their spacing shows the speed.
    const limit = Math.min(t, plane.window.enter);
    ctx.fillStyle = CREAM;
    for (let s = 0; s <= limit; s += 0.11) {
      const p = positionAt(plane.flight, s);
      ctx.globalAlpha = 0.85 * clamp01(1 - (t - s) / 3.2);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function text(value, x, y, size, { color = INK, align = 'center', weight = 800, outline = true } = {}) {
    ctx.font = `${weight} ${size}px "Big Shoulders", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.2;
      ctx.strokeStyle = color === CREAM ? INK : CREAM;
      ctx.strokeText(value, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  const cloudTop = (plane, limit) => {
    const xs = plane.puffs.map((p) => p.x);
    return {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: Math.max(limit, Math.min(...plane.puffs.map((p) => p.y - p.r)) - 6),
    };
  };

  function drawReticle(p, size, color, width = 7) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
    for (let i = 0; i < 4; i += 1) {
      const [c, s] = [Math.cos((i * Math.PI) / 2), Math.sin((i * Math.PI) / 2)];
      ctx.moveTo(p.x + c * size * 0.65, p.y + s * size * 0.65);
      ctx.lineTo(p.x + c * size * 1.4, p.y + s * size * 1.4);
    }
    ctx.stroke();
  }

  function drawShot(game, plane) {
    const { shot } = plane;
    const age = game.time - shot.at;
    const open = easeOut(age / 0.22);
    // A round window torn into the cloud shows where the plane really was.
    ctx.save();
    ctx.beginPath();
    ctx.arc(shot.actual.x, shot.actual.y, 96 * open, 0, Math.PI * 2);
    ctx.fillStyle = skyAt(day).top;
    ctx.shadowColor = 'rgba(22,35,63,.45)';
    ctx.shadowBlur = 18;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#efd9c6';
    ctx.lineWidth = 7;
    ctx.stroke();
    if (shot.distance > 24) {
      ctx.setLineDash([12, 11]);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(shot.tap.x, shot.tap.y);
      ctx.lineTo(shot.tap.x + (shot.actual.x - shot.tap.x) * open, shot.tap.y + (shot.actual.y - shot.tap.y) * open);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawPlane(shot.actual);
    drawReticle(shot.tap, 34 + 26 * (1 - open), shot.deadOn ? RED : INK);
    const above = shot.actual.y > 250 ? -1 : 1;
    const x = Math.min(game.world.w - 190, Math.max(190, shot.actual.x));
    const y = shot.actual.y + above * 145;
    const size = 104 * pop(age / 0.35);
    if (shot.points === 0) text('MISS', x, y, size, { color: INK });
    else text(`+${shot.points}`, x, y, size, { color: shot.deadOn ? RED : INK });
    if (shot.deadOn) text('DEAD ON', x, y + above * 86, 46 * pop(age / 0.35), { color: INK });
  }

  /** Draws one frame. `hints` turns on the short teaching labels;
   * `labelTop` keeps the multipliers below anything the page shows at the top;
   * `aim` is the keyboard player's reticle. */
  function draw(game, dt, { hints = true, hud = true, labelTop = 64, aim = null } = {}) {
    resize(game.world);
    const target = game.round.index / (ROUNDS - 1);
    day += (target - day) * Math.min(1, dt * (Math.abs(target - day) > 0.5 ? 6 : 2.5));
    drawSky(game.world);
    const { planes, ghost } = game.round;
    for (const plane of planes) {
      const t = flightTime(game, plane);
      if (t > 0) drawTrail(game, plane, t);
    }
    for (const plane of planes) {
      const t = flightTime(game, plane);
      if (t > 0 && t < plane.flight.duration && plane.status !== 'shot') drawPlane(positionAt(plane.flight, t));
    }
    for (const plane of planes) drawCloud(plane);
    for (const plane of planes) {
      const t = flightTime(game, plane);
      const top = cloudTop(plane, labelTop);
      if (isHidden(game, plane)) {
        const p = positionAt(plane.flight, t);
        const part = (t - plane.window.enter) / (plane.window.exit - plane.window.enter);
        const teach = game.shots.every((s) => s === null) && game.round.index < 3;
        const seen = ghost === 'steady' ? 0.5 : ghost === 'fading' ? 0.45 * clamp01(1 - part * 2) : 0;
        if (seen) drawPlane(p, { alpha: seen, flat: true });
        if (hints && teach && game.round.index === 0) {
          drawReticle(p, 62 + 7 * Math.sin(t * 9), RED, 8);
          text('TAP IT!', top.x, top.y - 4, 84, { color: RED });
        } else {
          const m = multiplierAt(t, plane.window);
          text(`×${m.toFixed(1)}`, top.x, top.y, 60 + 34 * part, { color: part > 0.6 ? RED : INK });
        }
      } else if (plane.status === 'lost') {
        const age = t - plane.window.exit;
        text('GOT AWAY', top.x, top.y, 70 * pop(age / 0.3), { color: INK });
      }
    }
    for (const plane of planes) if (plane.status === 'shot') drawShot(game, plane);
    if (aim) drawReticle(aim, 40, RED, 8);
    if (hud) drawHud(game);
  }

  function drawHud(game) {
    // Ten small planes over the hills, where nothing ever flies.
    const { w, h } = game.world;
    const step = 54;
    const startX = w / 2 - (step * (ROUNDS - 1)) / 2;
    for (let i = 0; i < ROUNDS; i += 1) {
      const now = i === game.round.index;
      drawPlane({ x: startX + i * step, y: h - 42, heading: -0.35 }, {
        scale: now ? 0.62 : 0.36, alpha: i > game.round.index ? 0.4 : 1, flat: !now, color: CREAM,
      });
    }
  }

  return { draw, resize, toWorld, resetDay: () => { day = 0; } };
}

/** Draws the player's shots around one plane, nose to the right. Used by result and board pages. */
export function drawShotMap(canvas, shots, { ink = INK, paper = 'transparent' } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const [w, h] = [canvas.clientWidth, canvas.clientHeight];
  Object.assign(canvas, { width: w * dpr, height: h * dpr });
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  const unit = Math.min(w, h) / 2 / 300;
  ctx.strokeStyle = ink;
  for (const [r, alpha] of [[40, 0.5], [150, 0.28], [288, 0.16]]) {
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r * unit, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const L = 45 * unit;
  ctx.fillStyle = ink;
  ctx.beginPath();
  [[1, 0], [-1, -0.72], [-0.7, 0], [-1, 0.72]].forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * L, y * L));
  ctx.fill();
  for (const shot of shots) {
    if (!shot) continue;
    const far = Math.max(1, Math.hypot(shot.along, shot.across) / 288);
    ctx.beginPath();
    ctx.arc((shot.along / far) * unit, (shot.across / far) * unit, Math.max(4.5, 11 * unit), 0, Math.PI * 2);
    ctx.fillStyle = shot.points > 0 ? RED : '#9a8f86';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = CREAM;
    ctx.stroke();
  }
}
