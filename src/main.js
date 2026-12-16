// Açılış: çizimciyi kurar, varlıkları indirir (ilerleme çubuğuyla), giriş ve sonuç ekranlarını yönetir.

import * as THREE from 'three';
import { assets } from './core/assets.js';
import { sfx } from './core/sfx.js';
import { Play } from './game/play.js';
import { run, clock } from './game/run.js';
import { el, button, iconButton, setIcon, modal } from './ui/dom.js';
import { TEXTURES, MODELS, IMAGES } from './rooms/index.js';
import DATA from './data/game.json';

const app = document.getElementById('app');
let renderer = null;
let play = null;

function fail(msg) {
  document.getElementById('boot-msg').textContent = msg;
}

async function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 2, powerPreference: 'high-performance' });
  } catch {
    fail('Bu tarayıcı üç boyutlu çizimi (WebGL) desteklemiyor. Chrome, Safari ya da Firefox’un güncel sürümüyle açın.');
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.className = 'view';
  assets.init(renderer);
  const fill = document.getElementById('boot-fill');
  const msg = document.getElementById('boot-msg');
  assets.onProgress = (n, total) => {
    fill.style.width = `${Math.round((100 * n) / Math.max(total, 1))}%`;
    msg.textContent = `Oyun yükleniyor: ${n} / ${total}`;
  };
  try {
    await Promise.all([
      document.fonts.load('700 20px "El Messiri"'),
      document.fonts.load('700 20px Nunito'),
      assets.loadTextures(TEXTURES),
      assets.loadImages(IMAGES),
      assets.loadModels(MODELS, 'models'),
      assets.loadModels(DATA.rooms.map((r) => 'room_' + r.id), 'rooms'),
      sfx.load(),
    ]);
  } catch (e) {
    console.error(e);
    fail('Oyun dosyaları indirilemedi. İnternet bağlantını kontrol edip sayfayı yenile.');
    return;
  }
  document.getElementById('boot').remove();
  title();
}

function clear() {
  if (play) { play.dispose(); play = null; }
  app.replaceChildren();
}

function star(n = 8) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n, r = i % 2 === 0 ? 46 : 30;
    pts.push(`${(Math.sin(a) * r).toFixed(1)},${(-Math.cos(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function title() {
  clear();
  const s = el('div', 'title');
  s.appendChild(el('div', 'sky'));
  const tr = el('div', 'top-right');
  const snd = iconButton(sfx.muted ? 'mute' : 'sound', 'Ses', () => { sfx.setMuted(!sfx.muted); setIcon(snd, sfx.muted ? 'mute' : 'sound'); });
  tr.appendChild(snd);
  if (document.fullscreenEnabled) tr.appendChild(iconButton('full', 'Tam ekran', () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }));
  s.appendChild(tr);
  const em = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  em.setAttribute('viewBox', '-50 -50 100 100');
  em.setAttribute('class', 'emblem');
  em.setAttribute('aria-hidden', 'true');
  em.innerHTML = `<polygon points="${star()}"/><polygon points="${star()}" transform="scale(.62)"/>` +
    Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<circle cx="${(Math.sin(a) * 46).toFixed(1)}" cy="${(-Math.cos(a) * 46).toFixed(1)}" r="3"/>`; }).join('');
  s.appendChild(em);
  s.appendChild(el('h1', '', DATA.texts.title));
  s.appendChild(el('p', 'sub', DATA.texts.subtitle));
  const menu = el('div', 'menu');
  const saved = run.saved();
  if (saved) {
    const b = button('', 'btn primary big', () => start(true));
    b.append(el('span', '', 'Kaldığın yerden sürdür'), el('small', '', `Mühür ${saved.seals.length}/8 · kalan süre ${clock(saved.timeLeft)}`));
    menu.appendChild(b);
    menu.appendChild(button('Yeni oyun', 'btn', () => {
      modal(app, 'Yeni oyun', 'Yarım kalan oyunun silinir ve baştan başlarsın. Emin misin?', [['Baştan başla', 'primary'], ['Vazgeç', 'ghost']], (i) => { if (i === 0) { run.abandon(); start(false); } });
    }));
  } else {
    const b = button('', 'btn primary big', () => start(false));
    b.append(el('span', '', 'Oyuna başla'), el('small', '', 'Avlu ve sekiz oda · 25 dakika'));
    menu.appendChild(b);
  }
  menu.appendChild(button('Nasıl oynanır?', 'btn', () => {
    const v = el('div', 'intro');
    v.appendChild(el('p', '', DATA.texts.intro));
    v.appendChild(el('p', 'gold', DATA.texts.controls_touch));
    v.appendChild(el('p', 'gold', DATA.texts.controls_desktop));
    for (const ln of DATA.texts.rules.split('\n')) v.appendChild(el('p', 'dim', ln));
    modal(app, 'Nasıl oynanır?', v, [['Tamam', 'primary']], null, { wide: true });
  }));
  s.appendChild(menu);
  const best = run.best();
  if (best) s.appendChild(el('p', 'best', `En iyi sonucun: ${best.rank} · ${clock(best.elapsed)}`));
  app.appendChild(s);
}

function start(resume) {
  sfx.unlock();
  clear();
  app.appendChild(renderer.domElement);
  play = new Play(app, renderer, DATA, { resume, onExit: () => title(), onFinish: (r) => result(r) });
}

function result(r) {
  clear();
  sfx.play('win');
  const s = el('div', 'result');
  s.appendChild(el('h1', '', 'Avlunun kapısı açıldı'));
  s.appendChild(el('div', 'rank', r.rank));
  const stats = el('div', 'stats');
  for (const [label, v] of [['Süre', clock(r.elapsed)], ['İpucu', String(r.hints)], ['Yanlış', String(r.wrong)]]) {
    const d = el('div', 'stat');
    d.append(el('b', '', v), el('span', '', label));
    stats.appendChild(d);
  }
  s.appendChild(stats);
  s.appendChild(el('p', '', 'Sekiz yıldız:'));
  const names = el('div', 'names');
  for (const rd of DATA.rooms) names.appendChild(el('div', '', rd.name));
  s.appendChild(names);
  s.appendChild(el('p', 'gold', DATA.texts.finished));
  const menu = el('div', 'menu');
  menu.appendChild(button('Ana menü', 'btn primary', () => title()));
  s.appendChild(menu);
  app.appendChild(s);
}

boot();
