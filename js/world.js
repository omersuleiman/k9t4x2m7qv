// world.js — the pass, the valley, the dam, the ridge, the door.
export const WALLS = [
  // the pass down to the valley
  { x: -3.1, y: -40, w: 0.5, h: 27 },
  { x: 2.6, y: -40, w: 0.5, h: 27 },
  // the valley
  { x: -27, y: -13.5, w: 24.4, h: 0.5 },
  { x: 2.6, y: -13.5, w: 24.4, h: 0.5 },
  { x: -26.5, y: -13, w: 0.5, h: 29 },
  { x: 26, y: -13, w: 0.5, h: 29 },
  { x: -27, y: 16, w: 23.5, h: 0.5 },
  { x: 3.5, y: 16, w: 23.5, h: 0.5 },
  // the slope up to the ridge
  { x: -4, y: 16, w: 0.5, h: 8 },
  { x: 3.5, y: 16, w: 0.5, h: 8 },
  // the ridge
  { x: -14.5, y: 24, w: 0.5, h: 26 },
  { x: 14, y: 24, w: 0.5, h: 26 },
  { x: -14.5, y: 49.5, w: 29, h: 0.5 },
  { x: -14.5, y: 23.5, w: 11, h: 0.5 },
  { x: 3.5, y: 23.5, w: 11, h: 0.5 },
];

// the river, with the dam as the only way across
export const GATES = [
  { x: -27, y: 3, w: 19, h: 4 },
  { x: -4, y: 3, w: 31, h: 4 },
];

export const ROUND = [
  { x: 0, y: 32, r: 1.3, kind: 'fire' },
  { x: -14, y: 40, r: 2.0, kind: 'rock' },
  { x: 12, y: 30, r: 1.6, kind: 'rock' },
];

export const SPOT = {
  nour: { x: 0, y: -15 },
  raider: { x: -6, y: 5 },
  dam: { x: -6, y: 5 },
  river: { x: -18, y: 5 },
  rashid: { x: 0, y: 26 },
  fire: { x: 0, y: 32 },
  hayyan: { x: 8, y: 42 },
  hall: { x: 0, y: 45 },
  door: { x: 0, y: 47 },
};

export const START = { x: 0, y: -37, angle: Math.PI / 2 };

export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function surfaceAt(x, y) {
  if (y > 24) return 'wood';
  if (y > -13) return 'gravel';
  return 'stone';
}

export function resolveCollision(x, y, r, extra) {
  let hit = false, kind = null;
  for (let it = 0; it < 3; it++) {
    for (const b of WALLS.concat(GATES)) {
      const cx = Math.max(b.x, Math.min(x, b.x + b.w));
      const cy = Math.max(b.y, Math.min(y, b.y + b.h));
      const dx = x - cx, dy = y - cy;
      const d = Math.hypot(dx, dy);
      if (d < r) {
        hit = true;
        if (d > 1e-6) { x = cx + (dx / d) * r; y = cy + (dy / d) * r; }
        else { x = cx + r; }
      }
    }
    for (const o of ROUND.concat(extra || [])) {
      const dx = x - o.x, dy = y - o.y;
      const d = Math.hypot(dx, dy);
      const min = r + (o.r || 0.45);
      if (d < min) {
        hit = true; kind = o.kind || 'body';
        if (d > 1e-6) { x = o.x + (dx / d) * min; y = o.y + (dy / d) * min; }
        else { x = o.x + min; }
      }
    }
  }
  return { x, y, hit, kind };
}

export function rayAhead(x, y, a, maxD, extra) {
  const step = 0.12, dx = Math.cos(a), dy = Math.sin(a);
  for (let d = 0; d <= maxD; d += step) {
    const px = x + dx * d, py = y + dy * d;
    for (const b of WALLS.concat(GATES)) {
      if (px > b.x && px < b.x + b.w && py > b.y && py < b.y + b.h) return d;
    }
    for (const o of ROUND.concat(extra || [])) {
      if (Math.hypot(px - o.x, py - o.y) < (o.r || 0.45)) return d;
    }
  }
  return maxD;
}
