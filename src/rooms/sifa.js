// Şifâ bint Abdullah · Yazı Odası
// Odaya dağılmış sekiz harf kalıbını topla → yazı levhasına, Şifâ'nın yazı öğrettiği kişinin adını diz (HAFSA).

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { Thing } from '../core/thing.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { el, button } from '../ui/dom.js';
import { t as _t, lang, rtl } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Bulmaca her dilde o dilin yazısıyla kurulur: Türkçe ve İngilizcede HAFSA (5 harf), Arapçada حفصة (4 harf).
// Harf kimlikleri ve saklandıkları yerler her dilde aynıdır; yalnızca üstlerindeki harf değişir.
const PUZZLE = {
  latin: {
    word: 'HAFSA',
    solution: ['l_h', 'l_a1', 'l_f', 'l_s', 'l_a2'],
    letters: { l_h: 'H', l_a1: 'A', l_f: 'F', l_s: 'S', l_a2: 'A', l_l: 'L', l_e: 'E', l_y: 'Y' },
  },
  ar: {
    word: 'حفصة',
    solution: ['l_h', 'l_f', 'l_s', 'l_a2'],
    letters: { l_h: 'ح', l_a1: 'ا', l_f: 'ف', l_s: 'ص', l_a2: 'ة', l_l: 'ل', l_e: 'ع', l_y: 'ي' },
  },
}[lang() === 'ar' ? 'ar' : 'latin'];
const WORD = PUZZLE.word;
const N = [...WORD].length;
const SOLUTION = PUZZLE.solution;
// harf kimliği, harf, nerede bulunur
const LETTERS = [
  ['l_h', 'desk'], ['l_a1', 'basket'], ['l_f', 'cushion'], ['l_s', 'window'],
  ['l_a2', 'chest'], ['l_l', 'niche_hi'], ['l_e', 'niche_lo'], ['l_y', 'bench'],
].map(([lid, where]) => [lid, PUZZLE.letters[lid], where]);

export class Sifa extends Room {
  recordSpot(i) {
    if (i === 0) return [this.cp(1.28, 0.9, 1.95), 0];        // yazı masasında
    if (i === 1) return [V(-2.15, 0.63, -2.85), 90];          // levhanın önündeki sırada
    return [this.cp(1.12, 0.2, 2.62), 40];                    // yerde, masanın yanında
  }

  buildPuzzle() {
    this.placed = [];          // levhadaki harflerin kimlikleri (sırayla)
    this.found = [];           // bulunan harf kimlikleri
    this.slots = [];           // levhadaki beş yuvanın düğümleri
    this.letterNodes = {};     // kimlik → [düğüm, Thing]
    this.tray = null;          // yakın çekimdeki harf tepsisi (DOM)
    this.blockC(1.12, 1.42, 2.05, 2.1);     // yazı masası
    this.blockC(0.5, 2.2, 0.9, 2.8);        // sepet
    this.blockC(2.05, 0.4, 2.85, 0.78);     // sandık
    // yazı levhası (sol duvarda) ve önündeki sıra
    this.board = this.put(new THREE.Group(), V(-2.68, 1.42, -3.75), 90);
    this.board.add(K.mesh(K.box(1.62, 1.0, 0.06, true), K.mat('wood_dark', 2, 0xffdbb8)));
    const slate = K.mesh(K.box(1.46, 0.84, 0.02), K.colorMat(0x291f17));
    slate.position.z = 0.035;
    this.board.add(slate);
    const holeMat = K.colorMat(0x523d29);
    for (let k = 0; k < N; k++) {
      const slot = new THREE.Group();
      // Arapça sağdan sola okunur: ilk yuva en sağda
      const u = k - (N - 1) / 2;
      slot.position.set((rtl() ? -u : u) * 0.27, -0.04, 0.05);
      this.board.add(slot);
      slot.add(K.mesh(K.box(0.2, 0.2, 0.01), holeMat));
      // yuvaya dokununca harf geri alınır (yalnızca yakın çekimde seçilir)
      const t = new Thing('slot', _t("Yuva"), [0.22, 0.22, 0.1]);
      t.position.z = 0.03;
      t.area = this.index;
      t.part = true;
      t.data = { slot: k };
      slot.add(t);
      this.world.things.push(t);
      slot.userData.block = null;
      this.slots.push(slot);
    }
    const line = K.label(Array(N).fill('·').join(' '), 0.8, { size: 60, lineH: 0.108, color: '#d9bf8c', pad: 0, maxLines: 1 });
    line.position.set(0, 0.27, 0.05);
    this.board.add(line);
    const boardT = this.thing('board', _t("Yazı levhası"), [0.2, 0.9, 1.5], V(-2.6, 1.42, -3.75));
    boardT.reach = 2.4;
    boardT.stand = this.worldPt(V(-1.5, 0, -3.75));
    this.put(K.model('table', [1.3, 0.62, 0.5]), V(-2.35, 0, -2.85), 90);
    this.block(-2.65, -3.55, -2.05, -2.15);
    // harf kalıpları
    const spots = {
      desk: this.cp(1.62, 0.86, 1.62), basket: this.cp(0.7, 0.78, 2.5), window: this.cp(2.2, 1.165, 0.3),
      niche_hi: this.cp(0.33, 1.84, 1.08), niche_lo: this.cp(0.33, 1.36, 0.62), bench: V(-2.3, 0.64, -2.55),
      cushion: this.cp(2.57, 0.37, 1.3),   // minderin üstünde, açıkça görünür
    };
    for (const [lid, ch, where] of LETTERS) if (spots[where]) this._letter(lid, ch, spots[where]);
    // sandık duvar boyunca uzanır (köşe modeli döndürülmüş: köşenin x'i oda ekseninde z'dir)
    this.thing('chest', _t("Sandık"), [0.5, 0.4, 0.9], this.cp(2.45, 0.5, 0.6), _t("Aç")).data = { letter: 'l_a2' };
  }

  _letter(lid, ch, at) {
    const n = this.put(this._letterBlock(ch), at);
    const t = this.thing('letter', _t("Harf kalıbı"), [0.22, 0.2, 0.22], at.clone().add(V(0, 0.06, 0)), _t("Al"));
    t.data = { id: lid, ch };
    this.letterNodes[lid] = [n, t];
  }

  /** Beş yüzünde harfi yazan küçük ahşap küp (tabanı y = 0'da). */
  _letterBlock(ch) {
    const n = new THREE.Group();
    const cube = K.mesh(K.box(0.11, 0.11, 0.11, true), K.mat('wood_warm', 1, 0xffe6c2));
    cube.position.y = 0.055;
    n.add(cube);
    const faces = [
      [V(0, 0.111, 0), [-Math.PI / 2, 0, 0]], [V(0, 0.055, 0.056), [0, 0, 0]], [V(0.056, 0.055, 0), [0, Math.PI / 2, 0]],
      [V(-0.056, 0.055, 0), [0, -Math.PI / 2, 0]], [V(0, 0.055, -0.056), [0, Math.PI, 0]],
    ];
    for (const [p, r] of faces) {
      // koyu ahşapta okunabilsin diye açık renk, koyu kenarlı oyma harf
      const l = K.label(ch, 0.1, { size: 64, lineH: 0.07, color: '#f0d9a6', outline: '#2a1405', pad: 4, maxLines: 1 });
      l.position.copy(p);
      l.rotation.set(r[0], r[1], r[2]);
      n.add(l);
    }
    return n;
  }

  _letterOf(lid) {
    const s = LETTERS.find((x) => x[0] === lid);
    return s ? s[1] : '?';
  }

  _hideLetter(lid) {
    const ln = this.letterNodes[lid];
    if (!ln) return;
    ln[0].visible = false;
    ln[1].setEnabled(false);
  }

  _take(lid) {
    if (this.found.includes(lid)) return;
    this.found.push(lid);
    const ch = this._letterOf(lid);
    run.addItem(lid, _t("Harf kalıbı {ch}", { ch: ch }), 'letter:' + ch, this.rid);
    this._hideLetter(lid);
    this.changed();
  }

  use(t, ui) {
    switch (t.key) {
      case 'letter':
        this._take(t.data.id);
        sfx.play('ok', 1.1);
        ui.toast(_t("Harf kalıbı alındı: {ch}  ({n}/8)", { ch: t.data.ch, n: this.found.length }));
        break;
      case 'chest':
        if (!this.found.includes('l_a2')) {
          this._take('l_a2');
          sfx.play('chest');
          ui.toast(_t("Sandığın içinde bir harf kalıbı var: {ch}  ({n}/8)", { ch: this._letterOf('l_a2'), n: this.found.length }));
        } else ui.toast(_t("Sandıkta yalnızca boş parşömenler kaldı."));
        break;
      case 'board': this._openBoard(ui); break;
      default: break;
    }
  }

  // ───────────── levha ─────────────

  /** Levha: yuvaya dokununca harf geri alınır; alttaki harflere dokununca sıradaki yuvaya konur. */
  _openBoard(ui) {
    if (this.solved) { ui.toast(_t("Levhada {w} yazıyor.", { w: WORD })); return; }
    if (this.found.length < N) { ui.toast(_t("Levhada {k} boş yuva var. Önce harf kalıplarını bul ({n}/8).", { k: N, n: this.found.length })); return; }
    this.board.updateMatrixWorld(true);
    // Kamera levhanın biraz altına bakar: levha ekranın üst yarısında kalır, alttaki tepsi yuvaları örtmez.
    // dar (dikey) ekranlarda levhanın tamamı sığsın diye kamera geri çekilir
    const cam = this.world.camera;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect;
    const pos = this.board.localToWorld(V(0, -0.02, Math.max(1.3, 0.92 / tanH)));
    const look = this.board.localToWorld(V(0, -0.22, 0));
    this.tray = el('div', 'sifa-tray');
    this.tray.style.width = 'min(620px, calc(100vw - 24px))';
    const tip = el('div', 'label', _t("Harflere sırayla dokun; yanlış koyduğun harfi geri almak için yuvasına dokun."));
    tip.style.fontSize = '15px';
    this.tray.appendChild(tip);
    this.trayRow = el('div');
    this.trayRow.style.cssText = 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;width:100%';
    this.tray.appendChild(this.trayRow);
    this._fillTray(ui);
    ui.focus({ pos, look, onTap: (part) => this._tapBoard(part, ui), panel: this.tray, onExit: () => { this.tray = null; } });
  }

  _fillTray(ui) {
    if (!this.tray) return;
    this.trayRow.replaceChildren();
    for (const lid of this.found) {
      if (this.placed.includes(lid)) continue;
      const b = button(this._letterOf(lid), 'btn answer', () => this._place(lid, ui));
      b.style.cssText = 'min-width:54px;min-height:54px;font-size:26px;padding:0 10px';
      b.setAttribute('aria-label', _t("Harf {lid}", { lid: this._letterOf(lid) }));
      this.trayRow.appendChild(b);
    }
  }

  _place(lid, ui) {
    if (this.placed.length >= N || this.placed.includes(lid)) return;
    this.placed.push(lid);
    this._showPlaced();
    this._fillTray(ui);
    sfx.play('clunk', 1.4);
    if (this.placed.length === N) this._check(ui);
  }

  _tapBoard(part, ui) {
    if (part.key !== 'slot') return;
    const k = part.data.slot;
    if (k < this.placed.length) {
      this.placed.splice(k, 1);
      this._showPlaced();
      this._fillTray(ui);
      sfx.play('tap');
    }
  }

  _showPlaced() {
    this.slots.forEach((slot, k) => {
      if (slot.userData.block) { slot.remove(slot.userData.block); slot.userData.block = null; }
      if (k < this.placed.length) {
        const blk = this._letterBlock(this._letterOf(this.placed[k]));
        blk.position.y = -0.055;
        slot.add(blk);
        slot.userData.block = blk;
      }
    });
  }

  _removeLetters() {
    for (const [lid] of LETTERS) run.removeItem(lid);
  }

  _check(ui) {
    const word = this.placed.map((lid) => this._letterOf(lid)).join('');
    if (word === WORD) {
      sfx.play('unlock', 1.2);
      this._removeLetters();
      ui.unfocus();
      ui.toast(_t("Levhada bir ad belirdi: {w}. İç kapının kilidi açıldı.", { w: WORD }), 3.5);
      this.setSolved();
    } else {
      ui.wrong(_t("Levha bu adı kabul etmedi"));
      this.placed = [];
      this._showPlaced();
      this._fillTray(ui);
    }
  }

  // ───────────── ipucu ve çözüm ─────────────

  puzzleStep() {
    return SOLUTION.every((lid) => this.found.includes(lid)) ? 'word' : 'letters';
  }

  puzzleThings() {
    const st = this.step();
    return this.world.things.filter((t) => t.area === this.index && t.enabled && !t.part && (
      (st === 'letters' && (t.key === 'letter' || (t.key === 'chest' && !this.found.includes(t.data.letter)))) ||
      (st === 'word' && t.key === 'board')));
  }

  solveStep(ui) {
    if (this.step() === 'letters') {
      for (const [lid] of LETTERS) this._take(lid);
      ui.toast(_t("Sekiz harf kalıbının hepsi toplandı."));
    } else if (this.step() === 'word') {
      this.placed = [...SOLUTION];
      this._showPlaced();
      this._removeLetters();
      if (ui.inFocus()) ui.unfocus();
      ui.toast(_t("Levhaya {w} dizildi.", { w: WORD }));
      this.setSolved();
    }
  }

  saveExtra() {
    return { found: [...this.found], placed: [...this.placed] };
  }

  loadExtra(d) {
    this.found = [];
    for (const lid of d.found || []) {
      if (!this.found.includes(lid)) this.found.push(String(lid));
      this._hideLetter(String(lid));
    }
    this.placed = this.solved ? [...SOLUTION] : [];
    this._showPlaced();
  }
}
