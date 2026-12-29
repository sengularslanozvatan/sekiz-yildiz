// Sabuncuoğlu'nun kadın cerrahları · Cerrahi Odası
// Üç çizimli yaprak odada saklı (yatağın örtüsünün altında, ilaç dolabında, paravanın ardında) →
// rahledeki açık kitapta her sayfanın kenarında bir aletin ana hattı var → her yaprağı, kadın cerrahın
// elindeki aletle aynı aletin çizildiği sayfaya yerleştir → iç kapı açılır.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { el, button } from '../ui/dom.js';
import { t as _t } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D2R = THREE.MathUtils.degToRad;

// Yapraklar: hangi alet, hangi sayfa, nerede saklı (sayfa sırası: çengel 1, kaşık uçlu 2, kıskaç 3)
const LEAVES = [
  { id: 'leaf_hook', tool: 'hook', page: 0, spot: 'screen', title: _t("Paravanın ardındaki yaprak") },
  { id: 'leaf_spoon', tool: 'spoon', page: 1, spot: 'bed', title: _t("Örtünün altındaki yaprak") },
  { id: 'leaf_forceps', tool: 'forceps', page: 2, spot: 'cabinet', title: _t("Dolaptaki yaprak") },
];
const PAGE_TOOLS = ['hook', 'spoon', 'forceps'];
const CAPTIONS = [_t("Birinci çizim"), _t("İkinci çizim"), _t("Üçüncü çizim")];

// Kitabın ölçüleri (metre) ve sayfa tuvali (piksel)
const PW = 0.34, PH = 0.453;
const CW = 600, CH = 800;
const OPEN = D2R(13);         // açık kitabın yarıları omurgadan bu kadar kalkar
const TILT = D2R(-55);        // kitabın eğimi: sayfalar yukarı ve okuyana bakar
// Sayfadaki boş çerçeve (tuval ekseninde); sol sayfada aynalanır
const FRAME = { x: 64, y: 118, w: 330, h: 440 };

const LECTERN_AT = V(1.5, 0, -4.45);
const BOOK_AT = V(1.5, 0.905, -4.43);

export class Cerrah extends Room {
  prepare() {
    this.spec = { ...this.spec, inner: { side: 'right', lo: -3.5, hi: -2.24 } };
  }

  recordSpot(i) {
    if (i === 0) return [this.cp(2.86, 0.83, 2.82), 25];   // köşedeki rahlede, kapalı kitabın üstünde
    if (i === 1) return [this.cp(2.3, 1.05, 1.86), 95];    // tedavi yatağının ayak ucunda
    return [V(2.33, 0.62, -4.7), -15];                       // açık kitabın yanındaki sehpada
  }

  buildPuzzle() {
    this.taken = new Set();          // eşyalardan alınan yapraklar
    this.placed = [null, null, null]; // sayfa → yaprak
    this.spread = 0;                 // 0: 1–2. sayfalar, 1: 3–4. sayfalar
    this.sel = null;                 // yakın çekimde seçili yaprak
    this.ui = null;
    this.leafTex = {};
    this.leafUrl = {};
    for (const L of LEAVES) this.leafTex[L.id] = K.canvasTex(480, 640, (g, w, h) => drawLeaf(g, w, h, L.tool));
    // yaprağın arka yüzü: boş parşömen, önündeki resmin rengi hafifçe sızar
    this.backTex = K.canvasTex(240, 320, (g, w, h) => {
      parchment(g, w, h, 77);
      g.fillStyle = 'rgba(90,60,40,0.10)'; g.fillRect(20, 20, w - 40, 220);
      goldRule(g, 8, 8, w - 16, h - 16, 1.5);
    });
    this.pageTex = [0, 1, 2, 3].map((p) => K.canvasTex(CW, CH, (g, w, h) => drawPage(g, w, h, p)));

    // ── köşe modelindeki eşyalar: yürüme engelleri ──
    this.blockC(0.5, 1.47, 2.48, 2.34);     // tedavi yatağı (dolapla arası yürünebilsin)
    this.blockC(0.31, 0.31, 1.3, 0.77);     // ilaç dolabı
    this.blockC(1.3, 0.31, 3.14, 0.62);     // katlanır paravan
    // ibrik ve leğen ayağı: yalnızca ince ayak engel; leğen bel hizasında olduğu için yanından geçilebilir
    // (yatakla ilaç dolabı arasındaki dar yola girmek için)
    const ewer = this.cp(2.9, 0, 1.3);
    this.blockCircle(ewer.x, ewer.z, 0.12);
    this.blockC(0.33, 2.38, 0.98, 3.06);    // pirinç leğen
    this.blockC(1.08, 2.55, 1.78, 2.95);    // alet tepsisi
    this.blockC(2.55, 2.55, 3.15, 3.12);    // kapalı kitaplı küçük rahle

    // ── yapraklar ve saklandıkları yerler ──
    this.cues = {};
    const bed = this.thing('bed', _t("Tedavi yatağı"), [2.1, 0.32, 0.95], this.cp(1.5, 0.9, 1.86));
    bed.reach = 2.4;
    bed.data = { leaf: 'leaf_spoon' };
    // örtünün kenarından ucu görünen yaprak: yatağın üstünde, üzerine örtünün bir katı kıvrılmış
    this.cues.leaf_spoon = this._cue('leaf_spoon', this.cp(1.16, 1.03, 2.14), [0.2, 0.14], (m) => { m.rotation.set(D2R(-90), 0, D2R(24)); });
    const flap = K.mesh(K.box(0.34, 0.006, 0.16, false), K.mat('linen', 0.6, 0xf4f5f8, { vertexColors: false }));
    this.put(flap, this.cp(1.13, 1.036, 2.02), 6);
    const cab = this.thing('cabinet', _t("İlaç dolabı"), [0.92, 1.75, 0.45], this.cp(0.83, 1.2, 0.6));
    cab.reach = 2.75;
    cab.stand = this.worldPt(V(-0.05, 0, -3.7));
    cab.data = { leaf: 'leaf_forceps' };
    this.cues.leaf_forceps = this._cue('leaf_forceps', this.cp(1.13, 1.465, 0.675), [0.12, 0.16], (m) => { m.rotation.set(D2R(-8), 0, D2R(6)); });   // rafta, kavanozlara yaslı
    const scr = this.thing('screen', _t("Katlanır paravan"), [1.95, 1.8, 0.5], this.cp(2.27, 1.0, 0.55));
    scr.reach = 2.4;
    scr.data = { leaf: 'leaf_hook' };
    this.cues.leaf_hook = this._cue('leaf_hook', this.cp(3.15, 0.236, 0.56), [0.17, 0.22], (m) => { m.rotation.set(D2R(-90), 0, D2R(28)); });
    const tray = this.thing('tray', _t("Alet tepsisi"), [0.75, 0.3, 0.45], this.cp(1.43, 0.35, 2.75));
    tray.reach = 2.2;

    // ── açık kitap ve rahlesi ──
    this.add(K.mesh(K.plane(K.rectPoly(0.75, -4.97, 2.25, -3.92), true, 0.006), K.mat('rug_blue', 1.5, 0xe6e6e6)));
    this.put(K.model('lectern', [0, 0.95, 0]), LECTERN_AT);
    this.put(K.blob(0.7, 0.4), V(1.5, 0.01, -4.45));
    this.block(1.0, -4.8, 2.0, -4.1);
    this._buildBook();
    const book = this.thing('book', _t("Rahledeki cerrahi kitabı"), [0.8, 0.45, 0.55], BOOK_AT.clone());
    book.reach = 2.3;
    book.stand = this.worldPt(V(1.5, 0, -3.45));
    this.bookThing = book;
    this.light(V(1.5, 1.9, -3.7), 0xffd9a8, 0.8, 3.2);

    // kitabın yanındaki sehpa (üçüncü kayıt bunun üstünde)
    const wood = K.mat('wood_dark', 2, 0xffe0c2);
    this.put(K.mesh(K.box(0.44, 0.04, 0.4, false), wood), V(2.33, 0.58, -4.7));
    for (const [dx, dz] of [[-0.18, -0.16], [0.18, -0.16], [-0.18, 0.16], [0.18, 0.16]]) this.put(K.mesh(K.box(0.04, 0.58, 0.04, true), wood), V(2.33 + dx, 0.29, -4.7 + dz));
    this.put(K.blob(0.35, 0.35), V(2.33, 0.01, -4.7));
    this.block(2.09, -4.92, 2.57, -4.48);
    const inkpot = K.mesh(K.lathe([[0, 0], [0.035, 0], [0.04, 0.03], [0.022, 0.055], [0.024, 0.062], [0, 0.062]], 16), K.colorMat(0x2b2f3a, { metal: 0.3 }));
    this.put(inkpot, V(2.47, 0.6, -4.82));
    const pen = K.mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 6), K.colorMat(0x8a6a3a));
    this.put(pen, V(2.22, 0.606, -4.84)).rotation.set(0, 0, Math.PI / 2 - 0.05);
    pen.rotation.y = 0.3;

    // ── yakın çekimde elde tutulan yapraklar ──
    this.hand = new THREE.Group();
    this.hand.visible = false;
    this.add(this.hand);
    this.handItems = {};
    for (const L of LEAVES) {
      const t = this.thing('hand_leaf', L.title, [0.1, 0.13, 0.004], V(0, 0, 0), _t("Seç"));
      t.part = true;
      t.data = { leaf: L.id };
      t.removeFromParent();
      this.hand.add(t);
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), K.unlit(0xffffff, this.leafTex[L.id]));
      sheet.renderOrder = 5;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), K.unlit(0xffd27a, null, { opacity: 0.95 }));
      glow.position.z = -0.0015;
      glow.renderOrder = 4;
      glow.visible = false;
      t.add(glow, sheet);
      this.handItems[L.id] = { t, sheet, glow, target: V(0, 0, 0), scale: 1 };
    }
  }

  /** Eşyanın kıyısından görünen küçük yaprak parçası. */
  _cue(id, at, [w, h], orient) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: this.backTex, color: 0xfff6e6, side: THREE.DoubleSide }));
    orient(m);
    return this.put(m, at, THREE.MathUtils.radToDeg(m.rotation.y));
  }

  /** Rahledeki açık kitap: iki yarı (kapak, sayfa destesi, sayfa), çerçevelere oturan yapraklar. */
  _buildBook() {
    const book = new THREE.Group();
    book.position.copy(BOOK_AT);
    book.rotation.set(TILT, 0, 0, 'YXZ');
    this.add(book);
    this.book = book;
    const leather = K.colorMat(0x5e2219);
    const edge = K.colorMat(0xe9dcc0);
    this.halves = [];
    for (const side of [0, 1]) {
      const s = side === 0 ? -1 : 1;          // sol yarı -x, sağ yarı +x
      const half = new THREE.Group();
      half.rotation.y = -s * OPEN;
      book.add(half);
      const cover = K.mesh(new THREE.BoxGeometry(PW + 0.02, PH + 0.024, 0.01), leather);
      cover.position.set(s * (PW / 2 + 0.008), 0, -0.03);
      const block = K.mesh(new THREE.BoxGeometry(PW - 0.004, PH - 0.004, 0.024), edge);
      block.position.set(s * (PW / 2 + 0.002), 0, -0.013);
      const pageMat = K.unlit(0xf4ede0, this.pageTex[side]);
      const page = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.006, PH - 0.006), pageMat);
      page.position.set(s * (PW / 2 + 0.003), 0, 0.0005);
      half.add(cover, block, page);
      // çerçeveye oturan yaprak
      const ov = new THREE.Mesh(new THREE.PlaneGeometry(FRAME.w / CW * (PW - 0.006), FRAME.h / CH * (PH - 0.006)), K.unlit(0xf4ede0, null));
      const fx = side === 0 ? CW - FRAME.x - FRAME.w : FRAME.x;
      const pw = PW - 0.006, ph = PH - 0.006;
      const left = page.position.x - pw / 2;
      ov.position.set(left + (fx + FRAME.w / 2) / CW * pw, ph / 2 - (FRAME.y + FRAME.h / 2) / CH * ph, 0.0012);
      ov.visible = false;
      half.add(ov);
      // dokunulacak sayfa
      const t = this.thing('page', _t("Sayfa"), [pw, ph, 0.01], V(0, 0, 0), _t("Yerleştir"));
      t.part = true;
      t.data = { side };
      t.removeFromParent();
      t.position.copy(page.position).add(V(0, 0, 0.004));
      half.add(t);
      this.halves.push({ half, page, pageMat, ov, t });
    }
    // omurgadaki gölge
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(0.02, PH), K.unlit(0x3a2a1a, null, { opacity: 0.35 }));
    spine.position.z = 0.002;
    book.add(spine);
    this._showSpread();
  }

  _showSpread() {
    for (const side of [0, 1]) {
      const h = this.halves[side];
      const p = this.spread * 2 + side;
      h.pageMat.map = this.pageTex[p];
      h.pageMat.needsUpdate = true;
      const leaf = p < 3 ? this.placed[p] : null;
      h.ov.visible = !!leaf;
      if (leaf) { h.ov.material.map = this.leafTex[leaf]; h.ov.material.needsUpdate = true; }
    }
    if (this.spreadLabel) this.spreadLabel.textContent = this.spread === 0 ? _t("Sayfa 1–2") : _t("Sayfa 3–4");
  }

  _leaf(id) { return LEAVES.find((L) => L.id === id); }

  _leafUrl(id) {
    if (!this.leafUrl[id]) this.leafUrl[id] = this.leafTex[id].image.toDataURL('image/jpeg', 0.88);
    return this.leafUrl[id];
  }

  /** Yaprağın büyük görünümü (pencere içinde). */
  _showLeaf(ui, id, text) {
    const v = el('div');
    const img = el('img', '', null, { src: this._leafUrl(id), alt: _t("Çizimli yaprak") });
    img.style.cssText = 'display:block;margin:0 auto 10px;max-width:100%;max-height:52vh;border-radius:6px;box-shadow:0 4px 18px rgba(0,0,0,.45)';
    v.appendChild(img);
    if (text) v.appendChild(el('p', '', text));
    ui.info(this._leaf(id).title, v);
  }

  _takeLeaf(id, ui, show) {
    if (this.taken.has(id)) return;
    this.taken.add(id);
    this.cues[id].visible = false;
    const L = this._leaf(id);
    if (show) {
      ui.give(id, L.title, 'leaf', this.rid);
      this._showLeaf(ui, id, _t("Bir kadın cerrah, kadın bir hastanın yanında; elinde bir alet var. Yaprak, rahledeki kitaptan çıkmış olmalı."));
    } else run.addItem(id, L.title, 'leaf', this.rid);
    if (this.focusing) this._layoutHand(true);
    this.changed();
  }

  _inHand() { return LEAVES.filter((L) => run.hasItem(L.id) && !this.placed.includes(L.id)); }

  use(t, ui) {
    switch (t.key) {
      case 'bed':
      case 'cabinet':
      case 'screen': {
        const id = t.data.leaf;
        if (!this.taken.has(id)) {
          sfx.play('paper');
          this._takeLeaf(id, ui, true);
        } else if (t.key === 'bed') ui.toast(_t("Keten örtünün altında başka bir şey yok."));
        else if (t.key === 'cabinet') ui.toast(_t("Raflarda ilaç kavanozları duruyor."));
        else ui.toast(_t("Paravanın ardında başka bir şey yok."));
        break;
      }
      case 'tray':
        ui.toast(_t("Tepside ince uzun aletler var: çengeller, kaşık uçlu spatulalar, kıskaçlar."), 4);
        break;
      case 'book': this._openBook(ui); break;
      default: break;
    }
  }

  // ───────────── yakın çekim: açık kitap ─────────────

  _openBook(ui) {
    this.ui = ui;
    this.sel = null;
    const cam = this.world.camera;
    const tanV = Math.tan(D2R(cam.fov) / 2), aspect = cam.aspect;
    this._aspect = aspect;
    // dar ekranda kitap üstte, yapraklar altında; geniş ekranda (yatay telefon) kitap solda, yapraklar sağda
    const wide = aspect > 1.55;
    const n = V(0, 0, 1).applyEuler(this.book.rotation);
    const upv = V(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize();
    const rightv = n.clone().negate().cross(V(0, 1, 0)).normalize();
    const bh = wide ? 1.2 : 0.86, bx = wide ? -0.47 : 0, by = wide ? 0.0 : 0.36, bw = wide ? 0.92 : 1.8;
    const dist = Math.max(0.52 / (bh * tanV), 0.8 / (bw * tanV * aspect));
    // kamera sayfalara dik bakar; kitabı ekranda kaydırmak için kamera yana ve yukarı/aşağı kayar
    const P = BOOK_AT.clone().addScaledVector(n, dist).addScaledVector(upv, -by * dist * tanV).addScaledVector(rightv, -bx * dist * tanV * aspect);
    const L = P.clone().sub(n);
    this.hand.position.copy(P);
    this.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(P, L, V(0, 1, 0)));
    this._handGeom = wide
      ? { tanV, aspect, cx: 0.5, cy: -0.06, lift: 0.1, hN: 0.62, maxN: 0.88 }
      : { tanV, aspect, cx: 0, cy: -0.52, lift: 0.16, hN: 0.44, maxN: 1.8 };
    this.hand.visible = true;
    this._layoutHand(true);
    this._showSpread();
    const panel = el('div');
    panel.style.cssText = 'gap:12px;flex-wrap:nowrap';
    const prev = button('‹', 'btn secondary', () => this._turn(-1));
    const next = button('›', 'btn secondary', () => this._turn(1));
    for (const b of [prev, next]) b.style.cssText = 'min-width:54px;font-size:26px;line-height:1;padding:8px 14px';
    this.spreadLabel = el('span', '', this.spread === 0 ? _t("Sayfa 1–2") : _t("Sayfa 3–4"));
    this.spreadLabel.style.cssText = 'color:#f4d58d;font-weight:800;min-width:96px;text-align:center;white-space:nowrap';
    panel.append(prev, this.spreadLabel, next);
    this.focusing = true;
    ui.focus({
      pos: this.worldPt(P), look: this.worldPt(L), panel,
      onTap: (t) => this._tap(t, ui),
      onExit: () => { this.focusing = false; this.hand.visible = false; this.sel = null; },
    });
    if (this.solved) ui.toast(_t("Üç çizim de yerinde."), 3);
    else if (this._inHand().length) ui.toast(_t("Bir yaprak seç, sonra ait olduğu sayfaya dokun."), 4);
    else ui.toast(_t("Sayfaların kenarında aletler çizili, çerçeveler boş. Kayıp yaprakları bul."), 4.5);
  }

  /** Eldeki yaprakları ekranın alt kısmına dizer (kameraya göre). */
  _layoutHand(snap = false) {
    const G = this._handGeom || { tanV: 0.55, aspect: 1.5, cx: 0, cy: -0.52, lift: 0.16, hN: 0.44, maxN: 1.8 };
    const dl = 0.32, unit = dl * G.tanV;
    const list = this._inHand();
    let h = G.hN * unit;
    const maxW = G.maxN * unit * G.aspect;
    if (list.length * h * 0.75 * 1.25 > maxW) h = maxW / (list.length * 0.75 * 1.25);
    const w = h * 0.75, gap = w * 1.25;
    for (const L of LEAVES) {
      const it = this.handItems[L.id];
      const k = list.indexOf(L);
      it.t.visible = k >= 0;
      it.t.setEnabled(k >= 0);
      if (k < 0) continue;
      const selected = this.sel === L.id;
      it.target.set(G.cx * unit * G.aspect + (k - (list.length - 1) / 2) * gap, (G.cy + (selected ? G.lift : 0)) * unit, -dl + (selected ? 0.004 : 0));
      it.scale = selected ? 1.12 : 1;
      it.sheet.scale.set(w, h, 1);
      it.glow.scale.set(w * 1.08, h * 1.06, 1);
      it.glow.visible = selected;
      it.t.resize([w, h, 0.004]);
      if (snap) { it.t.position.copy(it.target); it.t.scale.setScalar(it.scale); }
    }
  }

  _turn(d) {
    const s = Math.max(0, Math.min(1, this.spread + d));
    if (s === this.spread) return;
    this.spread = s;
    sfx.play('page', 1.1);
    // sayfa çevirme: sağ (ya da sol) yarı kısaca kapanıp açılır
    const h = this.halves[d > 0 ? 1 : 0].half;
    const base = h.rotation.y;
    h.rotation.y = base + (d > 0 ? -1 : 1) * 1.2;
    this.world.tween(h.rotation, 'y', base, 0.35);
    this._showSpread();
  }

  _tap(t, ui) {
    if (t.key === 'hand_leaf') {
      const id = t.data.leaf;
      if (this.sel === id) { this._showLeaf(ui, id, _t("Yaprağı yerleştirmek için kitaptaki bir sayfaya dokun.")); return; }
      this.sel = id;
      sfx.play('tap');
      this._layoutHand();
      return;
    }
    if (t.key !== 'page') return;
    const page = this.spread * 2 + t.data.side;
    if (page > 2) { ui.toast(_t("Bu sayfada çizim çerçevesi yok.")); return; }
    if (this.placed[page]) { ui.toast(_t("Bu sayfanın çerçevesi dolu.")); return; }
    if (this.solved) return;
    if (!this.sel) {
      ui.toast(this._inHand().length ? _t("Önce aşağıdan bir yaprak seç.") : _t("Bu çerçevenin yaprağı henüz elinde değil."));
      return;
    }
    const L = this._leaf(this.sel);
    this.sel = null;
    if (L.page !== page) {
      ui.wrong(_t("Yaprak bu sayfaya uymadı"));
      this._layoutHand();
      return;
    }
    this._place(L.id, page);
    if (this.placed.every(Boolean)) {
      this._finish();
      sfx.play('ok');
      ui.toast(_t("Üç çizim de yerine oturdu. İç kapının kilidinde bir şey tık etti."), 4);
      setTimeout(() => { if (this.focusing && ui.inFocus()) ui.unfocus(); }, 1600);
    } else {
      sfx.play('paper', 1.1);
      ui.toast(_t("{v0} yerine oturdu.", { v0: CAPTIONS[page] }));
    }
  }

  _place(id, page) {
    this.taken.add(id);
    this.cues[id].visible = false;
    this.placed[page] = id;
    run.removeItem(id);
    this._showSpread();
    if (this.focusing) this._layoutHand();
    this.changed();
  }

  _finish() {
    this.setSolved();
  }

  tick(dt) {
    if (!this.focusing) return;
    const cam = this.world.camera;
    if (Math.abs(cam.aspect - this._aspect) > 0.01 && this.ui && this.ui.inFocus()) {
      // ekran döndü: yakın çekimi yeni orana göre yeniden kur
      this._aspect = cam.aspect;
      const keep = this.sel;
      this._openBook(this.ui);
      this.sel = keep;
      this._layoutHand(true);
      return;
    }
    const k = 1 - Math.exp(-dt * 14);
    for (const it of Object.values(this.handItems)) {
      if (!it.t.visible) continue;
      it.t.position.lerp(it.target, k);
      const s = it.t.scale.x + (it.scale - it.t.scale.x) * k;
      it.t.scale.setScalar(s);
    }
  }

  // ───────────── ipucu, çözüm, kayıt ─────────────

  puzzleStep() {
    return LEAVES.every((L) => this.taken.has(L.id)) ? 'book' : 'leaves';
  }

  puzzleThings() {
    const st = this.step();
    return this.world.things.filter((t) => t.area === this.index && t.enabled && !t.part && (
      (st === 'leaves' && t.data && t.data.leaf && !this.taken.has(t.data.leaf)) ||
      (st === 'book' && t.key === 'book')));
  }

  solveStep(ui) {
    switch (this.step()) {
      case 'leaves':
        for (const L of LEAVES) this._takeLeaf(L.id, ui, false);
        ui.toast(_t("Üç yaprak toplandı: yataktaki örtünün altında, ilaç dolabında ve paravanın ardındaydılar."), 4);
        break;
      case 'book':
        for (const L of LEAVES) if (!this.placed[L.page]) this._place(L.id, L.page);
        this._finish();
        if (ui.inFocus()) ui.unfocus();
        ui.toast(_t("Yapraklar yerleşti: çengelli birinci, kaşık uçlu ikinci, kıskaçlı üçüncü sayfaya."), 4);
        break;
      default: break;
    }
  }

  saveExtra() {
    return { taken: [...this.taken], placed: [...this.placed], spread: this.spread };
  }

  loadExtra(d) {
    this.taken = new Set((d.taken || []).filter((id) => this._leaf(id)));
    for (const id of this.taken) this.cues[id].visible = false;
    const pl = d.placed || [];
    this.placed = [0, 1, 2].map((p) => (pl[p] && this._leaf(pl[p]) && this._leaf(pl[p]).page === p ? pl[p] : null));
    for (const id of this.placed) if (id) { this.taken.add(id); this.cues[id].visible = false; }
    this.spread = d.spread === 1 ? 1 : 0;
    this._showSpread();
  }
}

// ═════════════ çizimler (tuval) ═════════════

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Parşömen zemin: sıcak renk, kenarlara doğru koyulaşma, ince lekeler. */
function parchment(g, w, h, seed, base = '#ecdcb8') {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.75);
  gr.addColorStop(0, 'rgba(255,248,230,0.35)');
  gr.addColorStop(1, 'rgba(120,80,30,0.32)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(110,75,30,${0.02 + r() * 0.05})`;
    const rr = 1 + r() * 3.5;
    g.beginPath(); g.arc(r() * w, r() * h, rr, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 5; i++) {
    const x = r() * w, y = r() * h, rr = 20 + r() * 60;
    const s = g.createRadialGradient(x, y, 0, x, y, rr);
    s.addColorStop(0, 'rgba(140,95,40,0.08)');
    s.addColorStop(1, 'rgba(140,95,40,0)');
    g.fillStyle = s;
    g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
}

function goldRule(g, x, y, w, h, lw = 3) {
  g.strokeStyle = '#a77c2c'; g.lineWidth = lw + 1.5; g.strokeRect(x, y, w, h);
  g.strokeStyle = '#e0b85a'; g.lineWidth = lw; g.strokeRect(x, y, w, h);
}

/** Okunmayan süs yazısı: sağdan sola akan, nesih benzeri harf öbekleri (gerçek sözcük değildir). */
function scriptLines(g, x0, y0, x1, lines, lh, seed, color = '#3a2414') {
  const r = rng(seed);
  g.strokeStyle = color; g.fillStyle = color; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let l = 0; l < lines; l++) {
    const y = y0 + l * lh;
    let x = x1;
    const end = l === lines - 1 && lines > 1 ? x0 + (x1 - x0) * (0.3 + r() * 0.3) : x0;
    while (x > end + lh * 0.6) {
      const n = 2 + Math.floor(r() * 4);
      const ww = Math.min(x - end, lh * (0.32 * n + r() * 0.3));
      g.lineWidth = lh * 0.07;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - ww, y); g.stroke();
      for (let i = 0; i < n; i++) {
        const gx = x - ww * (i + 0.5) / n, k = r();
        g.lineWidth = lh * (0.055 + r() * 0.04);
        g.beginPath();
        if (k < 0.28) { g.moveTo(gx, y); g.lineTo(gx + lh * 0.06, y - lh * 0.62); }
        else if (k < 0.52) { g.moveTo(gx, y); g.lineTo(gx + lh * 0.02, y - lh * 0.24); }
        else if (k < 0.74) { g.moveTo(gx + lh * 0.16, y); g.quadraticCurveTo(gx + lh * 0.02, y + lh * 0.42, gx - lh * 0.22, y + lh * 0.02); }
        else { g.ellipse(gx, y - lh * 0.13, lh * 0.11, lh * 0.13, 0, 0, Math.PI * 2); }
        g.stroke();
        if (r() < 0.32) {
          const dy = r() < 0.6 ? -lh * 0.42 : lh * 0.3, d = lh * 0.06;
          g.beginPath(); g.moveTo(gx, y + dy - d); g.lineTo(gx + d, y + dy); g.lineTo(gx, y + dy + d); g.lineTo(gx - d, y + dy); g.closePath(); g.fill();
        }
      }
      x -= ww + lh * (0.3 + r() * 0.35);
    }
  }
}

/** Sivri kemer yolu (minyatürdeki mimari). */
function archPath(g, x, y, w, h) {
  const r = w * 0.62;
  const ta = Math.PI * 2 - Math.acos((w / 2 - r) / r);   // iki yayın tepede buluştuğu açı
  const ys = y - r * Math.sin(ta);                         // yayların başladığı yükseklik
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, ys);
  g.arc(x + r, ys, r, Math.PI, ta, false);
  g.arc(x + w - r, ys, r, Math.PI * 3 - ta, Math.PI * 2, false);
  g.lineTo(x + w, y + h);
  g.closePath();
}

/**
 * Alet çizimi. (x, y): tutulan uç; len: boy; ang: yön (radyan).
 * mode 'paint': çelik renginde, koyu kenarlı; 'outline': yalnızca mürekkep ana hattı (içi zemin renginde).
 */
function drawTool(g, tool, x, y, len, ang, mode, fillCol = '#eadcbc') {
  const L = len;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ink = mode === 'outline' ? '#4a2c14' : '#1f1a16';
  const body = mode === 'outline' ? fillCol : '#8e98a2';
  const pad = mode === 'outline' ? 5 : 3.5;
  // iki geçişli çizgi: dışta koyu, içte gövde rengi → ana hat
  const line = (draw, w) => {
    g.strokeStyle = ink; g.lineWidth = w + pad; draw(); g.stroke();
    g.strokeStyle = body; g.lineWidth = w; draw(); g.stroke();
  };
  const blob = (draw) => {
    draw(); g.fillStyle = ink; g.fill();
    g.save(); g.lineWidth = pad; g.strokeStyle = ink; g.stroke(); g.restore();
  };
  const handle = () => {
    // sap: kalın, iki halkalı
    const hw = L * 0.075;
    line(() => { g.beginPath(); g.moveTo(0, 0); g.lineTo(L * 0.3, 0); }, hw);
    for (const u of [0.07, 0.23]) {
      g.strokeStyle = ink; g.lineWidth = Math.max(2, L * 0.012);
      g.beginPath(); g.moveTo(L * u, -hw / 2 - 1); g.lineTo(L * u, hw / 2 + 1); g.stroke();
    }
  };
  if (tool === 'hook') {
    const sw = L * 0.03;
    line(() => {
      g.beginPath(); g.moveTo(L * 0.28, 0); g.lineTo(L * 0.86, 0);
      g.arc(L * 0.86, -L * 0.085, L * 0.085, Math.PI / 2, -Math.PI * 0.8, true);
    }, sw);
    handle();
  } else if (tool === 'spoon') {
    const sw = L * 0.03;
    line(() => { g.beginPath(); g.moveTo(L * 0.28, 0); g.lineTo(L * 0.76, 0); }, sw);
    // kaşık ucu: uzun, sığ bir oval
    g.beginPath(); g.ellipse(L * 0.87, 0, L * 0.13, L * 0.055, 0, 0, Math.PI * 2);
    g.fillStyle = body; g.fill(); g.strokeStyle = ink; g.lineWidth = pad; g.stroke();
    if (mode !== 'outline') { g.beginPath(); g.ellipse(L * 0.88, -L * 0.012, L * 0.07, L * 0.022, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fill(); }
    handle();
  } else {
    // kıskaç: menteşede çaprazlanan iki kol, uçta çene, arkada parmak halkaları
    const sw = L * 0.028, pv = L * 0.48;
    for (const s of [-1, 1]) {
      line(() => {
        g.beginPath(); g.moveTo(L * 0.1, s * L * 0.1); g.lineTo(pv, 0); g.quadraticCurveTo(L * 0.78, -s * L * 0.035, L * 0.99, -s * L * 0.008);
      }, sw);
    }
    for (const s of [-1, 1]) {
      g.beginPath(); g.arc(L * 0.06, s * L * 0.12, L * 0.055, 0, Math.PI * 2);
      g.strokeStyle = ink; g.lineWidth = sw + pad; g.stroke();
      g.strokeStyle = body; g.lineWidth = sw; g.stroke();
    }
    blob(() => { g.beginPath(); g.arc(pv, 0, L * 0.022, 0, Math.PI * 2); });
    // çene dişleri
    g.strokeStyle = ink; g.lineWidth = Math.max(1.5, L * 0.008);
    for (let i = 0; i < 3; i++) { const u = L * (0.9 + i * 0.03); g.beginPath(); g.moveTo(u, -L * 0.02); g.lineTo(u, L * 0.02); g.stroke(); }
  }
  g.restore();
}

// ── figürler (yüz çizilmez: baş örtülü, yüz yeri düz ten rengi) ──

const SKIN = '#e6c09a';
const OUT = '#2b1d12';
const GOLD = '#e0b85a';

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function fillStroke(g, fill, lw = 2) {
  g.fillStyle = fill; g.fill();
  g.strokeStyle = OUT; g.lineWidth = lw; g.stroke();
}

/** Daralan kol (yen): omuzdan bileğe; bilekte altın şerit. */
function arm(g, x0, y0, x1, y1, w0, w1, robe) {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  g.beginPath();
  g.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2);
  g.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2);
  g.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2);
  g.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2);
  g.closePath();
  fillStroke(g, robe);
  g.strokeStyle = GOLD; g.lineWidth = 3;
  const cx = x1 - dx / l * 4, cy = y1 - dy / l * 4;
  g.beginPath(); g.moveTo(cx + nx * w1 / 2, cy + ny * w1 / 2); g.lineTo(cx - nx * w1 / 2, cy - ny * w1 / 2); g.stroke();
}

function hand(g, x, y, r) {
  g.beginPath(); g.ellipse(x, y, r, r * 0.85, 0, 0, Math.PI * 2);
  fillStroke(g, SKIN, 1.5);
}

/** Baş örtüsü ve yüz yeri. back: örtünün sırta dökülen kısmı. */
function veil(g, hx, hy, hr, scarf, s, backTo) {
  if (backTo) {
    g.beginPath();
    g.moveTo(hx + s * hr * 0.3, hy - hr * 1.3);
    g.bezierCurveTo(hx - s * hr * 2.0, hy - hr * 1.0, hx - s * hr * 2.6, backTo[1] - hr * 3, backTo[0], backTo[1]);
    g.lineTo(backTo[0] + s * hr * 1.6, backTo[1] - hr * 0.4);
    g.lineTo(hx + s * hr * 0.6, hy + hr * 1.8);
    g.closePath();
    fillStroke(g, shade(scarf, 0.9));
  }
  g.beginPath(); g.ellipse(hx, hy, hr * 1.38, hr * 1.5, 0, 0, Math.PI * 2);
  fillStroke(g, scarf);
  g.beginPath(); g.ellipse(hx + s * hr * 0.25, hy + hr * 0.12, hr * 0.78, hr * 0.98, 0, 0, Math.PI * 2);
  g.fillStyle = SKIN; g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 2.2; g.stroke();
}

/**
 * Ayakta duran kadın: uzun kaftan, önü açık iç entari, bel kuşağı, sırta dökülen örtü.
 * toolHand: aleti tutan elin yeri; drawTool: aleti çizer (el, sapın üstüne sonra çizilir).
 */
function standing(g, x, base, H, robe, inner, scarf, s, toolHand, drawToolFn, restHand = null) {
  const sh = base - H * 0.77, hr = H * 0.05;
  const hx = x + s * H * 0.015, hy = base - H * 0.875;
  veil(g, hx, hy, hr, scarf, s, [x - s * H * 0.15, base - H * 0.43]);
  // kaftan
  g.beginPath();
  g.moveTo(x - H * 0.105, sh);
  g.quadraticCurveTo(x - H * 0.115, base - H * 0.5, x - H * 0.2, base);
  g.lineTo(x + H * 0.2, base);
  g.quadraticCurveTo(x + H * 0.115, base - H * 0.5, x + H * 0.105, sh);
  g.quadraticCurveTo(x, sh - H * 0.035, x - H * 0.105, sh);
  g.closePath();
  fillStroke(g, robe);
  // önü açık: iç entari
  g.beginPath();
  g.moveTo(x + s * H * 0.035, sh + H * 0.07);
  g.lineTo(x + s * H * 0.13, base);
  g.lineTo(x + s * H * 0.0, base);
  g.closePath();
  fillStroke(g, inner, 1.5);
  // kıvrımlar
  g.strokeStyle = shade(robe, 0.72); g.lineWidth = 2;
  for (const u of [-0.1, -0.04]) {
    g.beginPath(); g.moveTo(x + s * u * H * 0.6, base - H * 0.42); g.quadraticCurveTo(x + s * u * H * 1.3, base - H * 0.2, x + s * u * H * 1.5, base - 3); g.stroke();
  }
  // kuşak ve etek şeridi
  g.fillStyle = GOLD; g.fillRect(x - H * 0.112, base - H * 0.53, H * 0.224, H * 0.022);
  g.strokeStyle = OUT; g.lineWidth = 1.2; g.strokeRect(x - H * 0.112, base - H * 0.53, H * 0.224, H * 0.022);
  g.strokeStyle = GOLD; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x - H * 0.195, base - H * 0.03); g.lineTo(x + H * 0.195, base - H * 0.03); g.stroke();
  // pabuçlar
  for (const d of [-0.07, 0.07]) { g.beginPath(); g.ellipse(x + H * d + s * H * 0.035, base + 1, H * 0.045, H * 0.016, 0, 0, Math.PI * 2); fillStroke(g, '#4a2416', 1.2); }
  // öbür kol
  const rh = restHand || [x + s * H * 0.04, base - H * 0.46];
  arm(g, x - s * H * 0.08, sh + H * 0.03, rh[0], rh[1], H * 0.085, H * 0.05, robe);
  hand(g, rh[0], rh[1], H * 0.02);
  // aleti tutan kol
  arm(g, x + s * H * 0.08, sh + H * 0.03, toolHand[0], toolHand[1], H * 0.085, H * 0.05, robe);
  if (drawToolFn) drawToolFn();
  hand(g, toolHand[0], toolHand[1], H * 0.022);
}

/** Minder üstünde, dizleri önünde oturan kadın hasta (s: baktığı yön). */
function seated(g, x, base, H, robe, inner, scarf, s, cushion) {
  g.beginPath(); roundRect(g, x - H * 0.3, base - H * 0.08, H * 0.6, H * 0.08, H * 0.03);
  fillStroke(g, cushion);
  g.strokeStyle = GOLD; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(x - H * 0.27, base - H * 0.04); g.lineTo(x + H * 0.27, base - H * 0.04); g.stroke();
  const seat = base - H * 0.08;
  const hr = H * 0.05, hx = x + s * H * 0.02, hy = seat - H * 0.5;
  veil(g, hx, hy, hr, scarf, s, [x - s * H * 0.13, seat - H * 0.12]);
  // gövde ve dizler: entari tek parça
  g.beginPath();
  g.moveTo(x - s * H * 0.08, seat - H * 0.41);
  g.quadraticCurveTo(x - s * H * 0.15, seat - H * 0.2, x - s * H * 0.17, seat);
  g.lineTo(x + s * H * 0.28, seat);
  g.quadraticCurveTo(x + s * H * 0.31, seat - H * 0.1, x + s * H * 0.2, seat - H * 0.13);
  g.quadraticCurveTo(x + s * H * 0.09, seat - H * 0.15, x + s * H * 0.08, seat - H * 0.25);
  g.lineTo(x + s * H * 0.08, seat - H * 0.41);
  g.quadraticCurveTo(x, seat - H * 0.44, x - s * H * 0.08, seat - H * 0.41);
  g.closePath();
  fillStroke(g, robe);
  g.beginPath();
  g.moveTo(x + s * H * 0.06, seat - H * 0.36); g.lineTo(x + s * H * 0.08, seat - H * 0.16); g.lineTo(x + s * H * 0.02, seat - H * 0.14); g.closePath();
  fillStroke(g, inner, 1.5);
  g.strokeStyle = GOLD; g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(x - s * H * 0.16, seat - 4); g.lineTo(x + s * H * 0.27, seat - 4); g.stroke();
  g.strokeStyle = shade(robe, 0.72); g.lineWidth = 2;
  g.beginPath(); g.moveTo(x + s * H * 0.02, seat - H * 0.1); g.quadraticCurveTo(x + s * H * 0.12, seat - H * 0.06, x + s * H * 0.22, seat - H * 0.06); g.stroke();
  // dizlerin üstünde duran eller
  arm(g, x + s * H * 0.02, seat - H * 0.36, x + s * H * 0.17, seat - H * 0.15, H * 0.08, H * 0.05, robe);
  hand(g, x + s * H * 0.17, seat - H * 0.15, H * 0.022);
}

/** Alçak sedirde uzanan kadın hasta; örtü omuzlarına kadar. */
function lying(g, x0, x1, base, H, blanket, scarf, headLeft) {
  const top = base - H * 0.2;
  g.fillStyle = '#6b3d22'; g.strokeStyle = OUT; g.lineWidth = 2;
  for (const x of [x0 + 10, x1 - 22]) { g.fillRect(x, top + H * 0.08, 12, base - top - H * 0.08); g.strokeRect(x, top + H * 0.08, 12, base - top - H * 0.08); }
  g.fillRect(x0, top + H * 0.04, x1 - x0, H * 0.05); g.strokeRect(x0, top + H * 0.04, x1 - x0, H * 0.05);
  g.strokeStyle = GOLD; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0 + 4, top + H * 0.065); g.lineTo(x1 - 4, top + H * 0.065); g.stroke();
  g.beginPath(); roundRect(g, x0 + 2, top - H * 0.015, x1 - x0 - 4, H * 0.06, 8);
  fillStroke(g, '#f1ead8');
  const d = headLeft ? 1 : -1;
  const hx = headLeft ? x0 + H * 0.12 : x1 - H * 0.12;
  g.beginPath(); g.ellipse(hx, top - H * 0.035, H * 0.1, H * 0.042, 0, 0, Math.PI * 2);
  fillStroke(g, '#b8443a');
  // baş (örtülü, yatay)
  const hr = H * 0.048, hy = top - H * 0.1;
  g.beginPath(); g.ellipse(hx + d * hr * 0.4, hy + hr * 0.3, hr * 1.9, hr * 1.25, 0, 0, Math.PI * 2);
  fillStroke(g, scarf);
  g.beginPath(); g.ellipse(hx + d * hr * 0.2, hy, hr * 0.95, hr * 0.78, 0, 0, Math.PI * 2);
  g.fillStyle = SKIN; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
  // örtü
  const bx0 = hx + d * H * 0.1, bx1 = headLeft ? x1 - H * 0.04 : x0 + H * 0.04;
  g.beginPath();
  g.moveTo(bx0, top + H * 0.04);
  g.lineTo(bx0, top - H * 0.09);
  g.bezierCurveTo(bx0 + (bx1 - bx0) * 0.25, top - H * 0.17, bx0 + (bx1 - bx0) * 0.6, top - H * 0.13, bx1, top - H * 0.07);
  g.lineTo(bx1 + d * 6, top + H * 0.04);
  g.closePath();
  fillStroke(g, blanket);
  g.fillStyle = 'rgba(240,200,110,0.85)';
  for (let i = 0; i < 8; i++) {
    const u = 0.12 + i * 0.1, px = bx0 + (bx1 - bx0) * u;
    star(g, px, top - H * 0.02 - Math.sin(u * Math.PI) * H * 0.05, 4, 1.8);
  }
  g.strokeStyle = '#f3ecdc'; g.lineWidth = 7;
  g.beginPath(); g.moveTo(bx0 + d * 5, top + H * 0.035); g.lineTo(bx0 + d * 5, top - H * 0.085); g.stroke();
  g.strokeStyle = OUT; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(bx0 + d * 9, top + H * 0.035); g.lineTo(bx0 + d * 9, top - H * 0.09); g.stroke();
}

function roundRect(g, x, y, w, h, r) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Minyatür sahnesinin zemini: düz renkli duvar, sivri kemer, asma kandil, desenli halı. */
function sceneGround(g, x0, y0, x1, y1, wall, arch, floor, seed) {
  const w = x1 - x0, h = y1 - y0;
  g.fillStyle = wall; g.fillRect(x0, y0, w, h);
  // duvardaki küçük yıldız deseni
  const r = rng(seed);
  g.fillStyle = 'rgba(255,240,200,0.18)';
  for (let yy = y0 + 18; yy < y0 + h * 0.7; yy += 34) for (let xx = x0 + 18 + ((yy / 34) % 2) * 17; xx < x1; xx += 34) star(g, xx, yy, 5, 2.2);
  // kemer
  const aw = w * 0.5, ax = x0 + (w - aw) / 2 + (r() - 0.5) * w * 0.1;
  archPath(g, ax, y0 + h * 0.08, aw, h * 0.66);
  g.fillStyle = arch; g.fill();
  g.strokeStyle = '#e0b85a'; g.lineWidth = 4; g.stroke();
  // asma kandil
  const lx = ax + aw / 2;
  g.strokeStyle = '#6b4a22'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(lx, y0 + h * 0.08); g.lineTo(lx, y0 + h * 0.2); g.stroke();
  g.beginPath(); g.moveTo(lx - 12, y0 + h * 0.2); g.lineTo(lx + 12, y0 + h * 0.2); g.lineTo(lx + 6, y0 + h * 0.25); g.lineTo(lx - 6, y0 + h * 0.25); g.closePath();
  g.fillStyle = '#d9a83c'; g.fill(); g.strokeStyle = OUT; g.stroke();
  // zemin: halı ve kenar şeridi
  const fy = y0 + h * 0.74;
  g.fillStyle = floor; g.fillRect(x0, fy, w, y1 - fy);
  g.strokeStyle = '#e0b85a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x0, fy); g.lineTo(x1, fy); g.stroke();
  g.strokeStyle = 'rgba(30,20,40,0.55)'; g.lineWidth = 2;
  for (let xx = x0 + 14; xx < x1; xx += 28) {
    const yy = fy + (y1 - fy) * 0.55;
    g.beginPath(); g.moveTo(xx, yy - 9); g.lineTo(xx + 9, yy); g.lineTo(xx, yy + 9); g.lineTo(xx - 9, yy); g.closePath(); g.stroke();
  }
}

function star(g, x, y, r1, r0) {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8, rr = i % 2 ? r0 : r1;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

/** Çizimli yaprak: kadın cerrah, elinde tek bir alet, kadın hastanın yanında. */
function drawLeaf(g, w, h, tool) {
  const seed = { hook: 11, spoon: 23, forceps: 37 }[tool];
  parchment(g, w, h, seed);
  goldRule(g, 16, 16, w - 32, h - 32, 3);
  g.strokeStyle = '#8a2a1a'; g.lineWidth = 1.5; g.strokeRect(24, 24, w - 48, h - 48);
  const X0 = 40, Y0 = 40, X1 = w - 40, Y1 = 520;
  g.save();
  g.beginPath(); g.rect(X0, Y0, X1 - X0, Y1 - Y0); g.clip();
  const base = Y0 + (Y1 - Y0) * 0.9;
  if (tool === 'hook') {
    sceneGround(g, X0, Y0, X1, Y1, '#5f8f86', '#203a63', '#8b2f2a', seed);
    seated(g, 322, base, 300, '#2f5e9e', '#e9dcc0', '#f1ead8', -1, '#a8402f');
    const th = [224, base - 205];
    standing(g, 140, base, 370, '#b8402e', '#efd9a0', '#f1ead8', 1, th, () => drawTool(g, 'hook', th[0] - 22, th[1] + 8, 150, D2R(-24), 'paint'));
  } else if (tool === 'spoon') {
    sceneGround(g, X0, Y0, X1, Y1, '#c48f6a', '#2d4a3c', '#2f4f7a', seed);
    lying(g, 175, 432, base, 330, '#2e7a5e', '#f1ead8', false);
    const th = [210, base - 190];
    standing(g, 112, base, 365, '#6a3d7a', '#e8d2a8', '#efe3c6', 1, th, () => drawTool(g, 'spoon', th[0] - 22, th[1] + 3, 150, D2R(8), 'paint'));
  } else {
    sceneGround(g, X0, Y0, X1, Y1, '#93a86a', '#5a2a3a', '#7a3a24', seed);
    // yardımcı kadın hastanın arkasında durur, eli omzunda
    standing(g, 382, base, 350, '#3f6f8e', '#e7d7b0', '#f1ead8', -1, [334, base - 146], null, [376, base - 165]);
    seated(g, 312, base, 300, '#c0663a', '#efd9a0', '#f1ead8', -1, '#3f5f9a');
    const th = [212, base - 212];
    standing(g, 128, base, 370, '#2e6a4e', '#efd9a0', '#f1ead8', 1, th, () => drawTool(g, 'forceps', th[0] - 26, th[1] + 14, 160, D2R(-30), 'paint'));
  }
  g.restore();
  goldRule(g, X0, Y0, X1 - X0, Y1 - Y0, 3);
  scriptLines(g, 62, 566, w - 62, 2, 36, seed + 5);
}

/** Kitabın sayfası: başlık, boş çerçeve, kenarda bir aletin ana hattı ve süs yazısı. */
function drawPage(g, w, h, p) {
  const left = p % 2 === 0;           // sol sayfa: omurga sağda, dış kenar solda
  parchment(g, w, h, 101 + p * 7, '#eee0c0');
  // omurgaya doğru gölge
  const sg = left ? g.createLinearGradient(w, 0, w - 70, 0) : g.createLinearGradient(0, 0, 70, 0);
  sg.addColorStop(0, 'rgba(70,45,20,0.35)');
  sg.addColorStop(1, 'rgba(70,45,20,0)');
  g.fillStyle = sg; g.fillRect(0, 0, w, h);
  const fx = left ? w - FRAME.x - FRAME.w : FRAME.x;
  const textX0 = left ? fx - 10 : 40, textX1 = left ? w - 40 : fx + FRAME.w + 10;
  goldRule(g, Math.min(fx, textX0) - 14, 40, FRAME.w + 50, h - 80, 2.5);
  if (p < 3) {
    // başlık (kırmızı mürekkep)
    g.fillStyle = '#8a2a1a';
    g.font = '700 40px "El Messiri", serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(CAPTIONS[p], fx + FRAME.w / 2, 82);
    // boş çerçeve
    g.fillStyle = 'rgba(120,85,40,0.07)';
    g.fillRect(fx, FRAME.y, FRAME.w, FRAME.h);
    goldRule(g, fx, FRAME.y, FRAME.w, FRAME.h, 3);
    g.setLineDash([10, 8]);
    g.strokeStyle = 'rgba(110,70,30,0.45)'; g.lineWidth = 2;
    g.strokeRect(fx + 16, FRAME.y + 16, FRAME.w - 32, FRAME.h - 32);
    g.setLineDash([]);
    // kenardaki aletin ana hattı (dikey)
    const mx = left ? (fx - 14) / 2 + 4 : (fx + FRAME.w + 14 + w) / 2 - 4;
    drawTool(g, PAGE_TOOLS[p], mx, FRAME.y + FRAME.h + 10, 400, -Math.PI / 2, 'outline', '#ece0c2');
    scriptLines(g, fx + 8, 610, fx + FRAME.w - 8, 4, 40, 300 + p);
  } else {
    // son sayfa: şemse (süs madalyonu) ve yazı
    const cx = fx + FRAME.w / 2, cy = 250;
    g.fillStyle = '#26406e';
    g.beginPath(); g.ellipse(cx, cy, 120, 150, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#e0b85a'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#e0b85a';
    star(g, cx, cy, 70, 34);
    g.fillStyle = '#8a2a1a';
    star(g, cx, cy, 28, 14);
    scriptLines(g, fx + 8, 470, fx + FRAME.w - 8, 7, 40, 404);
  }
}
