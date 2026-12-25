// Açılış: çizimciyi kurar, varlıkları indirir (ilerleme çubuğuyla), giriş ve sonuç ekranlarını yönetir.

import * as THREE from 'three';
import { assets } from './core/assets.js';
import { sfx } from './core/sfx.js';
import { Play } from './game/play.js';
import { run, clock } from './game/run.js';
import { el, button, iconButton, setIcon, modal } from './ui/dom.js';
import { TEXTURES, MODELS, IMAGES } from './rooms/index.js';
import TR from './data/game.json';
import EN from './data/game.en.json';
import AR from './data/game.ar.json';
import { t as _t, lang, chosen, setLang, LANGS, applyDocLang } from './i18n.js';

const DATA = { tr: TR, en: EN, ar: AR }[lang()];
applyDocLang();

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
    fail(_t("Bu tarayıcı üç boyutlu çizimi (WebGL) desteklemiyor. Chrome, Safari ya da Firefox’un güncel sürümüyle açın."));
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.domElement.className = 'view';
  assets.init(renderer);
  const fill = document.getElementById('boot-fill');
  document.getElementById('boot-title').textContent = DATA.texts.title;
  // İlerleme yazıyla gösterilmez (yalnızca çubuk); ekran okuyucular için çubuğun etiketi seçilen dilde
  const bar = fill.parentElement;
  assets.onProgress = (n, total) => {
    fill.style.width = `${Math.round((100 * n) / Math.max(total, 1))}%`;
    bar.setAttribute('aria-label', _t("Oyun yükleniyor: {n} / {total}", { n: n, total: total }));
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
    fail(_t("Oyun dosyaları indirilemedi. İnternet bağlantını kontrol edip sayfayı yenile."));
    return;
  }
  document.getElementById('boot').remove();
  if (chosen()) title(); else chooseLanguage();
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

/** Dil değişince sayfa yeniden yüklenir (bütün metinler açılışta seçilen dille kurulur). */
function switchLanguage(id) {
  if (id === lang() && chosen()) return;
  setLang(id);
  location.reload();
}

function langRow() {
  const row = el('div', 'lang-row');
  for (const L of LANGS.filter((x) => x.ready !== false || x.id === lang())) {
    const b = button(L.name, 'btn lang' + (L.id === lang() && chosen() ? ' active' : ''), () => switchLanguage(L.id));
    b.setAttribute('lang', L.id);
    row.appendChild(b);
  }
  return row;
}

/** İlk açılışta: dil seçimi. */
function chooseLanguage() {
  clear();
  const s = el('div', 'title');
  s.appendChild(el('div', 'sky'));
  s.appendChild(el('h1', '', 'Sekiz Yıldız · Eight Stars · النجوم الثمانية'));
  s.appendChild(el('p', 'sub', 'Dil seçin · Choose a language · اختر اللغة'));
  const menu = el('div', 'menu');
  menu.appendChild(langRow());
  s.appendChild(menu);
  app.appendChild(s);
}

function title() {
  clear();
  const s = el('div', 'title');
  s.appendChild(el('div', 'sky'));
  s.appendChild(langRow()).classList.add('top-left');
  const tr = el('div', 'top-right');
  const snd = iconButton(sfx.muted ? 'mute' : 'sound', _t("Ses"), () => { sfx.setMuted(!sfx.muted); setIcon(snd, sfx.muted ? 'mute' : 'sound'); });
  tr.appendChild(snd);
  if (document.fullscreenEnabled) tr.appendChild(iconButton('full', _t("Tam ekran"), () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); }));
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
    b.append(el('span', '', _t("Kaldığın yerden sürdür")), el('small', '', _t("Mühür {n}/8 · kalan süre {timeLeft}", { n: saved.seals.length, timeLeft: clock(saved.timeLeft) })));
    menu.appendChild(b);
    menu.appendChild(button(_t("Yeni oyun"), 'btn', () => {
      modal(app, _t("Yeni oyun"), _t("Yarım kalan oyunun silinir ve baştan başlarsın. Emin misin?"), [[_t("Baştan başla"), 'primary'], [_t("Vazgeç"), 'ghost']], (i) => { if (i === 0) { run.abandon(); start(false); } });
    }));
  } else {
    const b = button('', 'btn primary big', () => start(false));
    b.append(el('span', '', _t("Oyuna başla")), el('small', '', _t("Avlu ve sekiz oda · 25 dakika")));
    menu.appendChild(b);
  }
  menu.appendChild(button(_t("Nasıl oynanır?"), 'btn', () => {
    const v = el('div', 'intro');
    v.appendChild(el('p', '', DATA.texts.intro));
    v.appendChild(el('p', 'gold', DATA.texts.controls_touch));
    v.appendChild(el('p', 'gold', DATA.texts.controls_desktop));
    for (const ln of DATA.texts.rules.split('\n')) v.appendChild(el('p', 'dim', ln));
    modal(app, _t("Nasıl oynanır?"), v, [[_t("Tamam"), 'primary']], null, { wide: true });
  }));
  s.appendChild(menu);
  const best = run.best();
  if (best) s.appendChild(el('p', 'best', _t("En iyi sonucun: {rank} · {elapsed}", { rank: best.rank, elapsed: clock(best.elapsed) })));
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
  s.appendChild(el('h1', '', _t("Avlunun kapısı açıldı")));
  s.appendChild(el('div', 'rank', r.rank));
  const stats = el('div', 'stats');
  for (const [label, v] of [[_t("Süre"), clock(r.elapsed)], [_t("İpucu"), String(r.hints)], [_t("Yanlış"), String(r.wrong)]]) {
    const d = el('div', 'stat');
    d.append(el('b', '', v), el('span', '', label));
    stats.appendChild(d);
  }
  s.appendChild(stats);
  s.appendChild(el('p', '', _t("Sekiz yıldız:")));
  const names = el('div', 'names');
  for (const rd of DATA.rooms) names.appendChild(el('div', '', rd.name));
  s.appendChild(names);
  s.appendChild(el('p', 'gold', DATA.texts.finished));
  const menu = el('div', 'menu');
  menu.appendChild(button(_t("Ana menü"), 'btn primary', () => title()));
  s.appendChild(menu);
  app.appendChild(s);
}

boot();
