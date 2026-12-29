// audio2.js — recorded sound, played in space. Nothing here is generated.
export class Audio {
  constructor() {
    this.ctx = null;
    this.buf = new Map();
    this.voices = new Map();
  }

  async init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.95; this.master.connect(c.destination);
    this.amb = c.createGain(); this.amb.gain.value = 0.5; this.amb.connect(this.master);
    this.fx = c.createGain(); this.fx.gain.value = 1.0; this.fx.connect(this.master);
    this.vox = c.createGain(); this.vox.gain.value = 1.0; this.vox.connect(this.master);
    this.setListener(0, 0, Math.PI / 2);
    if (c.state === 'suspended') { try { await c.resume(); } catch (e) {} }
  }

  now() { return this.ctx.currentTime; }

  setListener(x, y, a) {
    const l = this.ctx.listener;
    const fx = Math.cos(a), fy = Math.sin(a);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = y; l.positionZ.value = 0;
      l.forwardX.value = fx; l.forwardY.value = fy; l.forwardZ.value = 0;
      l.upX.value = 0; l.upY.value = 0; l.upZ.value = 1;
    } else {
      l.setPosition(x, y, 0); l.setOrientation(fx, fy, 0, 0, 0, 1);
    }
  }

  panner(x, y, model) {
    const p = this.ctx.createPanner();
    p.panningModel = model || 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 1.6; p.maxDistance = 80; p.rolloffFactor = 1.05;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = 0; }
    else p.setPosition(x, y, 0);
    return p;
  }

  async loadList(list, onProgress) {
    let done = 0;
    const total = list.length;
    await Promise.all(list.map(async (path) => {
      try {
        const r = await fetch(path);
        const b = await r.arrayBuffer();
        const buf = await this.ctx.decodeAudioData(b);
        this.buf.set(path, buf);
      } catch (e) { console.warn('load failed', path, e); }
      done++;
      if (onProgress) onProgress(done / total);
    }));
    return this.buf.size;
  }

  // one recorded sound, in space
  play(path, x, y, opts) {
    const buf = this.buf.get(path);
    if (!buf) return null;
    const o = opts || {};
    const c = this.ctx;
    const t = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate || 1;
    const g = c.createGain();
    g.gain.value = o.gain == null ? 1 : o.gain;
    const dest = o.bus === 'vox' ? this.vox : o.bus === 'amb' ? this.amb : this.fx;
    if (x != null) {
      const p = this.panner(x, y, o.hrtf ? 'HRTF' : 'equalpower');
      if (o.ref) p.refDistance = o.ref;
      if (o.roll != null) p.rolloffFactor = o.roll;
      src.connect(g).connect(p).connect(dest);
    } else {
      src.connect(g).connect(dest);
    }
    src.start(t, o.offset || 0);
    if (o.dur) src.stop(t + o.dur);
    return { src, gain: g, end: t + (o.dur || buf.duration) };
  }

  voiceDuration(n) {
    const b = this.buf.get('audio/' + String(n).padStart(3, '0') + '.mp3');
    return b ? b.duration : 0;
  }

  // a line of speech, resolved when its file is over
  line(n, x, y, opts) {
    const path = 'audio/' + String(n).padStart(3, '0') + '.mp3';
    const buf = this.buf.get(path);
    const dur = buf ? buf.duration : 1.5;
    const o = Object.assign({ bus: 'vox', hrtf: true, gain: 1 }, opts || {});
    this.play(path, x, y, o);
    this.duck(true);
    return new Promise((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; this.duck(false); resolve(); };
      setTimeout(fin, Math.round(dur * 1000) + 120);
    });
  }

  duck(on) {
    const t = this.now();
    this.amb.gain.setTargetAtTime(on ? 0.26 : 0.5, t, 0.15);
  }

  loop(path, x, y, gain, ref) {
    const buf = this.buf.get(path);
    if (!buf) return null;
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true;
    const g = c.createGain(); g.gain.value = gain;
    if (x != null) { const p = this.panner(x, y, 'equalpower'); p.refDistance = ref || 2; src.connect(g).connect(p).connect(this.amb); }
    else src.connect(g).connect(this.amb);
    src.start();
    return { src, gain: g };
  }

  // his heading, quietly, under everything
  startCompass() {
    const c = this.ctx;
    const g = c.createGain(); g.gain.value = 0.05;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 330;
    const o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 220;
    const g2 = c.createGain(); g2.gain.value = 0.5;
    if (p) { o.connect(g); o2.connect(g2).connect(g); g.connect(p).connect(this.amb); }
    else { o.connect(g); o2.connect(g2).connect(g); g.connect(this.amb); }
    o.start(); o2.start();
    this.compass = { pan: p, osc: o };
  }

  setFacing(a) {
    if (!this.compass) return;
    const t = this.now();
    if (this.compass.pan) this.compass.pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, Math.cos(a) * 0.9)), t, 0.08);
    this.compass.osc.frequency.setTargetAtTime(300 + 90 * Math.sin(a), t, 0.12);
  }
}
