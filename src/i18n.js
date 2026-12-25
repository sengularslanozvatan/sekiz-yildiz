// Dil: Türkçe (asıl), İngilizce, Arapça.
// Oyundaki her yazı Türkçesiyle yazılır ve _t(…) ile çevrilir (import { t as _t }). Çeviriler src/data/i18n/<dil>.json'dadır:
// anahtar Türkçe metnin kendisi, değer çevirisi. Kişiler ve kayıtlar ise src/data/game.<dil>.json'dadır.
// Değişken içeren metinlerde {ad} yer tutucusu kullanılır: _t('Mühür {n}/8', { n: 3 }).
// Dil açılış ekranında seçilir; değişince sayfa yeniden yüklenir.

import EN from './data/i18n/en.json';
import AR from './data/i18n/ar.json';

const STORE = 'sekiz-yildiz-dil';
// ready: false olan dil açılış ekranında gösterilmez.
export const LANGS = [
  { id: 'tr', name: 'Türkçe' },
  { id: 'en', name: 'English' },
  { id: 'ar', name: 'العربية', ready: false }, // çevirisi bitene kadar seçimde görünmez (?dil=ar ile denenir)
];
const DICT = { en: EN, ar: AR };

function readLang() {
  const q = new URLSearchParams(location.search).get('dil');
  if (q && LANGS.some((l) => l.id === q)) return q;
  try { const s = localStorage.getItem(STORE); if (LANGS.some((l) => l.id === s)) return s; } catch { /* depo kapalı */ }
  return null;
}

/** Seçili dil; henüz seçilmediyse null (açılışta sorulur). */
export let LANG = readLang();
export const chosen = () => LANG !== null;
export const lang = () => LANG || 'tr';
export const rtl = () => lang() === 'ar';

export function setLang(id) {
  try { localStorage.setItem(STORE, id); } catch { /* depo kapalı */ }
  LANG = id;
}

const missing = new Set();

/** Türkçe metni seçili dile çevirir; çeviri yoksa Türkçesi kalır. */
export function t(tr, vars) {
  let s = tr;
  const L = lang();
  if (L !== 'tr') {
    const d = DICT[L];
    if (d && Object.prototype.hasOwnProperty.call(d, tr) && d[tr]) s = d[tr];
    else if (import.meta.env.DEV && !missing.has(tr)) { missing.add(tr); console.warn(`[çeviri yok: ${L}]`, tr); }
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Sayıları seçili dilde yazar (Arapçada da batı rakamları kullanılır: bulmacalar rakamlara dayanıyor). */
export const num = (n) => String(n);

const _t = t; // anahtar tarayıcısı (tools/i18n-keys.mjs) _t(…) biçimini arar
if (import.meta.env.DEV) window.__missing = missing;

/** Sayfanın dil ve yön ayarı. */
export function applyDocLang() {
  document.documentElement.lang = lang();
  document.documentElement.dir = rtl() ? 'rtl' : 'ltr';
  document.title = _t('Sekiz Yıldız');
}
