// main.js — the hand, the screen, and the night.
import { Audio } from './audio.js';
import { Chapter } from './chapter.js';
import { SPOT, START } from './world.js';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const startBtn = document.getElementById('start');
const audio = new Audio();
let ch = null;
let booted = false;
let loading = false;
let ended = false;
let flash = 0;
const stick = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 };
const press = { id: null, t: 0, holding: false };
let twoFinger = false;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = innerWidth + 'px';
  canvas.style.height = innerHeight + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

const SFX = ['bell_1','breath_in','breath_out','cloth_1','cloth_2','door_stone_1','door_stone_2','fall_1','fire_loop','hit_body_1','hit_body_2','hit_metal_1','hit_metal_2','hit_metal_3','knock_wood','parry_1','river_loop','step_stone_1','step_stone_2','step_stone_3','step_wood_1','step_wood_2','water_loop','wind_loop'];

async function boot() {
  if (loading || booted) return;
  loading = true;
  startBtn.style.display = 'none';
  await audio.init();
  const list = [];
  for (let n = 1; n <= 112; n++) list.push('audio/' + String(n).padStart(3, '0') + '.mp3');
  for (const s of SFX) list.push('sfx/' + s + '.mp3');
  await audio.loadList(list);
  audio.startCompass();
  // the place itself
  audio.loop('sfx/wind_loop.mp3', null, null, 0.22);
  audio.loop('sfx/river_loop.mp3', SPOT.river.x, SPOT.river.y, 0.55, 3);
  audio.loop('sfx/fire_loop.mp3', SPOT.fire.x, SPOT.fire.y, 0.5, 2);
  ch = new Chapter(audio, { onEnd: (why) => { ended = true; } });
  ch.start();
  booted = true;
  window.__ch = ch;
  window.__audio = audio;
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
}

startBtn.addEventListener('click', boot);

function onStart(e) {
  if (!booted) return;
  if (e.touches.length >= 2) {
    // two fingers: ask for the state of him, or turn when walking
    twoFinger = true;
    if (ch.flags.statusReady) ch.status();
    e.preventDefault();
    return;
  }
  for (const t of e.changedTouches) {
    if (t.clientX < innerWidth / 2) {
      if (!stick.active) { stick.active = true; stick.id = t.identifier; stick.ox = t.clientX; stick.oy = t.clientY; stick.dx = 0; stick.dy = 0; }
    } else {
      press.id = t.identifier; press.t = performance.now(); press.holding = false;
    }
  }
  e.preventDefault();
}

function onMove(e) {
  if (!booted) return;
  if (e.touches.length >= 2) { e.preventDefault(); return; }
  for (const t of e.changedTouches) {
    if (stick.active && t.identifier === stick.id) {
      stick.dx = t.clientX - stick.ox; stick.dy = t.clientY - stick.oy;
      const f = Math.max(-1, Math.min(1, -stick.dy / 70));
      const s = Math.max(-1, Math.min(1, stick.dx / 70));
      ch.setMove(Math.abs(f) < 0.12 ? 0 : f, Math.abs(s) < 0.15 ? 0 : s, 0);
    }
  }
  e.preventDefault();
}

function pressEnd() {
  if (press.id === null) return;
  const held = performance.now() - press.t;
  if (press.holding || held > 180) ch.setGuard(false);
  else ch.tap();
  press.id = null; press.holding = false;
}

function onEnd(e) {
  if (!booted) return;
  twoFinger = false;
  for (const t of e.changedTouches) {
    if (stick.active && t.identifier === stick.id) { stick.active = false; stick.id = null; ch.setMove(0, 0, 0); }
    if (press.id === t.identifier) pressEnd();
  }
  e.preventDefault();
}

setInterval(() => {
  if (!booted) return;
  if (press.id !== null && !press.holding && performance.now() - press.t > 180) { press.holding = true; ch.setGuard(true); }
}, 40);

canvas.addEventListener('touchstart', onStart, { passive: false });
canvas.addEventListener('touchmove', onMove, { passive: false });
canvas.addEventListener('touchend', onEnd, { passive: false });
canvas.addEventListener('touchcancel', onEnd, { passive: false });

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.key] = true;
  if (!booted) { if (e.key === 'Enter' || e.key === ' ') { boot(); e.preventDefault(); } return; }
  if (e.key === ' ') { ch.tap(); e.preventDefault(); }
  if (e.key === 'Shift') ch.setGuard(true);
  if (e.key === 's') ch.status();
});
addEventListener('keyup', (e) => { keys[e.key] = false; if (e.key === 'Shift' && ch) ch.setGuard(false); });

function keyMove() {
  if (!booted) return;
  const f = ((keys['ArrowUp'] || keys['w']) ? 1 : 0) - ((keys['ArrowDown']) ? 1 : 0);
  const s = ((keys['e']) ? 1 : 0) - ((keys['q']) ? 1 : 0);
  const t = ((keys['ArrowRight'] || keys['d']) ? 1 : 0) - ((keys['ArrowLeft'] || keys['a']) ? 1 : 0);
  if (!stick.active) ch.setMove(f, s, t);
}

// the room through the palm
let handAt = 0, handGap = 260;
function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
function hand() {
  const now = performance.now();
  const d = ch.hazard();
  const moving = Math.abs(ch.inFwd) > 0.05 || Math.abs(ch.inStrafe) > 0.05;
  if (d > 2.2 || !moving) { handAt = 0; return; }
  handGap = 90 + 420 * (d / 2.2);
  if (now - handAt >= handGap) { handAt = now; buzz(Math.round(14 + 22 * (1 - d / 2.2))); }
}

function draw() {
  const W = innerWidth, H = innerHeight;
  ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(30,40,52,0.85)'); g.addColorStop(1, 'rgba(2,3,5,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (!booted) return;
  const r = Math.min(84, W * 0.16), padY = H - r - 28, padX = r + 26;
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(235,240,255,0.5)';
  ctx.beginPath(); ctx.arc(padX, padY, r, 0, Math.PI * 2); ctx.stroke();
  const kx = padX + Math.max(-1, Math.min(1, stick.dx / 70)) * r * 0.55;
  const ky = padY + Math.max(-1, Math.min(1, stick.dy / 70)) * r * 0.55;
  ctx.fillStyle = 'rgba(235,240,255,0.55)';
  ctx.beginPath(); ctx.arc(kx, ky, r * 0.22, 0, Math.PI * 2); ctx.fill();
  const ax = W - padX, ay = padY;
  ctx.strokeStyle = press.holding ? 'rgba(255,214,120,0.95)' : 'rgba(235,240,255,0.5)';
  ctx.beginPath(); ctx.arc(ax, ay, r, 0, Math.PI * 2); ctx.stroke();
  const frac = Math.max(0, ch.hp / 6);
  ctx.lineWidth = 9;
  ctx.strokeStyle = frac > 0.55 ? 'rgba(120,220,160,0.9)' : frac > 0.28 ? 'rgba(255,205,90,0.95)' : 'rgba(255,90,90,0.95)';
  ctx.beginPath(); ctx.arc(ax, ay, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
  if (flash > 0.01) { ctx.fillStyle = 'rgba(200,30,30,' + flash * 0.45 + ')'; ctx.fillRect(0, 0, W, H); flash *= 0.9; }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (booted) {
    keyMove();
    const hp = ch.hp;
    ch.update(dt);
    if (ch.hp < hp) { flash = 1; buzz([70, 50, 70]); }
    audio.setListener(ch.px, ch.py, ch.angle);
    audio.setFacing(ch.angle);
    hand();
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
