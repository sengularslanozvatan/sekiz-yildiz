// Ses efektleri (Web Audio). Tarayıcılar sesi ilk dokunuştan önce açmaz; unlock() ilk dokunuşta çağrılır.

import { assets } from './assets.js';

const MUSIC_MAX = 0.3;   // çok kısık: ortalama yaklaşık −35 dBFS, efektlerin çok altında
// tonlu uyarı sesleri sfxr'den (tools/make-sfx.mjs), eylem sesleri fiziksel benzetimden (tools/make-realsfx.py)
const NAMES = ['bad', 'found', 'ok', 'star', 'tap', 'win', 'whoosh',
  'scroll', 'paper', 'page', 'coins', 'clunk', 'stone', 'tick', 'unlock', 'chest', 'door', 'flame'];

class Sfx {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.muted = false;
    try { this.muted = localStorage.getItem('sekiz-yildiz-ses') === 'kapali'; } catch { /* tarayıcı depoyu kapatmış olabilir */ }
  }

  async load() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    await Promise.all(NAMES.map(async (n) => {
      try {
        const r = await fetch(assets.url(`audio/${n}.mp3`));
        this.buffers.set(n, await this.ctx.decodeAudioData(await r.arrayBuffer()));
      } catch { /* ses yüklenemezse oyun sessiz sürer */ }
    }));
  }

  /** Döngüdeki müzik (şadırvan): ilk istendiğinde yüklenir, sesi setMusic ile yumuşakça değişir. */
  async _loadMusic(name) {
    if (this._music || !this.ctx) return;
    this._music = { name, gain: this.ctx.createGain(), src: null, level: 0 };
    this._music.gain.gain.value = 0;
    this._music.gain.connect(this.ctx.destination);
    try {
      const r = await fetch(assets.url(`audio/${name}.mp3`));
      const buf = await this.ctx.decodeAudioData(await r.arrayBuffer());
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this._music.gain);
      src.start();
      this._music.src = src;
    } catch { /* müzik yüklenemezse oyun müziksiz sürer */ }
  }

  /** level: 0..1 (1 = müziğin en yüksek sesi). Sessize alınmışsa ya da sekme gizliyse 0. */
  setMusic(name, level) {
    if (!this.ctx) return;
    if (level > 0 && !this._music) this._loadMusic(name);
    const m = this._music;
    if (!m) return;
    const want = this.muted || document.hidden ? 0 : Math.max(0, Math.min(1, level));
    if (Math.abs(want - m.level) < 0.01) return;
    m.level = want;
    // MUSIC_MAX: arka planda çok kısık duyulan bir düzey
    m.gain.gain.setTargetAtTime(want * MUSIC_MAX, this.ctx.currentTime, 0.6);
  }

  unlock() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    try { localStorage.setItem('sekiz-yildiz-ses', m ? 'kapali' : 'acik'); } catch { /* yok say */ }
  }

  play(name, pitch = 1, volumeDb = 0) {
    if (this.muted || !this.ctx || !this.buffers.has(name)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers.get(name);
    src.playbackRate.value = pitch;
    const g = this.ctx.createGain();
    g.gain.value = Math.pow(10, volumeDb / 20) * 0.7;
    src.connect(g).connect(this.ctx.destination);
    src.start();
  }
}

export const sfx = new Sfx();
