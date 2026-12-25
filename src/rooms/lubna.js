// Kurtubalı Lübnâ · Problem Odası (kaynaklara göre)
// İki problem kâğıdını bul (biri sağdaki kitaplıkta, biri tahtanın sağındaki duvarda) → problemleri çöz →
// sandığın kilidindeki Geometri ve Cebir kadranlarını yanıtlara getir → sandıktaki anahtarla iç kapıyı aç.
// Problemler genel alıştırmalardır; Lübnâ hakkında yeni bilgi içermez.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { el, button } from '../ui/dom.js';
import { t as _t, lang } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ANSWER = [5, 7];                      // Geometri, Cebir
const DIAL_NAMES = [_t("Geometri"), _t("Cebir")];
const KEY_ID = 'key_lubna';
const SHEETS = {
  geo: {
    item: 'sheet_geo', title: _t("Geometri problemi"), paper: _t('Geometri kâğıdı'),
    text: _t("Bir dik üçgenin dik kenarları 3 ve 4 birimdir. Dik açının karşısındaki kenar (soru işaretli kenar) kaç birimdir?"),
  },
  alg: {
    item: 'sheet_alg', title: _t("Cebir problemi"), paper: _t('Cebir kâğıdı'),
    text: _t("Bir sayının üç katına dört eklersen yirmi beş olur. Sayı kaçtır?"),
  },
};
const INK = '#33210f', PAPER = '#efe0bd';

// ───────────── kâğıt ve tahta çizimleri (tuval) ─────────────

function paperBg(g, w, h) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(255,250,235,0)');
  gr.addColorStop(1, 'rgba(150,105,50,0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
}

/** Dik üçgen: dik kenarlar 3 ve 4, uzun kenarda soru işareti. */
function drawTriangle(g, x0, y0, s, ink, lw, font) {
  const A = [x0, y0], B = [x0 + 4 * s, y0], C = [x0, y0 - 3 * s];   // A dik açı
  g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = lw; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.closePath(); g.stroke();
  const q = s * 0.35;
  g.lineWidth = lw * 0.6;
  g.beginPath(); g.moveTo(x0 + q, y0); g.lineTo(x0 + q, y0 - q); g.lineTo(x0, y0 - q); g.stroke();
  g.font = font;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('4', x0 + 2 * s, y0 + s * 0.45);
  g.fillText('3', x0 - s * 0.42, y0 - 1.5 * s);
  g.fillText('?', x0 + 2 * s + s * 0.42, y0 - 1.5 * s - s * 0.42);
}

function drawGeoSheet(g, w, h) {
  paperBg(g, w, h);
  g.fillStyle = INK;
  g.font = '700 34px "El Messiri", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(_t("GEOMETRİ"), w / 2, 44);
  g.fillRect(w * 0.3, 70, w * 0.4, 2);
  drawTriangle(g, w * 0.2, h - 64, (w * 0.62) / 4, INK, 5, '700 40px "El Messiri", serif');
}

/** Terazi: bir kefede üç bilinmeyen kutu ve dört birim ağırlık, öbür kefede 25. */
function drawAlgSheet(g, w, h) {
  paperBg(g, w, h);
  g.fillStyle = INK; g.strokeStyle = INK;
  g.font = '700 34px "El Messiri", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(_t("CEBİR"), w / 2, 44);
  g.fillRect(w * 0.3, 70, w * 0.4, 2);
  const cx = w / 2, top = 118, arm = w * 0.29, pw = w * 0.2;
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(cx, h - 52); g.lineTo(cx, top); g.stroke();                 // direk
  g.beginPath(); g.moveTo(cx - 50, h - 52); g.lineTo(cx + 50, h - 52); g.stroke();   // ayak
  g.beginPath(); g.moveTo(cx - arm, top + 8); g.lineTo(cx + arm, top + 8); g.stroke(); // kol
  g.beginPath(); g.arc(cx, top, 8, 0, Math.PI * 2); g.fill();
  const panY = top + 150;
  for (const sx of [-1, 1]) {
    const px = cx + sx * arm;
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(px, top + 8); g.lineTo(px - pw * 0.85, panY); g.moveTo(px, top + 8); g.lineTo(px + pw * 0.85, panY); g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(px - pw, panY); g.quadraticCurveTo(px, panY + 30, px + pw, panY); g.stroke();
  }
  // sol kefe: üç kutu (bilinmeyen sayı) ve dört küçük birim ağırlık
  const lx = cx - arm, bs = 30;
  g.lineWidth = 3;
  g.font = '700 22px "El Messiri", serif';
  for (let k = 0; k < 3; k++) {
    const bx = lx - bs * 1.6 + k * bs * 1.1, by = panY - bs - 4;
    g.fillStyle = PAPER; g.fillRect(bx, by, bs, bs);
    g.fillStyle = INK; g.strokeRect(bx, by, bs, bs);
    g.fillText('?', bx + bs / 2, by + bs / 2 + 1);
  }
  for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(lx - 27 + k * 18, panY - bs - 16, 7, 0, Math.PI * 2); g.fill(); }
  // sağ kefe: 25
  g.font = '700 40px "El Messiri", serif';
  g.fillText('25', cx + arm, panY - 24);
  g.font = '600 22px Nunito, sans-serif';
  g.fillText(_t("□ : bilinmeyen sayı     ● : 1"), cx, h - 22);
}

function drawSlate(g, w, h, both) {
  g.clearRect(0, 0, w, h);
  if (!both) return;
  const chalk = 'rgba(236,234,224,0.9)';
  g.fillStyle = chalk; g.strokeStyle = chalk;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 34px "El Messiri", serif';
  g.fillText(_t("Geometri"), w / 2, 40);
  drawTriangle(g, w * 0.26, h * 0.48, (w * 0.46) / 4, chalk, 4, '700 34px "El Messiri", serif');
  g.fillRect(w * 0.12, h * 0.56, w * 0.76, 3);
  g.font = '700 34px "El Messiri", serif';
  g.fillText(_t("Cebir"), w / 2, h * 0.64);
  g.font = '700 40px "El Messiri", serif';
  g.fillText('3 × □ + 4 = 25', w / 2, h * 0.77);
  g.fillText('□ = ?', w / 2, h * 0.89);
}

/** Kadran yüzü: 0..9, saat yönünde; i. rakam tepeden i·36° ötede. */
function drawDial(g, w, h) {
  const c = w / 2;
  const gr = g.createRadialGradient(c * 0.8, c * 0.7, 4, c, c, c);
  gr.addColorStop(0, '#f4d98c'); gr.addColorStop(0.7, '#b98a38'); gr.addColorStop(1, '#6d4a18');
  g.fillStyle = gr;
  g.beginPath(); g.arc(c, c, c - 2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#4a3010'; g.lineWidth = 6;
  g.beginPath(); g.arc(c, c, c - 8, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#2e1c08';
  g.font = '700 58px "El Messiri", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    g.save();
    g.translate(c + Math.sin(a) * c * 0.66, c - Math.cos(a) * c * 0.66);
    g.rotate(a);
    g.fillText(String(i), 0, 2);
    g.restore();
  }
  g.beginPath(); g.arc(c, c, c * 0.14, 0, Math.PI * 2); g.fill();
}

export class Lubna extends Room {
  recordSpot(i) {
    if (i === 0) return [V(-0.95, 0.825, -3.05), 70];          // ortadaki yazı masasında
    if (i === 1) { const p = this.cp(2.08, 0, 2.15); p.y = 0.785; return [p, 90]; }   // köşedeki yazı masasının boş yerinde (kitaplığın rafları düz değil)
    const p = this.cp(0.56, 0, 1.45); p.y = 0.745; return [p, 90];                   // iç kapının yanındaki dolabın üstünde, boyuna yatık
  }

  buildPuzzle() {
    this.found = { geo: false, alg: false };
    this.dials = [0, 0];
    this.chestOpen = false;
    this.keyTaken = false;
    this.keyUsed = false;
    this.busy = false;
    // köşe modelindeki eşyalar: yürüme engelleri
    this.blockC(0.45, 0.6, 0.95, 1.9);        // dolap ve minder
    this.blockC(0.45, 2.0, 0.95, 3.55);       // sol kitaplık
    this.blockC(1.75, 1.15, 2.45, 2.95);      // yazı masası
    this.blockC(2.4, 0.75, 2.98, 1.42);       // taş tablası
    this.blockC(2.25, 0.3, 3.6, 0.78);        // arka kitaplık
    // modeldeki kitaplıklar: bakılabilir, ama kâğıt onlarda değil
    const back = this.thing('shelf', _t("Kitaplık"), [1.25, 1.9, 0.4], this.cp(2.92, 1.4, 0.55));
    back.reach = 2.4;
    const left = this.thing('shelf', _t("Kitaplık"), [0.4, 1.8, 1.4], this.cp(0.7, 1.3, 2.78));
    left.reach = 2.4;
    this._buildBookcase();
    this._buildSlate();
    this._buildChest();
  }

  // ───────────── sağ duvardaki kitaplık ve geometri kâğıdı ─────────────

  _buildBookcase() {
    const at = V(2.46, 0, -1.55);
    this.put(K.model('bookcase', [1.3, 2.25, 0.42]), at.clone(), -90);
    this.put(K.blob(0.75, 0.4), V(2.4, 0.006, -1.55));
    this.block(2.22, -2.23, 2.7, -0.87);
    const shelf = this.thing('bookcase', _t("Kitaplık"), [0.42, 2.0, 1.25], V(2.46, 1.1, -1.55));
    shelf.reach = 2.4;
    shelf.stand = this.worldPt(V(1.45, 0, -1.55));
    // rafta, kitapların yanında duran kâğıt
    const tex = K.canvasTex(256, 320, drawGeoSheet);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.27), K.unlit(0xe8dcc0, tex));
    paper.material.transparent = false;
    const node = new THREE.Group();
    paper.position.y = 0.135;
    paper.rotation.x = -0.14;                 // arkasına hafifçe yaslanmış
    node.add(paper);
    this.geoNode = this.put(node, V(2.45, 1.365, -1.55), -84);   // rafın boş ucunda, kitaplara değmeden
    const t = this.thing('sheet', _t("Kâğıt"), [0.2, 0.3, 0.26], V(2.42, 1.5, -1.55), _t("Al"));
    t.data = { id: 'geo' };
    t.reach = 2.2;
    t.stand = this.worldPt(V(1.5, 0, -1.55));
    this.geoThing = t;
  }

  // ───────────── yazı tahtası ve cebir kâğıdı ─────────────

  _buildSlate() {
    // tahta odanın ortasında, girişe dönük
    const at = V(1.15, 0, -3.15), yaw = 25;
    this.slateRoot = this.put(new THREE.Group(), at, yaw);
    const easel = K.model('easel', [0.95, 1.75, 0]);
    this.slateRoot.add(easel);
    this.slateRoot.add(K.blob(0.6, 0.4));
    this.blockCircle(at.x, at.z, 0.42);
    // tahtadaki tebeşir yazısı (iki kâğıt da bulununca)
    this.chalkTex = K.canvasTex(384, 512, (g, w, h) => drawSlate(g, w, h, false));
    this.chalk = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.667), K.unlit(0xffffff, this.chalkTex));
    this.chalk.position.set(0, 1.2, 0.0);
    this.chalk.rotation.x = -0.11;
    this.slateRoot.add(this.chalk);
    const slate = this.thing('slate', _t("Yazı tahtası"), [0.75, 0.95, 0.16], this._rel(V(0, 1.2, 0.06)));
    slate.rotation.y = THREE.MathUtils.degToRad(yaw);
    slate.reach = 2.4;
    this.slateThing = slate;
    // tahtanın sağındaki duvara iğneyle tutturulmuş kâğıt
    const tex = K.canvasTex(256, 320, drawAlgSheet);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.28), K.unlit(0xf2e6cc, tex));
    paper.material.transparent = false;
    const pin = K.mesh(new THREE.SphereGeometry(0.012, 8, 6), K.colorMat(0x8a6a2a, { metal: 0.6 }));
    pin.position.set(0, 0.12, 0.006);
    const node = new THREE.Group();
    node.add(paper, pin);
    node.rotation.z = 0.05;
    this.algNode = this.put(node, V(2.688, 1.4, -3.45), -90);
    const t = this.thing('sheet', _t("Kâğıt"), [0.1, 0.34, 0.3], V(2.65, 1.4, -3.45), _t("Al"));
    t.data = { id: 'alg' };
    t.reach = 2.2;
    t.stand = this.worldPt(V(1.9, 0, -3.45));
    this.algThing = t;
  }

  /** Tahtanın kendi eksenindeki bir noktayı oda eksenine çevirir. */
  _rel(v) {
    return v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.slateRoot.rotation.y).add(this.slateRoot.position);
  }

  // ───────────── kilitli sandık ─────────────

  _buildChest() {
    const at = V(1.7, 0, -4.82);
    const W = 0.84, H = 0.46, D = 0.5, T = 0.035;
    const root = this.put(new THREE.Group(), at);
    this.chestRoot = root;
    const wood = K.mat('wood_dark', 1.2, 0xe0c2a0);
    const brass = K.colorMat(0x8f6a2c, { metal: 0.8 });
    const dark = K.colorMat(0x3a2a14, { metal: 0.4 });
    const iron = K.colorMat(0x2c2622, { metal: 0.3 });
    const parts = [
      [[0, T / 2, 0], [W, T, D]],
      [[0, H / 2, D / 2 - T / 2], [W, H, T]],
      [[0, H / 2, -D / 2 + T / 2], [W, H, T]],
      [[-W / 2 + T / 2, H / 2, 0], [T, H, D - 2 * T]],
      [[W / 2 - T / 2, H / 2, 0], [T, H, D - 2 * T]],
    ];
    for (const [p, s] of parts) {
      const m = K.mesh(K.box(...s, true), wood);
      m.position.set(...p);
      root.add(m);
    }
    // iç taban: koyu kumaş
    const lining = K.mesh(K.box(W - 2 * T, 0.01, D - 2 * T), K.colorMat(0x4a1c18));
    lining.position.y = T + 0.006;
    root.add(lining);
    // demir köşebentler
    for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) {
      const b = K.mesh(K.box(0.05, H + 0.004, D + 0.012), iron);
      b.position.set(x, H / 2, 0);
      root.add(b);
    }
    // kapak (menteşe arka üst kenarda)
    this.lid = new THREE.Group();
    this.lid.position.set(0, H, -D / 2);
    root.add(this.lid);
    const lidBox = K.mesh(K.box(W + 0.02, 0.07, D + 0.02, true), wood);
    lidBox.position.set(0, 0.035, D / 2);
    this.lid.add(lidBox);
    for (const x of [-W / 2 + 0.06, W / 2 - 0.06]) {
      const b = K.mesh(K.box(0.05, 0.074, D + 0.03), iron);
      b.position.set(x, 0.035, D / 2);
      this.lid.add(b);
    }
    const hasp = K.mesh(K.box(0.07, 0.12, 0.015), brass);
    hasp.position.set(0, -0.03, D + 0.018);
    this.lid.add(hasp);
    // kilit levhası ve iki kadran
    const plate = K.mesh(K.box(0.44, 0.28, 0.012), brass);
    plate.position.set(0, H - 0.215, D / 2 + 0.006);
    root.add(plate);
    const dialTex = K.canvasTex(256, 256, drawDial);
    const dialMat = new THREE.MeshPhongMaterial({ map: dialTex, shininess: 50, specular: 0x554422 });
    this.dialNodes = [];
    this.dialThings = [];
    const dy = H - 0.18, dz = D / 2 + 0.014, R = 0.066;
    [-0.1, 0.1].forEach((x, k) => {
      const rim = K.mesh(K.ring(R, R + 0.01, 0.014, 32), dark);
      rim.position.set(x, dy, dz);
      root.add(rim);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(R, 40), dialMat);
      dial.position.set(x, dy, dz + 0.004);
      root.add(dial);
      this.dialNodes.push(dial);
      // tepedeki gösterge çentiği
      const mark = K.mesh(new THREE.ConeGeometry(0.009, 0.02, 3), K.colorMat(0x2a1a08));
      mark.rotation.z = Math.PI;
      mark.position.set(x, dy + R + 0.018, dz + 0.004);
      root.add(mark);
      const lbl = K.label(DIAL_NAMES[k].toLocaleUpperCase(lang()), 0.18, { size: 44, lineH: 0.026, color: '#24160a', maxLines: 1, pad: 2 });
      lbl.position.set(x, dy - R - 0.034, dz + 0.002);
      root.add(lbl);
      const t = this.thing('dial', _t("{v0} kadranı", { v0: DIAL_NAMES[k] }), [0.15, 0.15, 0.05], at.clone().add(V(x, dy, dz + 0.01)), _t("Çevir"));
      t.part = true;
      t.data = { dial: k };
      this.dialThings.push(t);
    });
    this.light(at.clone().add(V(0.3, 1.5, 0.9)), 0xffc890, 0.8, 3.2);
    this.block(at.x - W / 2 - 0.03, at.z - D / 2 - 0.03, at.x + W / 2 + 0.03, at.z + D / 2 + 0.03);
    const chest = this.thing('chest', _t("Kilitli sandık"), [W, H + 0.1, D], at.clone().add(V(0, H / 2, 0)));
    chest.reach = 2.2;
    chest.stand = this.worldPt(V(at.x, 0, at.z + 1.0));
    this.chestThing = chest;
    // sandığın içindeki anahtar
    this.keyNode = this._makeKey();
    const cushion = K.mesh(K.box(0.4, 0.12, 0.26, true), K.colorMat(0x6e2420));
    cushion.position.set(0, T + 0.06, -0.06);
    root.add(cushion);
    this.keyNode.position.set(0.02, T + 0.13, -0.02);
    this.keyNode.rotation.set(-Math.PI / 2, 0, 0.5);
    root.add(this.keyNode);
    const kt = this.thing('key', _t("Pirinç anahtar"), [0.3, 0.16, 0.3], at.clone().add(V(0.02, T + 0.15, -0.04)), _t("Al"));
    kt.reach = 2.0;
    kt.stand = chest.stand;
    kt.setEnabled(false);
    this.keyThing = kt;
    this._showDials();
  }

  _makeKey() {
    const n = new THREE.Group();
    const m = K.colorMat(0xb89a5e, { metal: 0.8 });
    const bow = K.mesh(K.ring(0.032, 0.052, 0.014, 24), m);
    bow.position.y = 0.09;
    n.add(bow);
    const stem = K.mesh(K.box(0.018, 0.2, 0.014), m);
    stem.position.y = -0.03;
    n.add(stem);
    for (const [y, w] of [[-0.11, 0.055], [-0.075, 0.04]]) {
      const bit = K.mesh(K.box(w, 0.022, 0.014), m);
      bit.position.set(w / 2, y, 0);
      n.add(bit);
    }
    return n;
  }

  _showDials() {
    this.dialNodes.forEach((d, k) => { d.rotation.z = this.dials[k] * Math.PI / 5; });
  }

  // ───────────── etkileşim ─────────────

  use(t, ui) {
    switch (t.key) {
      case 'shelf':
        ui.toast(_t("Ciltler ve tomarlar. Aralarında gevşek bir kâğıt yok."));
        break;
      case 'bookcase':
        if (this.found.geo) ui.toast(_t("Kitaplıkta ciltler duruyor."));
        else ui.toast(_t("Ciltlerin arasından bir kâğıdın ucu görünüyor."), 3);
        break;
      case 'sheet': this._takeSheet(t.data.id, ui); break;
      case 'slate': this._useSlate(ui); break;
      case 'chest': this._useChest(ui); break;
      case 'key': this._takeKey(ui); break;
      default: break;
    }
  }

  _useSlate(ui) {
    if (this.found.geo && this.found.alg) { this._showSheets(ui, ['geo', 'alg']); return; }
    if (this.found.alg) ui.toast(_t("Tahta boş; yanındaki duvardaki kâğıdı aldın."));
    else ui.toast(_t("Tahta silinmiş; yalnızca tebeşir izleri kalmış."), 3);
  }

  _takeSheet(id, ui) {
    if (this.found[id]) return;
    this._markSheet(id);
    const s = SHEETS[id];
    ui.give(s.item, s.paper, 'scroll', this.rid);
    sfx.play('paper');
    this._showSheets(ui, [id], () => {
      if (this.found.geo && this.found.alg) ui.toast(_t("İki problem de tahtaya yazıldı. Yanıtlar sandığın kadranlarına."), 4);
      else ui.toast(_t("Bir kâğıt daha olmalı."), 3);
    });
  }

  _markSheet(id) {
    this.found[id] = true;
    (id === 'geo' ? this.geoNode : this.algNode).visible = false;
    (id === 'geo' ? this.geoThing : this.algThing).setEnabled(false);
    if (this.found.geo && this.found.alg) {
      const c = this.chalkTex.image;
      drawSlate(c.getContext('2d'), c.width, c.height, true);
      this.chalkTex.needsUpdate = true;
    }
    this.changed();
  }

  /** Problem kâğıtlarını çizimleriyle birlikte gösterir. */
  _showSheets(ui, ids, onClose = null) {
    const v = el('div', 'card');
    for (const id of ids) {
      const s = SHEETS[id];
      const c = document.createElement('canvas');
      c.width = 384; c.height = 400;
      (id === 'geo' ? drawGeoSheet : drawAlgSheet)(c.getContext('2d'), c.width, c.height);
      c.style.cssText = 'display:block;width:min(100%,300px);height:auto;margin:0 auto 10px;border-radius:12px;box-shadow:0 2px 10px #0006';
      v.appendChild(c);
      const p = el('div', 'paper', s.text);
      p.style.marginBottom = '12px';
      v.appendChild(p);
    }
    ui.info(ids.length > 1 ? _t("Problemler") : SHEETS[ids[0]].title, v, onClose);
  }

  _useChest(ui) {
    if (this.chestOpen) {
      ui.toast(this.keyTaken ? _t("Sandık boş.") : _t("Sandık açık; içinde bir anahtar var."));
      return;
    }
    const readout = el('div', 'note');
    const update = () => { readout.textContent = _t("Geometri: {v0}   ·   Cebir: {v1}", { v0: this.dials[0], v1: this.dials[1] }); };
    update();
    this._readout = update;
    const panel = el('div', 'lock-panel');
    panel.style.cssText = 'display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap';
    panel.appendChild(readout);
    panel.appendChild(button(_t("Kilidi aç"), 'btn primary', () => this._tryOpen(ui)));
    if (this.found.geo || this.found.alg) {
      panel.appendChild(button(_t("Kâğıtlar"), 'btn secondary', () => this._showSheets(ui, ['geo', 'alg'].filter((k) => this.found[k]))));
    }
    const r = this.chestRoot;
    ui.focus({
      pos: this.worldPt(r.position.clone().add(V(0, 0.68, 0.86).multiplyScalar(this.world.camera.aspect < 1 ? 1.25 : 1))),
      look: this.worldPt(r.position.clone().add(V(0, 0.27, 0.22))),
      panel,
      onTap: (part) => this._tapDial(part),
      onExit: () => { this._readout = null; },
    });
    ui.toast(_t("Kadranlara dokununca bir rakam ilerler."), 2.6);
  }

  _tapDial(part) {
    if (part.key !== 'dial' || this.busy || this.chestOpen) return;
    const k = part.data.dial;
    this.dials[k] = (this.dials[k] + 1) % 10;
    sfx.play('tick', 1 + k * 0.1);
    const node = this.dialNodes[k];
    this.world.tween(node.rotation, 'z', this.dials[k] === 0 ? node.rotation.z + Math.PI / 5 : this.dials[k] * Math.PI / 5, 0.18,
      () => { node.rotation.z = this.dials[k] * Math.PI / 5; });
    if (this._readout) this._readout();
    this.changed();
  }

  _tryOpen(ui) {
    if (this.busy || this.chestOpen) return;
    if (this.dials[0] === ANSWER[0] && this.dials[1] === ANSWER[1]) {
      this._openChest(true);
      ui.toast(_t("Kilit açıldı. Sandığın içinde bir anahtar var."), 3.5);
      this.busy = true;
      setTimeout(() => { this.busy = false; if (ui.inFocus()) ui.unfocus(); }, 1700);
    } else {
      sfx.play('clunk', 0.7);
      ui.wrong(_t("Kilit açılmadı"));
    }
  }

  _openChest(animate) {
    this.chestOpen = true;
    this.chestThing.title = _t("Sandık");
    this.chestThing.setEnabled(this.keyTaken);
    this.keyThing.setEnabled(!this.keyTaken);
    this.keyNode.visible = !this.keyTaken;
    for (const t of this.dialThings) t.setEnabled(false);
    const target = -1.75;
    if (animate) {
      sfx.play('unlock', 1.1);
      this.world.tween(this.lid.rotation, 'x', target, 1.2);
    } else this.lid.rotation.x = target;
    this.changed();
  }

  _takeKey(ui) {
    if (this.keyTaken) return;
    this._markKeyTaken();
    ui.give(KEY_ID, _t("Pirinç anahtar"), 'key', this.rid);
  }

  _markKeyTaken() {
    this.keyTaken = true;
    this.keyNode.visible = false;
    this.keyThing.setEnabled(false);
    this.chestThing.setEnabled(true);
    this.changed();
  }

  /** İç kapıya dokunuldu: anahtar varsa kilit açılır. */
  useInner(ui) {
    if (this.keyUsed) return false;
    if (!run.hasItem(KEY_ID)) {
      ui.toast(this.chestOpen ? _t("İç kapı kilitli. Sandıktaki anahtarı al.") : _t("İç kapı kilitli. Anahtarı bu odada bir yerde."), 3.5);
      return true;
    }
    this._useKey();
    sfx.play('unlock');
    if (this.recordsLeft() > 0) {
      const bolts = this.world.text('door_bolts').replace('%d', this.read.length).replace('%d', this.data.records.length);
      ui.toast(_t("Anahtar kilidi çevirdi. ") + bolts, 4);
    } else ui.toast(_t("Anahtar kilidi çevirdi."));
    return true;
  }

  _useKey() {
    this.keyUsed = true;
    run.removeItem(KEY_ID);
    this.setSolved();
  }

  // ───────────── ipucu, çözüm, kayıt ─────────────

  puzzleStep() {
    if (!this.chestOpen) return this.found.geo && this.found.alg ? 'dials' : 'sheets';
    return 'key';
  }

  puzzleThings() {
    const st = this.step();
    if (st === 'sheets') return [this.geoThing, this.algThing].filter((t) => t.enabled);
    if (st === 'dials') return [this.chestThing];
    if (st === 'key') return this.keyTaken ? [this.innerThing] : [this.keyThing];
    return [];
  }

  solveStep(ui) {
    switch (this.step()) {
      case 'sheets':
        for (const id of ['geo', 'alg']) {
          if (this.found[id]) continue;
          this._markSheet(id);
          run.addItem(SHEETS[id].item, SHEETS[id].paper, 'scroll', this.rid);
        }
        this._showSheets(ui, ['geo', 'alg']);
        break;
      case 'dials':
        this.dials = [...ANSWER];
        this._showDials();
        if (ui.inFocus()) ui.unfocus();
        this._openChest(true);
        ui.toast(_t("Geometri 5, Cebir 7: sandık açıldı."), 3.5);
        break;
      case 'key':
        if (!this.keyTaken) this._markKeyTaken();
        this._useKey();
        ui.toast(_t("Anahtar iç kapının kilidini çevirdi."), 3.5);
        break;
      default: break;
    }
  }

  saveExtra() {
    return { found: Object.keys(this.found).filter((k) => this.found[k]), dials: [...this.dials], open: this.chestOpen, key: this.keyTaken, used: this.keyUsed };
  }

  loadExtra(d) {
    for (const id of d.found || []) if (SHEETS[id]) this._markSheet(id);
    if (Array.isArray(d.dials)) this.dials = d.dials.map((n) => (Number(n) || 0) % 10);
    this._showDials();
    this.keyTaken = !!d.key;
    if (d.open) this._openChest(false);
    if (this.keyTaken) this._markKeyTaken();
    this.keyUsed = !!d.used;
  }
}
