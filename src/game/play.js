// Oyun ekranı: dünyayı kurar, girdiyi (dokunma, fare, klavye) yönetir, nesnelerle etkileşimi,
// kayıt kartlarını, ipuçlarını, defteri, yıldızdaki mühürleri ve kaydı yürütür.
//
// Odalar bu ekranı "ui" olarak alır ve şu işlevleri kullanır (bkz. CLAUDE.md):
//   ui.card(title, text, {note, hedge, onClose})   ui.info(title, text, onClose)
//   ui.choose(title, prompt, options, onPick)       ui.sequence(title, prompt, options, count, onDone)
//   ui.wrong(text)   ui.give(id, title, icon, roomId)   ui.toast(text, seconds)
//   ui.focus({pos, look, onTap, panel, onExit, free})   ui.unfocus()   ui.inFocus()
//   ui.run (envanter: hasItem, removeItem, itemsWith)   ui.save()

import * as THREE from 'three';
import { World } from '../world/world.js';
import { V2 } from '../core/nav.js';
import { lookQuat } from '../core/player.js';
import { sfx } from '../core/sfx.js';
import { assets } from '../core/assets.js';
import { run, clock, HINT_COST, SOLVE_COST } from './run.js';
import { el, button, iconButton, setIcon, modal, toast } from '../ui/dom.js';
import { t as _t } from '../i18n.js';

const LOOK_DEG_PER_PX = 0.22;
const STICK_R = 60;
const START = { p: new V2(0, 4.6), yaw: 0 };

/** Bir metni okumak için gereken süre (saniye): dakikada yaklaşık 150 sözcük, en az 4, en çok 15 saniye.
 *  Kayıt ilk kez açıldığında "Tamam" düğmesi bu süre dolunca açılır. */
export function readingSeconds(text) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).length;
  return Math.min(15, Math.max(4, Math.round(2 + words / 2.5)));
}

export class Play {
  constructor(app, renderer, data, { resume = false, onExit, onFinish }) {
    this.app = app;
    this.renderer = renderer;
    this.data = data;
    this.onExit = onExit;
    this.onFinish = onFinish;
    this.state = 'intro';          // intro | walk | focus | done
    this.modalOpen = 0;
    this.pending = null;
    this.hintLevel = {};
    this.keys = new Set();
    this.pointers = new Map();
    this.stickId = null;
    this.focusCtx = null;
    this.root = el('div', 'play');
    app.appendChild(this.root);
    this.world = new World(renderer, data);
    this.world.build();
    this.player = this.world.player;
    this.run = run;
    this.sfx = sfx;
    this.world.rooms.forEach((r) => { r.onChange = () => this._hud(); });
    this.world.onRoomEntered = (a) => this._onArea(a);
    this.player.onArrived = () => this._onArrived();
    this._buildHud();
    this._bindInput();
    if (resume && run.resumeSaved()) {
      this._restore(run.world);
      this.state = 'walk';
      run.running = true;
      this._onArea(this.world.area);
      this.toast(_t("Kaldığın yerden sürüyorsun."));
    } else {
      run.start();
      this.player.place(START.p, START.yaw);
      this._intro();
    }
    this._unsub = run.on(() => this._hud());
    this._hud();
    this._resize();
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    this._onHide = () => { if (document.hidden) { this.save(); } };
    document.addEventListener('visibilitychange', this._onHide);
    this._last = performance.now();
    this._fps = { t: 0, n: 0, scale: Math.min(window.devicePixelRatio || 1, 1.5) };
    this.renderer.setPixelRatio(this._fps.scale);
    this._raf = requestAnimationFrame((t) => this._frame(t));
    this._autosave = setInterval(() => this.save(), 15000);
    if (import.meta.env.DEV) { window.__play = this; window.__V2 = V2; window.__sfx = sfx; }   // geliştirme ve otomatik deneme için
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    clearInterval(this._autosave);
    sfx.setMusic('sadirvan', 0);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onHide);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this._unsub();
    this.root.remove();
  }

  // ───────────── arayüz ─────────────

  _buildHud() {
    const r = this.root;
    const top = el('div', 'hud-top');
    this.pauseBtn = iconButton('pause', _t("Duraklat"), () => this._pause());
    const titles = el('div', 'hud-titles');
    this.titleEl = el('div', 'hud-title', this.world.text('court'));
    this.subEl = el('div', 'hud-sub', this.world.text('court_sub'));
    titles.append(this.titleEl, this.subEl);
    const left = el('div', 'hud-left');
    left.append(this.pauseBtn, titles);
    const right = el('div', 'hud-right');
    this.sealEl = el('div', 'pill', _t("Mühür 0/8"));
    this.clockEl = el('div', 'pill clock', '25:00');
    this.bookBtn = iconButton('book', _t("Defter"), () => this._notebook());
    this.hintBtn = iconButton('hint', _t("İpucu"), () => this._askHint());
    right.append(this.sealEl, this.clockEl, this.bookBtn, this.hintBtn);
    top.append(left, right);
    r.appendChild(top);
    this.reticle = el('div', 'reticle');
    r.appendChild(this.reticle);
    this.actionBtn = button('', 'btn action', () => { if (this.focused) this._interact(this.focused); });
    r.appendChild(this.actionBtn);
    this.inventory = el('div', 'inventory');
    r.appendChild(this.inventory);
    this.stickBase = el('div', 'stick-base');
    this.stickKnob = el('div', 'stick-knob');
    r.append(this.stickBase, this.stickKnob);
    this.overlay = el('div', 'overlay');
    r.appendChild(this.overlay);
    this.focusUi = el('div', 'focus-ui');
    r.appendChild(this.focusUi);
  }

  _hud() {
    this.sealEl.textContent = _t("Mühür {n}/8", { n: run.seals.length });
    this.inventory.replaceChildren(...run.items.filter((it) => !it.id.startsWith('seal_')).map((it) => el('div', 'item', it.title)));
  }

  _onArea(a) {
    if (a >= 0) {
      const room = this.world.rooms[a];
      this.titleEl.textContent = room.data.title;
      this.subEl.textContent = room.data.name;
      if (!room.visited) {
        room.visited = true;
        const brief = room.data.brief;
        this.toast((room.data.hedge ? _t("Kaynaklara göre · ") : '') + room.data.name + ' · ' + brief, 5.5);
        this.save();
      }
    } else {
      this.titleEl.textContent = this.world.text('court');
      const unplaced = run.seals.filter((id) => !this.world.slots.some((sl) => sl.seal === id)).length;
      this.subEl.textContent = unplaced ? _t("Mühürlerini şadırvanın çevresindeki yıldıza bas.") : this.world.text('court_sub');
    }
  }

  /** Şadırvan müziği: avluda şadırvana yaklaştıkça açılır (3,5 m içinde tam ses, 10 m ötede sessiz), odalarda susar. */
  _music() {
    let level = 0;
    if (this.world.area === -1 && ['walk', 'focus', 'done'].includes(this.state)) {
      const d = Math.hypot(this.player.pos.x, this.player.pos.y);
      level = Math.max(0, Math.min(1, (10 - d) / (10 - 3.5)));
    }
    sfx.setMusic('sadirvan', level);
  }

  toast(text, seconds = 2.6) { toast(this.root, text, seconds); }

  _modal(title, content, buttons, onChoose, opts) {
    this.modalOpen++;
    this.player.move = new V2();
    this._releasePointers();
    const m = modal(this.overlay, title, content, buttons, (i) => { this.modalOpen--; if (onChoose) onChoose(i); }, opts);
    return m;
  }

  /** Kayıt kartı: parşömen görünümlü metin, "Kaynaklara göre" rozeti ve not. */
  card(title, text, { note = '', hedge = false, onClose = null, lockSeconds = 0 } = {}) {
    const v = el('div', 'card');
    if (hedge) v.appendChild(el('div', 'chip', _t("Kaynaklara göre")));
    v.appendChild(el('div', 'paper', text));
    if (note) v.appendChild(el('p', 'note', note));
    this._modal(title, v, [[_t("Tamam"), 'primary']], () => { if (onClose) onClose(); }, { lockSeconds });
  }

  info(title, text, onClose = null) {
    this._modal(title, text, [[_t("Tamam"), 'primary']], () => { if (onClose) onClose(); });
  }

  /** Seçenekler arasından bir tanesi. onPick(index); vazgeçilirse -1. options: metin ya da {text, img}. */
  choose(title, prompt, options, onPick) {
    const v = el('div');
    if (prompt) v.appendChild(el('p', '', prompt));
    const grid = el('div', 'choices' + (options.length > 3 ? ' two' : ''));
    v.appendChild(grid);
    let m = null;
    options.forEach((o, i) => {
      const b = button('', 'btn answer', () => { done = true; m.close(-2); onPick(i); });
      if (typeof o === 'object' && o.img) { const im = el('img', '', null, { src: o.img, alt: '' }); b.appendChild(im); }
      b.appendChild(el('span', '', typeof o === 'object' ? o.text : o));
      grid.appendChild(b);
    });
    let done = false;
    m = this._modal(title, v, [[_t("Vazgeç"), 'ghost']], () => { if (!done) onPick(-1); });
  }

  /** Sırayla seçim: count seçenek seçilince onDone(indeksler). "Baştan" sıfırlar. */
  sequence(title, prompt, options, count, onDone) {
    const v = el('div');
    v.appendChild(el('p', '', prompt));
    const picked = [], lbl = el('p', 'note', _t("Sıra: —"));
    v.appendChild(lbl);
    const grid = el('div', 'choices two');
    v.appendChild(grid);
    let m = null, finished = false;
    options.forEach((o, i) => {
      const b = button(o, 'btn answer', () => {
        picked.push(i);
        b.disabled = true;
        lbl.textContent = _t("Sıra: ") + picked.map((k) => options[k]).join(' → ');
        if (picked.length >= count) { finished = true; m.close(-2); onDone([...picked]); }
      });
      grid.appendChild(b);
    });
    m = this._modal(title, v, [[_t("Baştan"), 'secondary'], [_t("Vazgeç"), 'ghost']], (i) => {
      if (!finished && i === 0) this.sequence(title, prompt, options, count, onDone);
    });
  }

  wrong(text = '') {
    run.wrongAttempt();
    sfx.play('bad');
    if (navigator.vibrate) try { navigator.vibrate(40); } catch { /* yok say */ }
    this.toast((text ? text + '  ·  ' : '') + _t("−10 sn"));
  }

  /** Envantere ekler ve kısa bildirim gösterir. */
  give(id, title, icon, roomId) {
    run.addItem(id, title, icon, roomId);
    sfx.play('ok', 1.1);
    this.toast(_t("{title} alındı.", { title: title }));
  }

  // ───────────── yakın çekim (bulmacalar) ─────────────

  /**
   * Kamerayı bulmacanın önüne taşır. pos: kamera konumu (dünya), look: bakılan nokta (dünya).
   * onTap(thing): bulmaca parçasına dokunuldu. panel: alt kısımda gösterilecek DOM öğesi.
   * free: yakın çekimde sürükleyerek bakmaya izin ver (sedire uzanmak gibi).
   */
  focus({ pos, look, quat = null, onTap = null, panel = null, onExit = null, free = false }) {
    this.state = 'focus';
    this.player.move = new V2();
    this.player.stopWalk();
    this._releasePointers();
    const q = quat || lookQuat(pos, look);
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.focusCtx = { onTap, onExit, free, pos: pos.clone(), yaw: e.y, pitch: e.x };
    this.player.focusOn(pos, q);
    this.root.classList.add('focusing');
    this.focusUi.replaceChildren();
    const back = button(_t("Geri"), 'btn secondary focus-back', () => this.unfocus());
    const hint = iconButton('hint', _t("İpucu"), () => this._askHint(), 'icon-btn focus-hint');
    this.focusUi.append(back, hint);
    if (panel) { panel.classList.add('focus-panel'); this.focusUi.appendChild(panel); }
  }

  unfocus() {
    if (this.state !== 'focus') return;
    this.state = 'walk';
    this.focusUi.replaceChildren();
    this.root.classList.remove('focusing');
    this.player.unfocus();
    const cb = this.focusCtx && this.focusCtx.onExit;
    this.focusCtx = null;
    if (cb) cb();
  }

  inFocus() { return this.state === 'focus'; }

  // ───────────── girdi ─────────────

  _bindInput() {
    const c = this.renderer.domElement;
    c.style.touchAction = 'none';
    const down = (e) => this._pdown(e), move = (e) => this._pmove(e), up = (e) => this._pup(e);
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    this._unbind = () => { c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up); };
    this._onKeyDown = (e) => this._key(e, true);
    this._onKeyUp = (e) => this._key(e, false);
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  _releasePointers() {
    this.pointers.clear();
    this.stickId = null;
    this.player.move = new V2();
    this.stickBase.classList.remove('on');
    this.stickKnob.classList.remove('on');
  }

  _pdown(e) {
    sfx.unlock();
    if (this.modalOpen || this.state === 'intro' || this.state === 'done') return;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
    const p = { x: e.clientX, y: e.clientY };
    const w = window.innerWidth, h = window.innerHeight;
    if (this.state === 'walk' && e.pointerType !== 'mouse' && p.x < w * 0.4 && p.y > h * 0.3 && this.stickId === null) {
      this.stickId = e.pointerId;
      this.stickOrigin = p;
      this.pointers.set(e.pointerId, { role: 'stick' });
      this._showStick(p, p);
      return;
    }
    this.pointers.set(e.pointerId, { role: 'look', last: p, t0: performance.now(), moved: 0, start: p });
  }

  _pmove(e) {
    const t = this.pointers.get(e.pointerId);
    if (!t) return;
    const p = { x: e.clientX, y: e.clientY };
    if (t.role === 'stick') {
      let vx = (p.x - this.stickOrigin.x) / STICK_R, vy = (p.y - this.stickOrigin.y) / STICK_R;
      const l = Math.hypot(vx, vy);
      if (l > 1) { vx /= l; vy /= l; }
      if (Math.hypot(vx, vy) > 0.15) this.pending = null;
      this.player.move = new V2(vx, -vy);
      this._showStick(this.stickOrigin, { x: this.stickOrigin.x + vx * STICK_R, y: this.stickOrigin.y + vy * STICK_R });
    } else {
      const dx = p.x - t.last.x, dy = p.y - t.last.y;
      t.last = p;
      t.moved += Math.hypot(dx, dy);
      if (t.moved > 12) this._look(dx, dy);
    }
  }

  _pup(e) {
    const t = this.pointers.get(e.pointerId);
    if (!t) return;
    this.pointers.delete(e.pointerId);
    if (t.role === 'stick') {
      this.stickId = null;
      this.player.move = new V2();
      this.stickBase.classList.remove('on');
      this.stickKnob.classList.remove('on');
    } else if (t.moved < 14 && performance.now() - t.t0 < (e.pointerType === 'mouse' ? 600 : 400)) {
      this._tap({ x: e.clientX, y: e.clientY });
    }
  }

  _showStick(o, k) {
    this.stickBase.classList.add('on');
    this.stickKnob.classList.add('on');
    this.stickBase.style.transform = `translate(${o.x}px, ${o.y}px)`;
    this.stickKnob.style.transform = `translate(${k.x}px, ${k.y}px)`;
  }

  _look(dx, dy) {
    if (this.state === 'focus') {
      const f = this.focusCtx;
      if (!f || !f.free) return;
      f.yaw -= THREE.MathUtils.degToRad(dx * LOOK_DEG_PER_PX);
      f.pitch = Math.min(1.4, Math.max(-1.4, f.pitch - THREE.MathUtils.degToRad(dy * LOOK_DEG_PER_PX)));
      this.player.focusLook(f.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(f.pitch, f.yaw, 0, 'YXZ')));
      return;
    }
    this.player.look(dx * LOOK_DEG_PER_PX, dy * LOOK_DEG_PER_PX);
  }

  _ndc(p) {
    const r = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((p.x - r.left) / r.width) * 2 - 1, -((p.y - r.top) / r.height) * 2 + 1);
  }

  /** Sahnede bir yere dokunuldu: nesne varsa ona git ve kullan, yoksa oraya yürü. */
  _tap(p) {
    this.lastTap = p;
    const ndc = this._ndc(p);
    const r = this.renderer.domElement.getBoundingClientRect();
    const px = { x: p.x - r.left, y: p.y - r.top, size: { x: r.width, y: r.height } };
    if (this.state === 'focus') {
      const part = this.world.pick(ndc, true, px);
      if (part && this.focusCtx && this.focusCtx.onTap) this.focusCtx.onTap(part, ndc);
      return;
    }
    const t = this.world.pick(ndc, false, px);
    if (t) { this._interact(t); return; }
    const fp = this.world.floorPoint(ndc);
    if (fp) {
      const path = this.world.nav.path(this.player.pos, new V2(fp.x, fp.z));
      if (path.length > 1) { this.pending = null; this.player.walkTo(path); }
    }
  }

  _key(e, on) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (on && k === 'escape' && !this.modalOpen) { if (this.state === 'focus') this.unfocus(); else if (this.state === 'walk') this._pause(); return; }
    if (on && (k === 'e' || k === ' ') && !e.repeat && this.state === 'walk' && this.focused && !this.modalOpen) { e.preventDefault(); this._interact(this.focused); return; }
    const map = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', d: 'r', arrowleft: 'tl', arrowright: 'tr' };
    if (!map[k]) return;
    if (on) this.keys.add(map[k]); else this.keys.delete(map[k]);
    e.preventDefault();
  }

  _keyMove(dt) {
    if (this.state !== 'walk' || this.modalOpen || this.stickId !== null) return;
    const K = this.keys;
    const mv = new V2((K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0));
    if (mv.len() > 0) this.pending = null;
    this.player.move = mv;
    if (K.has('tl')) this.player.look(-110 * dt, 0);
    if (K.has('tr')) this.player.look(110 * dt, 0);
  }

  // ───────────── etkileşim ─────────────

  _interact(t) {
    if (this.state !== 'walk') return;
    if (this.world.inReach(t)) {
      this.player.stopWalk();
      this.player.face(t.center());
      this._use(t);
      return;
    }
    const path = this.world.approach(t);
    if (path.length < 2) { this.toast(_t("Oraya buradan ulaşamıyorsun.")); return; }
    this.pending = t;
    this.player.walkTo(path, t.center());
  }

  _onArrived() {
    const t = this.pending;
    this.pending = null;
    if (t && this.state === 'walk' && t.enabled && this.world.inReach(t) && !this.modalOpen) this._use(t);
  }

  _roomOf(t) { return t.area >= 0 ? this.world.rooms[t.area] : null; }

  _use(t) {
    const room = this._roomOf(t);
    switch (t.key) {
      case 'record': this._readRecord(room, t.data.record); break;
      case 'inner_door': {
        if (room.innerOpen) return;
        if (room.useInner && room.useInner(this)) return;
        const total = room.data.records.length;
        const bolts = this.world.text('door_bolts').replace('%d', room.read.length).replace('%d', total);
        if (!room.solved) this.toast(this.world.text('door_mechanism') + ' ' + bolts, 4);
        else if (room.recordsLeft() > 0) this.toast(bolts, 3.5);
        else room.tryOpenInner();
        break;
      }
      case 'seal': this._takeSeal(room); break;
      case 'room_door': this.world.openRoomDoor(t.data.room); this.save(); break;
      case 'slot': this._slot(t); break;
      default: if (room) room.use(t, this);
    }
  }

  _readRecord(room, i) {
    const rec = room.data.records[i];
    const first = !room.recordRead(i);
    room.markRead(i);
    sfx.play('scroll');
    if (first) setTimeout(() => sfx.play('found', 1.0), 900);
    this.card(rec.title, rec.text, {
      hedge: room.data.hedge,
      lockSeconds: first ? readingSeconds(rec.text) : 0,
      onClose: () => {
        if (first && room.solved && room.recordsLeft() === 0) room.tryOpenInner();
        else if (first && room.recordsLeft() > 0) this.toast(_t("Bu odada {v0} kayıt daha var.", { v0: room.recordsLeft() }));
      },
    });
    this.save();
  }

  _takeSeal(room) {
    room.takeSeal();
    for (const it of [...run.items]) if (it.room === room.rid && !it.id.startsWith('seal_')) run.removeItem(it.id);
    run.addSeal(room.rid);
    run.addItem('seal_' + room.rid, room.data.seal, 'seal:' + room.rid, room.rid);
    this.world.markRoomDone(room.index);
    sfx.play('star');
    this.card(room.data.seal + ' · ' + room.data.name, room.data.opened, { note: this.world.text('seal_taken'), hedge: room.data.hedge });
    this.save();
  }

  // ───────────── yıldız (mühür yuvaları) ─────────────

  _slot(t) {
    const slot = this.world.slots[t.data.slot];
    // mühürler toplandıkça basılabilir; yalnızca elindeki ve henüz basılmamış mühürler seçilir
    const used = new Set(this.world.slots.map((s) => s.seal).filter(Boolean));
    const opts = this.data.rooms.filter((r) => run.seals.includes(r.id) && (!used.has(r.id) || slot.seal === r.id));
    if (!opts.length) {
      const key = run.seals.length ? 'star_all_used' : 'star_wait';
      this.toast(this.world.text(key).replace('%d', run.seals.length), 3.5);
      return;
    }
    const options = opts.map((r) => ({ text: r.seal, img: assets.url(`ui/seal_${r.id}.png`) }));
    if (slot.seal) options.push({ text: _t("Mührü geri al") });
    this.choose(slot.thing.title, _t("Bu ada hangi mührü basacaksın?"), options, (i) => {
      if (i < 0) return;
      if (i >= opts.length) { this._setSlot(slot, null); return; }
      this._setSlot(slot, opts[i].id);
      sfx.play('stone');
      this._checkStar();
    });
  }

  _setSlot(slot, id) {
    if (slot.sealNode) { slot.node.remove(slot.sealNode); slot.sealNode = null; }
    slot.seal = id;
    if (id) {
      slot.sealNode = this.world.makeSeal(id);
      slot.sealNode.position.set(0, 0.045, 0);
      slot.sealNode.rotation.y = Math.PI;   // simgenin üstü yıldızın ortasına baksın: dışarıdan gelen oyuncu düz görür (ad levhasıyla aynı yön)
      slot.node.add(slot.sealNode);
    }
  }

  _checkStar() {
    const placed = this.world.slots.filter((s) => s.seal);
    this.save();
    if (placed.length < 8) {
      const more = run.seals.length < 8 ? _t(" Öbür mühürler için odalara dön.") : '';
      this.toast(_t("Mühür basıldı ({n}/8).{more}", { n: placed.length, more: more }), 3);
      return;
    }
    const wrongSlots = this.world.slots.filter((s) => s.seal !== s.owner);
    if (!wrongSlots.length) { this._finish(); return; }
    for (const s of wrongSlots) this._setSlot(s, null);
    this.wrong(_t("{n}/8 doğru; yanlış mühürler geri döndü", { n: 8 - wrongSlots.length }));
  }

  _solveStar() {
    for (const s of this.world.slots) this._setSlot(s, s.owner);
    this._finish();
  }

  _finish() {
    this.state = 'done';
    run.running = false;
    sfx.play('unlock');
    const result = run.finish();
    this.toast(_t("Sekiz mühür yerine oturdu. Yıldız yanıyor…"), 3);
    // yıldız yanar, gökte sekiz yıldız parlar, ekran ağarır
    const w = this.world;
    w.tween(w.starMat.emissive, 'r', 0.9, 1.5);
    w.tween(w.starMat.emissive, 'g', 0.7, 1.5);
    w.tween(w.starMat.emissive, 'b', 0.35, 1.5);
    w.tween(w.stars.material, 'size', 3.2, 2.5);
    const flash = el('div', 'flash');
    this.root.appendChild(flash);
    setTimeout(() => flash.classList.add('on'), 1600);
    setTimeout(() => this.onFinish(result), 3400);
  }

  // ───────────── ipucu, defter, duraklatma ─────────────

  _hintContext() {
    if (this.world.area >= 0) {
      const room = this.world.rooms[this.world.area];
      const st = room.step();
      let hints = (room.data.hints || {})[st] || [];
      if (st === 'records') hints = [_t("İç kapının sürgüleri kayıtlara bağlı. Bu odada okumadığın {v0} kayıt var.", { v0: room.recordsLeft() }), _t("Okunmamış kayıt tomarları parlıyor.")];
      else if (st === 'seal') hints = [_t("İç kapı açık. Mührü kapının ardındaki nişten al."), _t("Mühür, nişteki taş kaidenin üstünde.")];
      else if (st === 'done') hints = [_t("Bu odanın mührü sende. Avluya dönüp başka bir kapı seç.")];
      return { key: room.rid + ':' + st, hints, room };
    }
    if (run.seals.length >= 8) return { key: 'star', hints: this.data.star.hints.seals, room: null };
    return { key: 'court', hints: [_t("Avluya sekiz kapı açılıyor. Mührünü almadığın bir odaya gir."), _t("Kapı levhalarında ✓ olmayan odalara bak.")], room: null };
  }

  _askHint() {
    if (this.modalOpen || this.state === 'intro' || this.state === 'done') return;
    const { key, hints, room } = this._hintContext();
    const level = this.hintLevel[key] || 0;
    const solvable = key === 'star' || (room && !['records', 'seal', 'done', ''].includes(room.step()));
    if (level < hints.length) {
      this._modal(_t("İpucu"), _t("İpucu {v0}/{n} · süreden {HINT_COST} saniye düşer.", { v0: level + 1, n: hints.length, HINT_COST: HINT_COST }), [[_t("İpucunu göster"), 'primary'], [_t("Vazgeç"), 'ghost']], (i) => {
        if (i !== 0) return;
        run.useHint();
        this.hintLevel[key] = level + 1;
        if (level + 1 >= 2 && room) for (const t of room.stepThings()) t.glint(true);
        this.info(_t("İpucu"), hints[level]);
      });
    } else if (solvable) {
      this._modal(_t("Çözümü göster"), _t("Bu adımın çözümü gösterilsin mi? Süreden {SOLVE_COST} saniye düşer.", { SOLVE_COST: SOLVE_COST }), [[_t("Çözümü göster"), 'primary'], [_t("Vazgeç"), 'ghost']], (i) => {
        if (i !== 0) return;
        run.useHint(SOLVE_COST);
        delete this.hintLevel[key];
        if (key === 'star') this._solveStar(); else room.solveStep(this);
      });
    } else if (hints.length) this.info(_t("İpucu"), hints[hints.length - 1]);
  }

  _notebook() {
    if (this.modalOpen) return;
    const list = el('div', 'notebook');
    let any = false;
    for (const room of this.world.rooms) {
      if (!room.visited) continue;
      any = true;
      const head = el('div', 'nb-head');
      head.appendChild(el('h3', '', `${room.data.title} · ${room.data.name}`));
      if (room.data.hedge) head.appendChild(el('span', 'chip', _t("Kaynaklara göre")));
      if (room.sealTaken) head.appendChild(el('span', 'chip teal', _t("Mühür alındı")));
      list.appendChild(head);
      room.data.records.forEach((rec, i) => { if (room.recordRead(i)) list.appendChild(el('p', '', `• ${rec.title}: ${rec.text}`)); });
      const left = room.data.records.length - room.read.length;
      if (left > 0) list.appendChild(el('p', 'dim', _t("Okunmamış kayıt: {left}", { left: left })));
    }
    if (!any) list.appendChild(el('p', 'dim', _t("Henüz bir odaya girmedin. Okuduğun kayıtlar burada toplanır.")));
    this._modal(_t("Defter"), list, [[_t("Kapat"), 'primary']], null, { wide: true });
  }

  _pause() {
    if (this.modalOpen || this.state === 'done') return;
    const was = run.running;
    run.running = false;
    this._modal(_t("Duraklatıldı"), _t("Süre durdu. Ana menüye dönersen oyunun kaydedilir; sonra kaldığın yerden sürdürebilirsin."), [[_t("Devam et"), 'primary'], [_t("Ana menü"), 'ghost']], (i) => {
      if (i === 1) { this.save(); this.onExit(); } else run.running = was || this.state === 'walk' || this.state === 'focus';
    }, { cancel: 0 });
  }

  _intro() {
    const v = el('div', 'intro');
    v.appendChild(el('p', '', this.world.text('intro')));
    const touch = window.matchMedia('(pointer: coarse)').matches;
    v.appendChild(el('p', 'gold', this.world.text(touch ? 'controls_touch' : 'controls_desktop')));
    for (const ln of this.world.text('rules').split('\n')) v.appendChild(el('p', 'dim', ln));
    this._modal(this.world.text('title'), v, [[_t("Başla"), 'primary']], () => {
      this.state = 'walk';
      run.running = true;
      this.save();
    }, { cancel: -1, wide: true });
  }

  // ───────────── kayıt ─────────────

  worldState() {
    return {
      rooms: this.world.rooms.map((r) => r.state()),
      doors: this.world.doors.map((d) => d.open),
      player: [this.player.pos.x, this.player.pos.y, this.player.yaw],
      slots: this.world.slots.map((sl) => sl.seal),
    };
  }

  save() {
    if (this.state === 'done' || !run.active) return;
    run.store(this.worldState());
  }

  _restore(s) {
    (s.doors || []).forEach((open, i) => { if (open && this.world.doors[i]) this.world.openRoomDoor(i, false); });
    (s.rooms || []).forEach((rs, i) => {
      const room = this.world.rooms[i];
      if (!room) return;
      room.restore(rs);
      if (room.sealTaken) this.world.markRoomDone(i);
    });
    (s.slots || []).forEach((id, i) => {
      const sl = this.world.slots[i];
      if (sl && id && run.seals.includes(id)) this._setSlot(sl, id);
    });
    const p = s.player || [START.p.x, START.p.y, START.yaw];
    this.player.place(new V2(p[0], p[1]), p[2]);
    this.world.area = -2;
  }

  // ───────────── her kare ─────────────

  _resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const cam = this.world.camera;
    cam.aspect = w / h;
    // dikey ekranda görüş açısı genişler; yine de çok balık gözü olmasın
    cam.fov = cam.aspect < 1 ? Math.min(78, 58 + (1 - cam.aspect) * 40) : 58;
    cam.updateProjectionMatrix();
    this.root.classList.toggle('portrait', w < h);
  }

  _frame(now) {
    this._raf = requestAnimationFrame((t) => this._frame(t));
    const dt = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    this._keyMove(dt);
    run.tick(dt);
    this.world.update(dt);
    this._music();
    this.renderer.render(this.world.scene, this.world.camera);
    // saat ve süre bildirimi
    const left = run.timeLeft;
    this.clockEl.textContent = clock(left);
    this.clockEl.classList.toggle('late', left < 120);
    if (run.running && left <= 0 && !run.overtimeAnnounced) { run.overtimeAnnounced = true; this.toast(this.world.text('overtime'), 4.5); }
    // eylem düğmesi: bakılan yakın nesne (fare ve klavyeyle oynayanlar için)
    this.focused = this.state === 'walk' && !this.modalOpen ? this.world.focusedThing() : null;
    if (this.focused) {
      this.actionBtn.textContent = `${this.focused.verb}: ${this.focused.title}`;
      this.actionBtn.classList.add('on');
    } else this.actionBtn.classList.remove('on');
    this._watchFps(dt);
  }

  /** Akıcılık bekçisi: kare hızı düşükse çizim çözünürlüğünü kademeli azaltır. */
  _watchFps(dt) {
    const f = this._fps;
    f.t += dt; f.n++;
    if (f.t < 3) return;
    const fps = f.n / f.t;
    f.t = 0; f.n = 0;
    if (fps < 28 && f.scale > 0.6) {
      f.scale = Math.max(0.6, f.scale - 0.2);
      this.renderer.setPixelRatio(f.scale);
    }
  }
}
