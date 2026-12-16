// Ses efektleri (Web Audio). Tarayıcılar sesi ilk dokunuştan önce açmaz; unlock() ilk dokunuşta çağrılır.

import { assets } from './assets.js';

const NAMES = ['bad', 'clunk', 'found', 'ok', 'star', 'tap', 'tick', 'unlock', 'whoosh', 'win'];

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
