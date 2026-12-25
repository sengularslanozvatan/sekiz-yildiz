// Sutayta el-Mehâmilî · Hesap Odası (kaynaklara göre)
// Beş para kesesini topla (bazıları sandıkta, minderde, kutuda saklı) → büyük terazide sırayla yarısı, üçte biri
// ve altıda biri pay ağırlıklarını keselerle dengele (miras 24 dinar: 12, 8, 4) → iç kapı açılır.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { el, button } from '../ui/dom.js';
import { t as _t, lang } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const POUCHES = [['p7', 7], ['p5', 5], ['p6', 6], ['p2', 2], ['p4', 4]];
const SHARES = [[_t('yarısı'), 12], [_t('üçte biri'), 8], [_t('altıda biri'), 4]];
const ESTATE = 24;   // mirasın tamamı (dinar); paylar bunun yarısı, üçte biri, altıda biri
const shareText = (i) => _t("{ESTATE} dinarın {v1}", { ESTATE: ESTATE, v1: SHARES[i][0] });
const SCALE_AT = V(-2.25, 0.8, -3.9);
const value = (pid) => (POUCHES.find((p) => p[0] === pid) || [0, 0])[1];

export class Sutayta extends Room {
  recordSpot(i) {
    if (i === 0) return [this.cp(2.12, 0.88, 1.32), 80];
    if (i === 1) return [this.cp(2.22, 0.88, 2.25), 10];
    return [this.cp(2.38, 0.88, 1.85), 90];    // masanın arka ucunda (sandığın üstünde olunca sandığa dokunulamıyordu)
  }

  buildPuzzle() {
    this.found = [];
    this.turn = 0;            // kaçıncı pay tartılıyor
    this.onPan = [];          // sağ kefedeki keseler
    this.busy = false;        // dengelenen payın ardından kısa bekleme
    this.pouchNodes = {};
    this.hides = [];
    // engeller modeldekinden birkaç santim dar: sandıkla masa arasından geçilebilsin
    this.blockC(0.8, 2.28, 1.2, 3.05);      // sandık
    this.blockC(1.75, 1.18, 2.55, 2.6);     // masa
    this.blockC(0.5, 2.7, 0.7, 3.1);        // dayalı pano
    // büyük terazinin masası (sol duvar boyunca)
    this.put(K.model('table', [1.6, 0.8, 0.75]), V(-2.25, 0, -3.9), 90);
    this.put(K.blob(0.9, 0.4), V(-2.25, 0.006, -3.9));
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.0), K.mat('rug_red', 1, 0xffffff, { vertexColors: false }));
    rug.rotation.x = -Math.PI / 2;
    this.put(rug, V(-1.2, 0.004, -1.6));
    this.block(-2.65, -4.72, -1.85, -3.08);
    this._buildScale(SCALE_AT);
    // beş kese
    this._pouch('p7', this.cp(1.02, 0.67, 2.65), true);   // sandık açılınca kapağın üstünde
    this._pouch('p5', this.cp(1.15, 1.05, 0.42), false);
    this._pouch('p6', this.cp(1.9, 0.18, 0.95), true);     // minder incelenince önünde, yerde
    this._pouch('p2', this.cp(1.95, 0.88, 1.75), false);
    this.put(K.mesh(K.box(0.3, 0.16, 0.22, true), K.mat('wood_warm', 1, 0xcc9e73)), V(-2.3, 0.88, -3.2));
    this._pouch('p4', V(-2.3, 0.96, -3.2), true);
    // saklı yerler
    this._hide(_t("Demirli sandık"), [1.0, 0.75, 1.0], this.cp(1.03, 0.42, 2.66), _t("Aç"), 'p7');   // seçim kutusu sandığın kapağını da kapsar
    this._hide(_t("Mavi minder"), [0.95, 0.35, 0.45], this.cp(1.88, 0.25, 0.6), _t("İncele"), 'p6');
    // minderin altından ucu görünen kese: oyuncu minderde bir şey olduğunu tahmin edebilsin
    const peek = this._pouchMesh(6);
    peek.children[1].visible = false;
    this.cushionPeek = this.put(peek, this.cp(2.05, 0.25, 0.8));
    peek.rotation.set(Math.PI / 2 - 0.15, 0.4, 0);
    peek.scale.setScalar(1.25);   // ağzı minderin önüne doğru
    this.hides[1].peek = this.cushionPeek;
    this._hide(_t("Ahşap kutu"), [0.32, 0.2, 0.26], V(-2.3, 0.96, -3.2), _t("Aç"), 'p4');
  }

  _hide(title, size, at, verb, pid) {
    const t = this.thing('hide', title, size, at, verb);
    t.data = { pouch: pid };
    this.hides.push(t);
  }

  _pouch(pid, at, hidden) {
    const v = value(pid);
    const n = this.put(this._pouchMesh(v), at);
    n.visible = !hidden;
    const t = this.thing('pouch', _t("Para kesesi · {v} dinar", { v: v }), [0.2, 0.2, 0.2], at.clone().add(V(0, 0.08, 0)), _t("Al"));
    t.data = { id: pid, value: v };
    t.setEnabled(!hidden);
    this.pouchNodes[pid] = [n, t];
  }

  _pouchMesh(v) {
    const n = new THREE.Group();
    n.add(K.mesh(K.lathe([[0, 0], [0.06, 0.005], [0.085, 0.05], [0.07, 0.1], [0.03, 0.125], [0.04, 0.15], [0, 0.155]], 16), this._bagMat ||= K.colorMat(0x6b4729)));
    const tag = K.label(String(v), 0.09, { size: 48, lineH: 0.055, color: '#f5db99', maxLines: 1, pad: 2 });
    tag.position.set(0, 0.07, 0.088);
    n.add(tag);
    return n;
  }

  _buildScale(at) {
    const brass = K.colorMat(0xc28f3d, { metal: 0.8 });
    this.scale_ = this.put(new THREE.Group(), at.clone());
    this.scale_.add(K.mesh(K.lathe([[0, 0], [0.14, 0], [0.12, 0.04], [0.03, 0.07], [0, 0.07]], 24), brass));
    const col = K.mesh(K.box(0.035, 0.6, 0.035), brass);
    col.position.y = 0.37;
    this.scale_.add(col);
    this.beamNode = new THREE.Group();
    this.beamNode.position.y = 0.68;
    this.scale_.add(this.beamNode);
    this.beamNode.add(K.mesh(K.box(0.02, 0.025, 0.86), brass));
    const pointer = K.mesh(K.box(0.012, 0.16, 0.012), brass);
    pointer.position.y = 0.08;
    this.beamNode.add(pointer);
    // terazinin önünden (+X) bakınca sol kefe ekranın solunda (+Z), sağ kefe sağında (-Z) kalır
    this.panL = this._pan(brass, 0.42);
    this.panR = this._pan(brass, -0.42);
    // sol kefede pay ağırlığı
    this.weight = K.mesh(K.lathe([[0, 0], [0.07, 0], [0.075, 0.08], [0.05, 0.11], [0.02, 0.13], [0, 0.13]], 20), K.colorMat(0x4d4d52, { metal: 0.8 }));
    this.panL.add(this.weight);
    this.weightLabel = null;
    this.panItems = new THREE.Group();
    this.panR.add(this.panItems);
    this._showRound();
    this._refreshPan(false);
    const st = this.thing('scale', _t("Büyük terazi"), [0.5, 0.9, 1.0], at.clone().add(V(0, 0.45, 0)));
    st.reach = 2.4;
    st.stand = this.worldPt(V(-1.2, 0, -3.9));
  }

  _pan(mat, z) {
    const hang = new THREE.Group();
    hang.position.set(0, 0, z);
    this.beamNode.add(hang);
    const holder = new THREE.Group();
    holder.position.y = -0.32;
    hang.add(holder);
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3;
      const chain = K.mesh(K.box(0.006, 0.32, 0.006), mat);
      chain.position.set(Math.sin(a) * 0.06, -0.16, Math.cos(a) * 0.06);
      hang.add(chain);
    }
    holder.add(K.mesh(K.lathe([[0, 0], [0.11, 0], [0.15, 0.035], [0.155, 0.04]], 24), mat));
    return holder;
  }

  /** Sol kefedeki ağırlığın yazısı: tartılan payın adı (her zaman kameraya döner, bkz. tick). */
  _showRound() {
    if (this.weightLabel) { this.weightLabel.removeFromParent(); this.weightLabel = null; }
    const on = this.turn < SHARES.length;
    this.weight.visible = on;
    if (!on) return;
    // Ağırlığın önüne yaslanmış parşömen etiket (terazinin ön yüzü +X, oyuncu bu yönden bakar)
    this.weightLabel = new THREE.Group();
    const tag = K.label(shareText(this.turn).toLocaleUpperCase(lang()), 0.2, { size: 48, lineH: 0.04, color: '#2a1608', bg: '#e9d3a4', maxLines: 2, pad: 8 });
    tag.position.y = tag.userData.labelHeight / 2;
    this.weightLabel.add(tag);
    const edge = K.mesh(K.box(0.21, tag.userData.labelHeight + 0.012, 0.004), K.colorMat(0x6b4a25));
    edge.position.set(0, tag.userData.labelHeight / 2, -0.003);
    this.weightLabel.add(edge);
    this.weightLabel.position.set(0.085, 0.04, 0);
    this.weightLabel.rotation.set(0, Math.PI / 2, 0);
    this.weightLabel.rotateX(-0.28);                 // ağırlığa doğru hafifçe geriye yaslı
    this.panL.add(this.weightLabel);
  }

  use(t, ui) {
    switch (t.key) {
      case 'hide': {
        const pid = t.data.pouch;
        if (this.found.includes(pid) || this.pouchNodes[pid][1].enabled) { ui.toast(_t("Burada başka bir şey yok.")); return; }
        this.pouchNodes[pid][0].visible = true;
        this.pouchNodes[pid][1].setEnabled(true);
        t.setEnabled(false);
        if (t.peek) t.peek.visible = false;
        sfx.play(t.data.pouch === 'p6' ? 'coins' : 'chest');
        ui.toast(_t("{title}: içinde bir para kesesi var.", { title: t.title }));
        this.changed();
        break;
      }
      case 'pouch': {
        const pid = t.data.id;
        if (!this.found.includes(pid)) this.found.push(pid);
        this.pouchNodes[pid][0].visible = false;
        t.setEnabled(false);
        sfx.play('coins');
        ui.give(pid, _t("Kese · {value} dinar", { value: t.data.value }), `text:${t.data.value}`, this.rid);
        this.changed();
        break;
      }
      case 'scale': this._openScale(ui); break;
      default: break;
    }
  }

  _havePouches() { return POUCHES.filter((p) => run.hasItem(p[0])); }

  _openScale(ui) {
    if (this.solved) { ui.toast(_t("Üç pay da dengelendi.")); return; }
    const missing = POUCHES.length - this._havePouches().length;
    if (missing > 0) {
      const what = missing === POUCHES.length ? _t("Öbür kefeye koyacak para keseleri gerek") : _t("Odada {missing} para kesesi daha saklı; önce hepsini bul", { missing: missing });
      ui.toast(_t("Sol kefede mühürlü bir pay ağırlığı var: {turn}. {what}.", { turn: shareText(this.turn), what: what }), 4);
      return;
    }
    const panel = el('div', 'scale-panel');
    this.panel = panel;
    this._fillPanel(ui);
    // terazi ekranın üst yarısında kalsın diye biraz aşağı bakılır (alt kısımda düğmeler var);
    // alçak ekranlarda (yatay telefon) daha da aşağı
    const low = window.innerHeight < 520;
    ui.focus({
      pos: this.worldPt(SCALE_AT.clone().add(V(low ? 2.1 : 1.45, low ? 1.0 : 0.95, 0))),
      look: this.worldPt(SCALE_AT.clone().add(V(0, low ? 0.02 : 0.2, 0))),
      panel,
      onExit: () => { this.panel = null; },
    });
    ui.toast(_t("Miras {ESTATE} dinar. Sol kefede {turn} var. Keselere dokunarak sağ kefeye koy ya da geri al.", { ESTATE: ESTATE, turn: shareText(this.turn) }), 4);
  }

  _total() { return this.onPan.reduce((s, pid) => s + value(pid), 0); }

  _fillPanel(ui) {
    const panel = this.panel;
    if (!panel) return;
    const share = shareText(Math.min(this.turn, SHARES.length - 1));
    const info = el('div', 'label', _t("Miras {ESTATE} dinar · Sol kefe: {share} · Sağ kefe: {v2} dinar", { ESTATE: ESTATE, share: share, v2: this._total() }));
    const btns = this._havePouches().map(([pid, v]) => {
      const b = button(_t("{v} dinar", { v }), 'btn ' + (this.onPan.includes(pid) ? 'primary' : 'answer'), () => this.toggle(pid, ui));
      b.dataset.pouch = pid;
      b.style.minHeight = '46px';
      b.style.padding = '6px 16px';
      b.disabled = this.busy;
      return b;
    });
    panel.replaceChildren(info, ...btns);
  }

  /** Bir keseyi sağ kefeye koyar ya da geri alır. */
  toggle(pid, ui) {
    if (this.busy || this.solved || this.turn >= SHARES.length || !run.hasItem(pid)) return;
    const i = this.onPan.indexOf(pid);
    if (i >= 0) this.onPan.splice(i, 1); else this.onPan.push(pid);
    sfx.play('coins', 1.1);
    this._refreshPan();
    this._fillPanel(ui);
    if (this._total() === SHARES[this.turn][1]) this._balanced(ui);
  }

  /** Sağ kefedeki keseleri çizer ve kolu ağır basan tarafa eğer. */
  _refreshPan(animate = true) {
    this.panItems.clear();
    this.onPan.forEach((pid, k) => {
      const m = this._pouchMesh(value(pid));
      m.scale.setScalar(0.6);
      const row = Math.floor(k / 3);
      m.position.set(((k % 3) - 1) * 0.08, 0.006 + row * 0.06, (row % 2) * 0.05 - 0.02);
      this.panItems.add(m);
    });
    const target = this.turn < SHARES.length ? SHARES[this.turn][1] : 0;
    const total = this.turn < SHARES.length ? this._total() : 0;
    const diff = THREE.MathUtils.clamp((total - target) / 8, -1, 1);
    // sağ kefe ağırsa (-Z tarafı) aşağı iner; kefeler her zaman dik asılı kalır
    const tilt = -diff * 0.26;
    const set = (o, v) => { if (animate) this.world.tween(o, 'x', v, 0.35); else { this.world.tween(o, 'x', v, 0.001); o.x = v; } };
    set(this.beamNode.rotation, tilt);
    for (const pan of [this.panL, this.panR]) set(pan.parent.rotation, -tilt);
  }

  _balanced(ui) {
    sfx.play('ok');
    const v = SHARES[this.turn][1];
    ui.toast(_t("Kefeler dengelendi: {name} = {v} dinar.", { name: shareText(this.turn), v: v }), 2.6);
    this.turn += 1;
    this.onPan = [];
    this.busy = true;
    this._fillPanel(ui);
    this.changed();
    setTimeout(() => {
      this.busy = false;
      this._refreshPan();
      this._showRound();
      if (this.turn >= SHARES.length) {
        sfx.play('unlock', 1.1);
        for (const [pid] of POUCHES) run.removeItem(pid);
        ui.toast(_t("Üç pay da doğru: 12, 8 ve 4 dinar. İç kapının kilidi açıldı."), 3.5);
        if (ui.inFocus()) ui.unfocus();
        this.setSolved();
      } else this._fillPanel(ui);
    }, 900);
  }

  puzzleStep() { return POUCHES.every((p) => this.found.includes(p[0])) ? 'scale' : 'pouches'; }

  puzzleThings() {
    const st = this.step();
    return this.world.things.filter((t) => t.area === this.index && t.enabled && (
      (st === 'pouches' && (t.key === 'pouch' || (t.key === 'hide' && !this.found.includes(t.data.pouch)))) ||
      (st === 'scale' && t.key === 'scale')));
  }

  solveStep(ui) {
    if (this.step() === 'pouches') {
      for (const [pid, v] of POUCHES) {
        if (this.found.includes(pid)) continue;
        this.found.push(pid);
        this.pouchNodes[pid][0].visible = false;
        this.pouchNodes[pid][1].setEnabled(false);
        run.addItem(pid, _t("Kese · {v} dinar", { v: v }), `text:${v}`, this.rid);
      }
      this._syncHides();
      ui.toast(_t("Beş kese toplandı: 7, 5, 6, 2 ve 4 dinar."));
      this.changed();
    } else if (this.step() === 'scale') {
      this.turn = SHARES.length;
      this.onPan = [];
      this.busy = false;
      this._refreshPan();
      this._showRound();
      for (const [pid] of POUCHES) run.removeItem(pid);
      if (ui.inFocus()) ui.unfocus();
      ui.toast(_t("Yarısı 12 (7 + 5), üçte biri 8 (6 + 2), altıda biri 4."));
      this.setSolved();
    }
  }

  /** Açılmış saklı yerler bir daha seçilmez. */
  _syncHides() {
    for (const t of this.hides) {
      const pid = t.data.pouch;
      if (this.found.includes(pid) || this.pouchNodes[pid][1].enabled) { t.setEnabled(false); if (t.peek) t.peek.visible = false; }
    }
  }

  saveExtra() {
    const shown = Object.keys(this.pouchNodes).filter((pid) => this.pouchNodes[pid][1].enabled);
    return { found: [...this.found], turn: this.turn, shown };
  }

  loadExtra(d) {
    for (const pid of d.found || []) {
      if (!this.pouchNodes[pid]) continue;
      if (!this.found.includes(pid)) this.found.push(pid);
      this.pouchNodes[pid][0].visible = false;
      this.pouchNodes[pid][1].setEnabled(false);
    }
    this.turn = Math.max(0, Math.min(SHARES.length, d.turn | 0));
    this.onPan = [];
    this._showRound();
    this._refreshPan(false);
    for (const pid of d.shown || []) {
      if (!this.pouchNodes[pid] || this.found.includes(pid)) continue;
      this.pouchNodes[pid][0].visible = true;
      this.pouchNodes[pid][1].setEnabled(true);
    }
    this._syncHides();
  }
}
