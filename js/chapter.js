// chapter.js — one chapter: the pass, the dam, the tithe, the years, the door.
import { SPOT, START, dist, resolveCollision, surfaceAt, rayAhead } from './world.js';

const SPEED = 2.0;
const TURN = 2.4;
const R = 0.35;

export class Chapter {
  constructor(audio, opts) {
    this.audio = audio;
    this.opts = opts || {};
    this.onEnd = this.opts.onEnd || function () {};
    this.reset();
  }

  reset() {
    this.px = START.x; this.py = START.y; this.angle = START.angle;
    this.inFwd = 0; this.inStrafe = 0; this.inTurn = 0;
    this.time = 0; this.year = 17;
    this.strength = 2;
    this.flags = {};
    this.scene = 'arrival';
    this.queue = [];
    this.speaking = false;
    this.speakingUntil = 0;
    this.waitUntil = 0;
    this.choice = null;
    this.option = null;
    this.choiceTimer = 0;
    this.choiceIndex = 0;
    this.over = false;
    this.enemies = [];
    this.hp = 6;
    this.recover = 0;
    this.guarding = false;
    this.stepAcc = 0;
    this.noise = 0;
    this.nour = { x: SPOT.nour.x, y: SPOT.nour.y };
    this.assistT = 0;
    this.assistTarget = null;
    this.events = [];
    this.doorT = 0;
  }

  log(n, d) { this.events.push({ t: +this.time.toFixed(2), n, d: d == null ? null : d }); }

  // ---------- speech ----------
  say(n, pos, gap) { this.queue.push({ n, pos: pos || null, gap: gap || 0 }); }
  after(fn) { this.queue.push({ fn }); }

  updateSpeech(dt) {
    if (this.speaking) {
      if (this.time < this.speakingUntil) return;
      this.speaking = false;
      this.waitUntil = this.time + 0.35 + (this.speakingGap || 0);
      this.log('line', this.speakingN);
      return;
    }
    if (!this.queue.length || this.time < this.waitUntil) return;
    const head = this.queue.shift();
    if (head.fn) { head.fn(); return; }
    this.speaking = true;
    this.speakingN = head.n;
    this.speakingGap = head.gap || 0;
    const dur = this.audio.voiceDuration ? this.audio.voiceDuration(head.n) : 3;
    this.speakingUntil = this.time + Math.max(0.6, dur) + 0.05;
    const p = head.pos;
    const d = p ? dist(this.px, this.py, p.x, p.y) : 0;
    this.audio.line(head.n, p ? p.x : null, p ? p.y : null, { gain: p ? Math.min(4, 1 + d * 0.15) : 1 });
  }

  // ---------- input ----------
  setMove(f, s, t) { this.inFwd = f || 0; this.inStrafe = s || 0; this.inTurn = t || 0; }
  setGuard(on) { this.guarding = !!on; }

  tap() {
    if (this.over) return;
    if (this.option) { this.pick(this.option); return; }
    if (this.recover > 0) { this.audio.play('sfx/cloth_1.mp3', null, null, { gain: 0.3 }); return; }
    const e = this.enemies.find((x) => x.state !== 'down');
    if (!e) { this.audio.play('sfx/cloth_1.mp3', null, null, { gain: 0.35 }); this.recover = 0.3; return; }
    const d = dist(this.px, this.py, e.x, e.y);
    if (e.state === 'windup' && d < 3.2) {
      this.audio.play('sfx/parry_1.mp3', e.x, e.y, { gain: 1, hrtf: true });
      e.hp -= 1; e.state = 'stagger'; e.t = 1.0;
      this.pushEnemy(e, 1.0);
      this.recover = 0.25;
      this.log('parry');
    } else if (d < 2.3) {
      this.audio.play('sfx/hit_metal_' + (1 + Math.floor(Math.random() * 3)) + '.mp3', e.x, e.y, { gain: 0.9, hrtf: true, rate: 0.92 + Math.random() * 0.16 });
      e.hp -= 1;
      this.audio.play('sfx/hit_body_' + (1 + Math.floor(Math.random() * 2)) + '.mp3', e.x, e.y, { gain: 0.8, hrtf: true });
      e.state = 'windup'; e.t = 0.66;
      this.recover = 0.45;
      this.log('hit');
    } else {
      this.audio.play('sfx/cloth_2.mp3', null, null, { gain: 0.4 });
      this.recover = 0.3;
    }
    if (e.hp <= 0) this.down(e);
  }

  pushEnemy(e, a) {
    const dx = e.x - this.px, dy = e.y - this.py, d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * a; e.y += (dy / d) * a;
  }

  // ---------- movement ----------
  updateMove(dt) {
    const holding = this.inFwd > 0.5 && this.inStrafe === 0 && this.inTurn === 0;
    if (holding && !this.guarding) this.assistT += dt; else this.assistT = 0;
    const b = this.assistT > 0.6 ? this.beacon() : null;
    this.assistTarget = b ? b.id : null;
    if (b) {
      let want = Math.atan2(b.y - this.py, b.x - this.px);
      if (this.hazard() < 1.1) {
        const l = rayAhead(this.px, this.py, want + 0.85, 4, null);
        const r = rayAhead(this.px, this.py, want - 0.85, 4, null);
        want += l >= r ? 0.85 : -0.85;
      }
      let d = want - this.angle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      this.angle += Math.sign(d) * Math.min(Math.abs(d), 1.6 * dt);
    } else {
      this.angle += this.inTurn * TURN * dt;
    }
    const fwd = this.inFwd * SPEED * (this.inFwd > 0 ? 1 : 0.6);
    const side = this.inStrafe * SPEED * 0.8;
    const ca = Math.cos(this.angle), sa = Math.sin(this.angle);
    const extra = [];
    if (this.scene === 'dam' && this.enemies.length) for (const e of this.enemies) extra.push({ x: e.x, y: e.y, r: 0.45 });
    const res = resolveCollision(this.px + (ca * fwd - sa * side) * dt, this.py + (sa * fwd + ca * side) * dt, R, extra);
    const moved = Math.hypot(res.x - this.px, res.y - this.py);
    this.px = res.x; this.py = res.y;
    this.speed = moved / Math.max(dt, 1e-6);
    if (res.hit && moved < 0.001) {
      if (!this._bump || this.time > this._bump) {
        this.audio.play(res.kind === 'fire' ? 'sfx/fire_loop.mp3' : 'sfx/knock_wood.mp3', null, null, { gain: 0.35 });
        this._bump = this.time + 0.4;
      }
    }
    this.stepAcc += moved;
    if (this.stepAcc > 0.65) {
      this.stepAcc = 0;
      const surf = surfaceAt(this.px, this.py);
      const set = surf === 'wood' ? ['sfx/step_wood_1.mp3', 'sfx/step_wood_2.mp3'] : ['sfx/step_stone_1.mp3', 'sfx/step_stone_2.mp3', 'sfx/step_stone_3.mp3'];
      this.audio.play(set[Math.floor(Math.random() * set.length)], null, null, { gain: 0.35 + 0.5 * Math.min(1, this.speed / 2) });
    }
  }

  hazard() {
    const extra = [];
    for (const e of this.enemies) if (e.state !== 'down') extra.push({ x: e.x, y: e.y, r: 0.45 });
    return rayAhead(this.px, this.py, this.angle, 3, extra);
  }

  beacon() {
    const s = this.scene;
    if (s === 'arrival') return { id: 'nour', x: this.nour.x, y: this.nour.y };
    if (s === 'dam') return this.enemies.length ? { id: 'enemy', x: this.enemies[0].x, y: this.enemies[0].y } : { id: 'dam', x: SPOT.dam.x, y: SPOT.dam.y };
    if (s === 'gate') return { id: 'gate', x: SPOT.rashid.x, y: SPOT.rashid.y };
    if (s === 'teacher') return { id: 'teacher', x: SPOT.hayyan.x, y: SPOT.hayyan.y };
    if (s === 'tithe' || s === 'time') return { id: 'fire', x: SPOT.fire.x, y: SPOT.fire.y };
    if (s === 'door') return { id: 'door', x: SPOT.door.x, y: SPOT.door.y };
    return null;
  }

  // ---------- the night ----------
  start() {
    this.log('start');
    this.scene = 'arrival';
    this.audio.play('sfx/bell_1.mp3', SPOT.door.x, SPOT.door.y, { gain: 0.9, ref: 6, roll: 0.5 });
    this.say(1, null);
    this.say(2, null);
    this.say(3, null);
  }

  update(dt) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (!this.over) {
      this.updateMove(dt);
      this.updateScenes(dt);
      this.updateChoices(dt);
      this.updateCombat(dt);
    }
    this.updateSpeech(dt);
  }

  updateScenes(dt) {
    const s = this.scene;
    if (s === 'arrival') {
      if (!this.flags.nourSeen && this.py > -22) {
        this.flags.nourSeen = true;
        for (let n = 4; n <= 15; n++) this.say(n, this.nour);
        this.after(() => { this.scene = 'walkDam'; });
      }
    } else if (s === 'walkDam') {
      if (dist(this.px, this.py, SPOT.raider.x, SPOT.raider.y) < 7 && !this.flags.raider) {
        this.flags.raider = true;
        this.scene = 'dam';
        for (let n = 16; n <= 25; n++) this.say(n, SPOT.raider);
        this.after(() => this.startFight('raider', SPOT.raider.x, SPOT.raider.y, 5, 2.2));
      }
    } else if (s === 'dam') {
      if (this.flags.raiderDown && !this.flags.damChoice) {
        this.flags.damChoice = true;
        for (let n = 29; n <= 31; n++) this.say(n, null);
        this.after(() => this.offer([{ key: 'spare', line: 32 }, { key: 'kill', line: 33 }], 900));
      }
    } else if (s === 'gate') {
      if (!this.flags.gate && this.py > 25) {
        this.flags.gate = true;
        for (let n = 34; n <= 38; n++) this.say(n, SPOT.rashid);
        this.after(() => { this.scene = 'teacher'; });
      }
    } else if (s === 'teacher') {
      if (!this.flags.teacher && dist(this.px, this.py, SPOT.hayyan.x, SPOT.hayyan.y) < 5) {
        this.flags.teacher = true;
        for (let n = 40; n <= 47; n++) this.say(n, SPOT.hayyan);
        this.after(() => { this.scene = 'tithe'; this.flags.statusReady = true; });
      }
    } else if (s === 'tithe') {
      if (!this.flags.tithe && dist(this.px, this.py, SPOT.fire.x, SPOT.fire.y) < 6) {
        this.flags.tithe = true;
        for (let n = 48; n <= 57; n++) this.say(n, SPOT.fire);
        this.after(() => this.offer([{ key: 'sect', line: 58 }, { key: 'valley', line: 59 }], 1300));
      }
    } else if (s === 'time') {
      if (!this.flags.timeOffer) {
        this.flags.timeOffer = true;
        for (let n = 61; n <= 65; n++) this.say(n, null);
        this.after(() => this.offer([{ key: 'y1', line: 66 }, { key: 'y3', line: 67 }, { key: 'y10', line: 68 }, { key: 'y0', line: 69 }], 1400));
      }
    } else if (s === 'door') {
      if (dist(this.px, this.py, SPOT.door.x, SPOT.door.y) < 3 && !this.flags.door) {
        this.flags.door = true;
        for (let n = 101; n <= 112; n++) this.say(n, null);
        this.after(() => { this.over = true; this.onEnd('end'); });
      }
    }
  }

  offer(options, chimeAt) {
    this.options = options;
    this.choiceIndex = 0;
    this.choiceTimer = 0.2;
    this.option = null;
    this.offering = true;
  }

  updateChoices(dt) {
    if (!this.offering) return;
    if (this.speaking || this.queue.length || this.time < this.waitUntil) return;
    this.choiceTimer -= dt;
    if (this.choiceTimer > 0) return;
    const o = this.options[this.choiceIndex % this.options.length];
    this.choiceIndex++;
    this.option = o.key;
    this.audio.play('sfx/knock_wood.mp3', null, null, { gain: 0.5 });
    const dur = this.audio.voiceDuration ? this.audio.voiceDuration(o.line) : 2;
    this.audio.line(o.line, null, null, { gain: 1 });
    this.choiceTimer = Math.max(2.2, dur + 0.9);
  }

  pick(key) {
    if (!this.offering) return;
    this.offering = false;
    this.option = null;
    this.choice = this.choice || {};
    this.choice[this.scene] = key;
    this.log('pick', key);
    if (key === 'spare' || key === 'kill') {
      this.scene = 'toSect';
      this.after(() => { this.scene = 'gate'; });
    } else if (key === 'sect' || key === 'valley') {
      this.scene = 'time';
      this.flags.titheSide = key;
    } else if (key.startsWith('y')) {
      const years = key === 'y1' ? 1 : key === 'y3' ? 3 : key === 'y10' ? 10 : 0;
      this.year += years;
      this.strength += years === 0 ? 0 : years === 1 ? 1 : years === 3 ? 2 : 4;
      this.scene = 'after';
      this.say(years === 0 ? 73 : years === 1 ? 70 : years === 3 ? 71 : 72, null);
      this.hp = 6;
      for (let n = 74; n <= 81; n++) this.say(n, SPOT.nour);
      this.after(() => this.startFight('rashid', SPOT.hall.x, SPOT.hall.y, 5, 2.4));
    }
  }

  // ---------- fighting ----------
  startFight(id, x, y, hp, speed) {
    this.enemies = [{ id, x, y, hp, maxHp: hp, speed, state: 'idle', t: 1.2, stepT: 0, breathT: 0.6 }];
    this.log('fight', id);
  }

  updateCombat(dt) {
    if (this.recover > 0) this.recover -= dt;
    for (const e of this.enemies) {
      if (e.state === 'down') continue;
      const d = dist(this.px, this.py, e.x, e.y);
      e.t -= dt;
      e.breathT -= dt;
      if (e.breathT <= 0) { e.breathT = 2.2 + Math.random(); if (d < 9) this.audio.play('sfx/breath_in.mp3', e.x, e.y, { gain: 0.8, hrtf: true }); }
      if (e.state === 'idle') {
        if (e.t <= 0) { e.state = 'approach'; e.t = 3; }
      } else if (e.state === 'approach') {
        const dx = this.px - e.x, dy = this.py - e.y, len = Math.hypot(dx, dy) || 1;
        e.x += (dx / len) * e.speed * dt; e.y += (dy / len) * e.speed * dt;
        e.stepT -= dt;
        if (e.stepT <= 0) { e.stepT = 0.36; this.audio.play('sfx/step_stone_' + (1 + Math.floor(Math.random() * 3)) + '.mp3', e.x, e.y, { gain: 0.7 }); }
        if (d < 1.8) { e.state = 'windup'; e.t = 0.58; this.audio.play('sfx/breath_out.mp3', e.x, e.y, { gain: 0.9, hrtf: true }); }
        else if (e.t <= 0) { e.state = 'recover'; e.t = 0.6; }
      } else if (e.state === 'windup') {
        if (e.t <= 0) {
          const dd = dist(this.px, this.py, e.x, e.y);
          if (dd < 2.3) {
            if (this.guarding) {
              this.audio.play('sfx/hit_metal_2.mp3', e.x, e.y, { gain: 0.7 });
            } else {
              this.hp -= 1;
              this.audio.play('sfx/hit_body_' + (1 + Math.floor(Math.random() * 2)) + '.mp3', null, null, { gain: 1 });
              this.log('hurt');
            }
          } else {
            this.audio.play('sfx/cloth_1.mp3', e.x, e.y, { gain: 0.6 });
          }
          e.state = 'recover'; e.t = 0.9 + Math.random() * 0.5;
        }
      } else if (e.state === 'recover') {
        if (e.t <= 0) { e.state = 'idle'; e.t = 2.2 + Math.random() * 1.6; }
      } else if (e.state === 'stagger') {
        if (e.t <= 0) { e.state = 'recover'; e.t = 0.4; }
      }
    }
    if (this.hp <= 0 && !this.over) {
      this.over = true;
      this.scene = 'dead';
      this.audio.play('sfx/fall_1.mp3', null, null, { gain: 1.1 });
      this.after(() => this.say(109, null));
      this.after(() => this.onEnd('dead'));
    }
  }

  down(e) {
    e.state = 'down';
    this.audio.play('sfx/fall_1.mp3', e.x, e.y, { gain: 1, hrtf: true });
    this.log('down', e.id);
    if (e.id === 'raider') {
      this.flags.raiderDown = true;
      this.enemies = [];
    } else if (e.id === 'rashid') {
      this.enemies = [];
      for (let n = 90; n <= 93; n++) this.say(n, null);
      this.after(() => {
        for (let n = 94; n <= 100; n++) this.say(n, null);
        this.after(() => { this.scene = 'door'; });
      });
    }
  }

  // ---------- asking ----------
  status() {
    if (!this.flags.statusReady || this.speaking || this.queue.length) return;
    this.queue.length = 0;
    for (let n = 94; n <= 100; n++) this.say(n, null);
  }
}
