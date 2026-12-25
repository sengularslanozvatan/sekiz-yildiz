// Oyunun oturumu: geri sayım, ipucu ve yanlış deneme sayıları, envanter, mühürler ve kayıt.
// Süre "yumuşak"tır: sıfırın altına inse de oyun sürer, yalnızca sonuçtaki unvan düşer.
// İlerleme tarayıcının yerel deposunda (localStorage) saklanır; başka cihaza taşınmaz.

import { t as _t, lang } from '../i18n.js';

export const TOTAL_SECONDS = 25 * 60;
export const HINT_COST = 30;
export const SOLVE_COST = 60;
export const WRONG_COST = 10;
// her dilin kaydı ayrı: envanterdeki adlar kaydedildiği dilde saklanıyor
const KEY = 'sekiz-yildiz-kayit' + (lang() === 'tr' ? '' : '-' + lang());
const BEST = 'sekiz-yildiz-en-iyi';

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

function writeJson(key, v) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* depo kapalıysa kaydedilmez */ }
}

class Run {
  constructor() {
    this.active = false;
    this.running = false;
    this.timeLeft = TOTAL_SECONDS;
    this.hints = 0;
    this.wrong = 0;
    this.items = [];          // {id, title, icon, room}
    this.seals = [];          // mührü alınan odaların kimlikleri
    this.world = {};          // odaların ve oyuncunun durumu
    this.overtimeAnnounced = false;
    this.listeners = new Set();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  changed() { for (const fn of this.listeners) fn(this); }

  start() {
    Object.assign(this, { active: true, running: false, timeLeft: TOTAL_SECONDS, hints: 0, wrong: 0, items: [], seals: [], world: {}, overtimeAnnounced: false });
    this.changed();
  }

  saved() { return readJson(KEY); }

  resumeSaved() {
    const s = this.saved();
    if (!s) return false;
    Object.assign(this, {
      active: true, running: false, timeLeft: s.timeLeft ?? TOTAL_SECONDS, hints: s.hints || 0, wrong: s.wrong || 0,
      items: s.items || [], seals: s.seals || [], world: s.world || {},
    });
    this.overtimeAnnounced = this.timeLeft <= 0;
    this.changed();
    return true;
  }

  /** Denemenin durumunu depoya yazar. world: odaların ve oyuncunun durumu. */
  store(world = null) {
    if (world) this.world = world;
    writeJson(KEY, this.active ? { timeLeft: this.timeLeft, hints: this.hints, wrong: this.wrong, items: this.items, seals: this.seals, world: this.world } : null);
  }

  tick(dt) { if (this.active && this.running) this.timeLeft -= dt; }

  useHint(cost = HINT_COST) { this.hints++; this.timeLeft -= cost; this.changed(); }

  wrongAttempt() { this.wrong++; this.timeLeft -= WRONG_COST; this.changed(); }

  addItem(id, title, icon, room) {
    if (!this.hasItem(id)) { this.items.push({ id, title, icon, room }); this.changed(); }
  }

  hasItem(id) { return this.items.some((it) => it.id === id); }

  removeItem(id) {
    const i = this.items.findIndex((it) => it.id === id);
    if (i >= 0) { this.items.splice(i, 1); this.changed(); }
  }

  itemsWith(prefix) { return this.items.filter((it) => it.id.startsWith(prefix)); }

  addSeal(roomId) { if (!this.seals.includes(roomId)) { this.seals.push(roomId); this.changed(); } }

  elapsed() { return TOTAL_SECONDS - this.timeLeft; }

  finish() {
    const r = { elapsed: this.elapsed(), left: this.timeLeft, hints: this.hints, wrong: this.wrong, inTime: this.timeLeft >= 0 };
    r.rank = rankFor(r);
    this.active = false;
    this.running = false;
    writeJson(KEY, null);
    const best = readJson(BEST);
    r.improved = !best || (r.inTime && (!best.inTime || r.elapsed < best.elapsed)) || (!r.inTime && !best.inTime && r.elapsed < best.elapsed);
    if (r.improved) writeJson(BEST, r);
    this.changed();
    return r;
  }

  best() { return readJson(BEST); }

  abandon() {
    this.active = false;
    this.running = false;
    writeJson(KEY, null);
    this.changed();
  }

  resetAll() { writeJson(KEY, null); writeJson(BEST, null); }
}

export function rankFor(r) {
  if (!r.inTime) return _t("Gecikmeli Kaçış");
  if (r.left >= 7 * 60 && r.hints === 0) return _t("Kusursuz Kaçış");
  if (r.left >= 3.5 * 60 && r.hints <= 3) return _t("Usta Çözücü");
  return _t("Başarılı Kaçış");
}

export function clock(seconds) {
  const s = seconds >= 0 ? Math.ceil(Math.abs(seconds)) : Math.floor(Math.abs(seconds));
  const body = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return seconds < 0 ? '+' + body : body;
}

export const run = new Run();
