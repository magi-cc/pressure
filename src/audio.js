import { lang } from './i18n/index.js';

/** Efectes sintètics amb Web Audio + veus pre-generades (MP3) si existeixen. */
export class AudioFX {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('pressure.muted') === '1';
    this.voices = new Set();
    this.voiceEl = null;
    this.manifestLoaded = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.noise = this.makeNoise();
      this.startCrowd();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('pressure.muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
    if (m && this.voiceEl) this.voiceEl.pause();
  }

  async loadVoices() {
    try {
      const res = await fetch(`./voice/${lang}/manifest.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const list = await res.json();
      this.voices = new Set(list);
    } catch {
      /* sense veus: només bafarades */
    }
    this.manifestLoaded = true;
  }

  /** Reprodueix la veu d'una frase si existeix. Retorna true si sona. */
  say(id) {
    if (this.muted || !this.voices.has(id)) return false;
    // la frase nova passa al davant: la que sonava baixa (la grada es trepitja, però s'entén)
    if (this.voiceEl && !this.voiceEl.ended) this.voiceEl.volume = 0.35;
    const el = new Audio(`./voice/${lang}/${id}.mp3`);
    el.volume = 0.95;
    el.play().catch(() => {});
    this.voiceEl = el;
    return true;
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  env(node, t, a, peak, dec) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    node.connect(g);
    g.connect(this.master);
    return g;
  }

  noiseBurst({ freq = 1000, q = 1, type = 'bandpass', peak = 0.3, a = 0.005, dec = 0.2, when = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    this.env(f, t, a, peak, dec);
    src.start(t, Math.random());
    src.stop(t + a + dec + 0.05);
  }

  tone({ freq, type = 'sine', peak = 0.3, a = 0.005, dec = 0.2, slide = 0, when = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + a + dec);
    this.env(o, t, a, peak, dec);
    o.start(t);
    o.stop(t + a + dec + 0.05);
    return o;
  }

  whistle(long = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = long ? 0.9 : 0.35;
    for (const f of [2750, 2930]) {
      const o = this.ctx.createOscillator();
      o.frequency.value = f;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 38;
      const lg = this.ctx.createGain();
      lg.gain.value = 120;
      lfo.connect(lg).connect(o.frequency);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.master);
      o.start(t);
      lfo.start(t);
      o.stop(t + dur + 0.05);
      lfo.stop(t + dur + 0.05);
    }
  }

  bounce(s = 0.6) {
    this.tone({ freq: 120, slide: -70, peak: 0.5 * s + 0.1, dec: 0.18 });
    this.noiseBurst({ freq: 300, q: 0.8, peak: 0.25 * s, dec: 0.08 });
  }

  rim(s = 0.6) {
    for (const [f, p] of [
      [620, 0.18],
      [1240, 0.1],
      [1870, 0.07],
      [2650, 0.05],
    ])
      this.tone({ freq: f * (0.98 + Math.random() * 0.04), type: 'triangle', peak: p * (0.4 + s), dec: 0.35 + s * 0.3 });
    this.noiseBurst({ freq: 3000, q: 2, peak: 0.15 * s, dec: 0.05 });
  }

  board(s = 0.6) {
    this.tone({ freq: 180, slide: -60, peak: 0.35 * s + 0.1, dec: 0.12, type: 'square' });
    this.noiseBurst({ freq: 900, q: 1.2, peak: 0.25 * s, dec: 0.1 });
  }

  swish() {
    this.noiseBurst({ freq: 5200, q: 0.7, type: 'highpass', peak: 0.22, a: 0.03, dec: 0.32 });
    this.noiseBurst({ freq: 2500, q: 1.5, peak: 0.12, a: 0.02, dec: 0.25, when: 0.05 });
  }

  squeak() {
    this.tone({ freq: 1900, slide: 900, type: 'sawtooth', peak: 0.04, a: 0.01, dec: 0.09 });
  }

  heartbeat(intensity = 0.5) {
    this.tone({ freq: 62, slide: -20, peak: 0.35 * intensity + 0.1, dec: 0.12 });
    this.tone({ freq: 55, slide: -15, peak: 0.25 * intensity + 0.08, dec: 0.14, when: 0.18 });
  }

  cheer(big = 1) {
    this.noiseBurst({ freq: 1100, q: 0.5, peak: 0.35 * big, a: 0.15, dec: 1.6 });
    this.noiseBurst({ freq: 2400, q: 0.8, peak: 0.18 * big, a: 0.2, dec: 1.3 });
  }

  groan() {
    this.noiseBurst({ freq: 420, q: 1.2, peak: 0.35, a: 0.2, dec: 1.2 });
    this.tone({ freq: 220, slide: -110, type: 'sawtooth', peak: 0.05, a: 0.2, dec: 1.0 });
  }

  // Murmuri de grada: soroll greu i suau amb onades lentes (abans era un xiulet constant tipus ventilador).
  startCrowd() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.3;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 120;
    // onades: dos LFO lents i desacoblats modulen el volum
    const swell = ctx.createGain();
    swell.gain.value = 0.6;
    for (const [f, a] of [[0.11, 0.25], [0.29, 0.15]]) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = f;
      const amp = ctx.createGain();
      amp.gain.value = a;
      lfo.connect(amp).connect(swell.gain);
      lfo.start();
    }
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0;
    src.connect(hp).connect(lp).connect(swell).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  setCrowd(level) {
    if (!this.crowdGain) return;
    this.crowdGain.gain.setTargetAtTime(Math.max(0, level) * 0.045, this.ctx.currentTime, 0.6);
  }
}
