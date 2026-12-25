// Fâtıma el-Mecrîtiyye · Gözlem Odası (kaynaklara göre)
// Usturlabın üç parçasını bul (sandıkta, yazı masasının üstünde, gök küresinin dibinde) → masadaki
// kurulum çizimine bak → yakın çekimde parçaları gövdeye sırayla yerleştir: enlem levhası, örümcek,
// gözetleme cetveli → iç kapı açılır. Parçalar ve çizim Fâtıma hakkında yeni bilgi içermez.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { assets } from '../core/assets.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { el } from '../ui/dom.js';
import { t as _t } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// kurulum sırası: önce levha, sonra örümcek, en son gözetleme cetveli
const PARTS = [
  { id: 'mec_plate', title: _t("Enlem levhası") },
  { id: 'mec_rete', title: _t("Örümcek") },
  { id: 'mec_alidade', title: _t("Gözetleme cetveli") },
];
const R = 0.13;            // gövdenin yarıçapı
const RP = 0.097;          // levhanın ve örümceğin yarıçapı (gövdedeki derece halkasının içi)
const DESK_Y = 0.815;      // yazı masasındaki çalışma tahtasının üstü (oda ekseni)
const BOARD = [-2.4, -3.76, -1.9, -2.93];   // çalışma tahtası: x0, z0, x1, z1
const MATER_AT = V(-2.15, DESK_Y, -3.5);
const SLOTS = [V(-2.27, DESK_Y, -3.16), V(-2.03, DESK_Y, -3.16), V(-2.15, DESK_Y, -2.995)];   // tahtadaki boş yerler
const SEAT_Y = [0.016, 0.022, 0.03];   // gövdede oturdukları yükseklik
const INK = '#33210f', PAPER = '#efe0bd';

// ───────────── malzemeler ve tuval çizimleri ─────────────

/** Pirinç yüzey: doku diskin merkezine oturur (r: diskin yarıçapı). */
function brassFace(name, r, tint = 0xffe2b0) {
  const map = assets.tex(name).clone();
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(1 / (2 * r), 1 / (2 * r));
  map.offset.set(0.5, 0.5);
  map.needsUpdate = true;
  return new THREE.MeshPhongMaterial({ map, color: tint, shininess: 60, specular: 0x6b5a30 });
}

/** Örümcek: yıldız göstergeli, delikli pirinç ağ (saydam zeminde). */
function drawRete(g, w) {
  const c = w / 2, s = c * 0.98;
  const DARK = '#5c3c10', GOLD = '#e0b860';
  g.clearRect(0, 0, w, w);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // her çizgi önce koyu kenarıyla, sonra pirinç rengiyle çizilir
  const twice = (t, path) => {
    for (const [col, k] of [[DARK, 6], [GOLD, 0]]) { g.lineWidth = t + k; g.strokeStyle = col; g.beginPath(); path(); g.stroke(); }
  };
  const ring = (cx, cy, r, t) => twice(t, () => g.arc(cx, cy, r, 0, Math.PI * 2));
  const bar = (x0, y0, x1, y1, t) => twice(t, () => { g.moveTo(x0, y0); g.lineTo(x1, y1); });
  // dış halka, tutucu çubuklar, ekliptik halkası ve ekvator halkası
  ring(c, c, s - 14, 22);
  bar(c, c - s + 14, c, c + s - 14, 14);
  bar(c - s + 14, c, c + s - 14, c, 14);
  ring(c, c - s * 0.25, s * 0.6, 18);
  ring(c, c, s * 0.42, 6);
  // yıldız göstergeleri: halkalardan boşluğa uzanan alev biçimli dilcikler
  const pointers = [
    [0.35, 0.86, -0.5], [1.0, 0.86, 0.5], [1.75, 0.86, -0.45], [2.45, 0.86, 0.5], [3.1, 0.86, -0.5],
    [3.75, 0.86, 0.45], [4.4, 0.86, -0.5], [5.05, 0.86, 0.5], [5.7, 0.86, -0.45],
  ];
  for (const [a, r0, bend] of pointers) {
    const bx = c + Math.sin(a) * s * r0, by = c - Math.cos(a) * s * r0;
    const ia = a + bend;   // içe ve biraz yana doğru
    const tx = bx - Math.sin(ia) * s * 0.26, ty = by + Math.cos(ia) * s * 0.26;
    const px = -(ty - by) / (s * 0.26) * 11, py = (tx - bx) / (s * 0.26) * 11;
    const mx = (bx + tx) / 2, my = (by + ty) / 2;
    for (const [col, k] of [[DARK, 1.35], [GOLD, 1]]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(bx + px * k, by + py * k);
      g.quadraticCurveTo(mx + px * 1.2 * k, my + py * 1.2 * k, tx, ty);
      g.quadraticCurveTo(mx - px * 0.4 * k, my - py * 0.4 * k, bx - px * k, by - py * k);
      g.closePath();
      g.fill();
    }
    g.fillStyle = DARK;
    g.beginPath(); g.arc(tx, ty, 6, 0, Math.PI * 2); g.fill();
  }
  // alttaki süs kıvrımları
  for (const sx of [-1, 1]) ring(c + sx * s * 0.28, c + s * 0.6, s * 0.17, 10);
  // göbek
  g.fillStyle = DARK; g.beginPath(); g.arc(c, c, 26, 0, Math.PI * 2); g.fill();
  g.fillStyle = GOLD; g.beginPath(); g.arc(c, c, 21, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a1006'; g.beginPath(); g.arc(c, c, 8, 0, Math.PI * 2); g.fill();
}

/** Kurulum çizimi: parçalar gövdenin üstünde, açılmış (patlatılmış) görünüşte. */
function drawAssembly(g, w, h) {
  g.fillStyle = PAPER;
  g.fillRect(0, 0, w, h);
  const gr = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.75);
  gr.addColorStop(0, 'rgba(255,250,235,0)');
  gr.addColorStop(1, 'rgba(150,105,50,0.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = INK; g.fillStyle = INK;
  g.textBaseline = 'middle';
  g.font = '700 30px "El Messiri", serif';
  g.textAlign = 'center';
  g.fillText(_t("KURULUM ÇİZİMİ"), w / 2, 36);
  g.fillRect(w * 0.28, 58, w * 0.44, 2);
  const cx = w * 0.3, rx = w * 0.22, ry = rx * 0.32;
  const lv = [h - 70, h - 150, h - 225, h - 300];   // gövde, levha, örümcek, cetvel
  // eksen çizgisi
  g.setLineDash([8, 8]); g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx, lv[3] - 30); g.lineTo(cx, lv[0]); g.stroke();
  g.setLineDash([]);
  // gövde: kalın kenarlı tas ve tepesinde tutamak
  g.lineWidth = 4;
  g.beginPath(); g.ellipse(cx, lv[0], rx, ry, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(cx, lv[0] + 16, rx, ry, 0, 0, Math.PI); g.stroke();
  g.beginPath(); g.moveTo(cx - rx, lv[0]); g.lineTo(cx - rx, lv[0] + 16); g.moveTo(cx + rx, lv[0]); g.lineTo(cx + rx, lv[0] + 16); g.stroke();
  g.lineWidth = 2;
  g.beginPath(); g.ellipse(cx, lv[0], rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4;
  g.beginPath(); g.arc(cx - rx - 14, lv[0] - 6, 10, 0, Math.PI * 2); g.stroke();
  // levha: düz disk, üstünde eğriler
  g.lineWidth = 3;
  g.beginPath(); g.ellipse(cx, lv[1], rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.5;
  for (const k of [0.25, 0.45, 0.62]) { g.beginPath(); g.ellipse(cx, lv[1] - ry * 0.2, rx * 0.78 * k, ry * 0.7 * k, 0, 0, Math.PI * 2); g.stroke(); }
  // örümcek: delikli halka ve dilcikler
  g.lineWidth = 3;
  g.beginPath(); g.ellipse(cx, lv[2], rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.ellipse(cx, lv[2] - ry * 0.25, rx * 0.47, ry * 0.47, 0, 0, Math.PI * 2); g.stroke();
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + 0.3, x = cx + Math.cos(a) * rx * 0.62, y = lv[2] + Math.sin(a) * ry * 0.62;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + 2) * 16, y + Math.sin(a + 2) * 6); g.stroke();
  }
  // cetvel: uzun ince çubuk, iki ucunda nişangâh
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(cx - rx * 0.85, lv[3] + 8); g.lineTo(cx + rx * 0.85, lv[3] - 8); g.lineTo(cx + rx * 0.85, lv[3] - 2); g.lineTo(cx - rx * 0.85, lv[3] + 14); g.closePath(); g.stroke();
  for (const sx of [-0.55, 0.55]) { const x = cx + rx * sx, y = lv[3] + 3 - sx * 10; g.strokeRect(x - 5, y - 18, 10, 16); }
  // aşağı oklar
  g.lineWidth = 2.5;
  for (const y of [lv[3] + 26, lv[2] + 22, lv[1] + 22]) {
    const x = cx + rx + 22;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 36); g.moveTo(x - 7, y + 27); g.lineTo(x, y + 36); g.lineTo(x + 7, y + 27); g.stroke();
  }
  // adlar
  g.font = '700 24px "El Messiri", serif';
  g.textAlign = 'left';
  const lx = cx + rx + 44;
  g.fillText(_t("gözetleme cetveli"), lx, lv[3]);
  g.fillText(_t("örümcek"), lx, lv[2]);
  g.fillText(_t("enlem levhası"), lx, lv[1]);
  g.fillText(_t("gövde"), lx, lv[0]);
}

export class Mecritiyye extends Room {
  prepare() {
    this.spec = { ...this.spec, inner: { side: 'right', lo: -3.5, hi: -2.24 } };
  }

  recordSpot(i) {
    if (i === 0) return [V(-1.2, 0.625, -4.93), 0];      // pencerenin önündeki alçak masada
    if (i === 1) return [this.cp(0.78, 0.99, 2.45), 0];   // yazı masasında (sandığın üstünde dururken sandığı açmayı engelliyordu)
    return [V(2.33, 0.76, -0.95), 90];                    // sağdaki masada
  }

  buildPuzzle() {
    this.taken = new Set();
    this.placed = 0;
    this.busy = false;
    // köşe modelindeki eşyalar: yürüme engelleri
    this.blockC(0.6, 1.4, 1.22, 2.76);       // yazı masası
    this.blockC(0.5, 2.8, 1.02, 3.27);       // sandık
    this.blockC(1.28, 0.42, 2.42, 0.88);     // pencere önündeki alçak masa
    this.blockC(0.42, 0.45, 0.75, 0.85);     // sol arka şamdan
    this.blockC(2.58, 0.45, 3.02, 0.85);     // sağ arka şamdan
    const g = this.cp(2.3, 0, 2.02);
    this.blockCircle(g.x, g.z, 0.46);          // gök küresi
    // gök küresi ve raf: bakılabilir
    const globe = this.thing('globe', _t("Gök küresi"), [0.8, 1.2, 0.8], V(g.x, 0.8, g.z));
    globe.reach = 2.4;
    const rack = this.thing('rack', _t("Usturlap rafı"), [0.25, 1.3, 1.7], V(-2.62, 1.95, -3.75));
    rack.reach = 2.6;
    // sağdaki masa (kayıt tomarı için)
    this.put(K.model('table', [1.0, 0.75, 0.6]), V(2.33, 0, -0.95), -90);
    this.put(K.blob(0.6, 0.4), V(2.33, 0.006, -0.95));
    this.block(1.98, -1.5, 2.7, -0.4);
    this._buildMater();
    this._buildParts();
    this._buildDrawing();
  }

  // ───────────── masadaki gövde ve kurulum ─────────────

  _buildMater() {
    // masanın dağınık yüzüne konmuş çalışma tahtası: gövde ve parçalar bunun üstünde durur
    const [x0, z0, x1, z1] = BOARD;
    const board = K.mesh(K.box(x1 - x0, 0.025, z1 - z0), K.mat('wood_warm', 0.8, 0xd9b48c));
    board.position.set((x0 + x1) / 2, DESK_Y - 0.0125, (z0 + z1) / 2);
    this.add(board);
    const edge = K.mat('wood_dark', 1, 0xc0a080);
    for (const [cx, cz, sx, sz] of [[(x0 + x1) / 2, z0, x1 - x0 + 0.02, 0.02], [(x0 + x1) / 2, z1, x1 - x0 + 0.02, 0.02], [x0, (z0 + z1) / 2, 0.02, z1 - z0], [x1, (z0 + z1) / 2, 0.02, z1 - z0]]) {
      const m = K.mesh(K.box(sx, 0.032, sz), edge);
      m.position.set(cx, DESK_Y - 0.01, cz);
      this.add(m);
    }
    const root = this.put(new THREE.Group(), MATER_AT.clone());
    this.materRoot = root;
    const brass = K.colorMat(0xb08a42, { metal: 0.8 });
    const flat = (m) => { m.rotation.x = -Math.PI / 2; return m; };
    const base = flat(K.mesh(K.ring(0, R, 0.012, 64), brassFace('astro_ring', R)));
    base.position.y = 0.006;
    root.add(base);
    const rim = flat(K.mesh(K.ring(R - 0.011, R + 0.002, 0.028, 64), brass));
    rim.position.y = 0.014;
    root.add(rim);
    // tutamak (kürsü) ve halkası: duvara doğru
    const throne = flat(K.mesh(K.ring(0, 0.03, 0.012, 20), brass));
    throne.position.set(-R - 0.012, 0.01, 0);
    root.add(throne);
    const shackle = K.mesh(K.ring(0.014, 0.021, 0.006, 20), brass);
    shackle.rotation.y = Math.PI / 2;
    shackle.position.set(-R - 0.048, 0.022, 0);
    root.add(shackle);
    const hole = flat(K.mesh(K.ring(0, 0.006, 0.002, 12), K.colorMat(0x140c04)));
    hole.position.y = 0.0125;
    root.add(hole);
    root.add(K.blob(R + 0.04, 0.35));
    const t = this.thing('mater', _t("Usturlap gövdesi"), [0.36, 0.12, 0.36], MATER_AT.clone().add(V(0, 0.04, 0)), _t("Kur"));
    t.reach = 2.2;
    t.stand = this.worldPt(V(-1.45, 0, -3.4));
    this.materThing = t;
  }

  /** Parça ağları: [0] levha, [1] örümcek, [2] cetvel. Hepsi masaya yatık durur. */
  _partMesh(k) {
    const n = new THREE.Group();
    const flat = (m) => { m.rotation.x = -Math.PI / 2; return m; };
    if (k === 0) {
      n.add(flat(K.mesh(K.ring(0.005, RP, 0.005, 64), brassFace('astro_plate', RP))));
      const tab = K.mesh(K.box(0.012, 0.005, 0.012), K.colorMat(0xb08a42, { metal: 0.8 }));
      tab.position.set(-RP - 0.004, 0, 0);
      n.add(tab);
    } else if (k === 1) {
      if (!this._reteMat) {
        const tex = K.canvasTex(512, 512, (g, w) => drawRete(g, w));
        this._reteMat = new THREE.MeshPhongMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, shininess: 70, specular: 0x6b5a30, color: 0xffe2b0 });
      }
      const m = flat(new THREE.Mesh(new THREE.CircleGeometry(RP, 64), this._reteMat));
      m.position.y = 0.003;
      n.add(m);
    } else {
      const brass = K.colorMat(0xa88040, { metal: 0.8 });
      const L = 0.125, wdt = 0.013;
      const s = new THREE.Shape();
      s.moveTo(-L, 0); s.lineTo(-L + 0.03, -wdt); s.lineTo(L - 0.03, -wdt); s.lineTo(L, 0); s.lineTo(L - 0.03, wdt); s.lineTo(-L + 0.03, wdt); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false });
      n.add(flat(new THREE.Mesh(geo, brass)));
      for (const x of [-0.06, 0.06]) {
        const vane = K.mesh(K.box(0.004, 0.026, 0.022), brass);
        vane.position.set(x, 0.016, 0);
        n.add(vane);
      }
      const pin = K.mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 12), brass);
      pin.position.y = 0.006;
      n.add(pin);
    }
    return n;
  }

  _buildParts() {
    this.worldNodes = {};
    this.worldThings = {};
    this.deskNodes = [];
    this.deskThings = [];
    // sandık (modelde): içinde enlem levhası
    const chest = this.thing('chest', _t("Sandık"), [0.5, 0.5, 0.45], V(-2.28, 0.42, -2.55), _t("Aç"));
    chest.reach = 2.2;
    chest.stand = this.worldPt(V(-1.5, 0, -2.4));
    this.chestThing = chest;
    // yazı masasının üstünde, gövde ile çizimin arasında: gözetleme cetveli (yerde karanlıkta seçilmiyordu)
    const al = this._partMesh(2);
    al.scale.setScalar(1.15);
    const alAt = V(-2.05, DESK_Y + 0.012, -3.72);
    this.put(al, alAt, 90);
    this.worldNodes.mec_alidade = al;
    const tAl = this.thing('piece', PARTS[2].title, [0.18, 0.1, 0.26], alAt.clone().add(V(0, 0.03, 0)), _t("Al"));
    tAl.data = { id: 'mec_alidade' };
    tAl.reach = 2.4;
    this.worldThings.mec_alidade = tAl;
    // gök küresinin dibinde, halının üstünde: örümcek
    const g = this.cp(2.3, 0, 2.02);
    const rete = this._partMesh(1);
    rete.scale.setScalar(1.15);
    const ra = V(g.x + 0.24, 0.152, g.z - 0.4);
    this.put(rete, ra, -20);
    this.worldNodes.mec_rete = rete;
    const tRe = this.thing('piece', PARTS[1].title, [0.26, 0.1, 0.26], ra.clone().add(V(0, 0.03, 0)), _t("Al"));
    tRe.data = { id: 'mec_rete' };
    tRe.reach = 2.4;
    this.worldThings.mec_rete = tRe;
    // masadaki kopyalar: yakın çekimde boş yerde durur, yerleşince gövdeye oturur
    PARTS.forEach((p, k) => {
      const node = this._partMesh(k);
      node.position.copy(SLOTS[k]);
      node.rotation.y = k === 2 ? 0.2 : 0;
      node.visible = false;
      this.add(node);
      this.deskNodes.push(node);
      const t = this.thing('apart', p.title, k === 2 ? [0.27, 0.07, 0.08] : [0.2, 0.06, 0.2], SLOTS[k].clone().add(V(0, 0.02, 0)), _t("Yerleştir"));
      t.part = true;
      t.data = { k };
      t.setEnabled(false);
      this.deskThings.push(t);
    });
  }

  _buildDrawing() {
    const tex = K.canvasTex(512, 512, drawAssembly);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), K.unlit(0xe6d9bd, tex));
    paper.material.transparent = false;
    paper.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - 0.12);
    paper.position.set(-2.12, 0.756, -3.965);
    this.add(paper);
    const t = this.thing('drawing', _t("Kurulum çizimi"), [0.24, 0.06, 0.22], V(-2.12, 0.775, -3.965));
    t.reach = 2.2;
    t.stand = this.worldPt(V(-1.45, 0, -3.8));
    this.drawingThing = t;
  }

  // ───────────── etkileşim ─────────────

  use(t, ui) {
    switch (t.key) {
      case 'chest':
        if (this.taken.has('mec_plate') || this.placed > 0) ui.toast(_t("Sandık boş."));
        else {
          this._take('mec_plate');
          ui.give('mec_plate', PARTS[0].title, 'ring', this.rid);
          ui.toast(_t("Sandığın içinde, keçeye sarılı bir pirinç levha vardı: enlem levhası."), 3.5);
        }
        break;
      case 'piece': {
        const id = t.data.id;
        this._take(id);
        ui.give(id, PARTS.find((p) => p.id === id).title, 'ring', this.rid);
        break;
      }
      case 'drawing': this._showDrawing(ui); break;
      case 'mater': this._openMater(ui); break;
      case 'globe': ui.toast(_t("Pirinç halkalı bir gök küresi.")); break;
      case 'rack': ui.toast(_t("Duvardaki rafta pirinç diskler ve aletler asılı. Hiçbiri yarım değil."), 3); break;
      default: break;
    }
  }

  _take(id) {
    this.taken.add(id);
    if (this.worldNodes[id]) this.worldNodes[id].visible = false;
    if (this.worldThings[id]) this.worldThings[id].setEnabled(false);
    this.changed();
  }

  _showDrawing(ui) {
    const v = el('div', 'card');
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    drawAssembly(c.getContext('2d'), c.width, c.height);
    c.style.cssText = 'display:block;width:min(100%,340px);height:auto;margin:0 auto 10px;border-radius:12px;box-shadow:0 2px 10px #0006';
    v.appendChild(c);
    v.appendChild(el('div', 'paper', _t("Parçalar gövdenin üstünde, gövdeye inecekleri sırayla çizilmiş. Oklar aşağıyı gösteriyor.")));
    ui.info(_t("Kurulum çizimi"), v);
  }

  /** Bir parça yerleştirilmeyi bekliyor mu (alınmış ama gövdeye konmamış)? */
  _loose(k) { return k >= this.placed && run.hasItem(PARTS[k].id); }

  _openMater(ui) {
    if (this.solved) { ui.toast(_t("Usturlap tamamlandı.")); return; }
    let any = false;
    PARTS.forEach((_, k) => {
      const loose = this._loose(k);
      if (loose) any = true;
      if (k >= this.placed) {
        this.deskNodes[k].visible = loose;
        this.deskNodes[k].position.copy(SLOTS[k]);
        this.deskThings[k].setEnabled(loose);
      }
    });
    // dikey ekranda görüş dar: kamera biraz geri çekilir
    const look = V(-2.15, DESK_Y, -3.3);
    const back = V(0.55, 0.585, 0).multiplyScalar(this.world.camera.aspect < 1 ? 1.65 : 1);
    ui.focus({
      pos: this.worldPt(look.clone().add(back)),
      look: this.worldPt(look),
      onTap: (part) => this._tapPart(part, ui),
      onExit: () => this._hideLoose(),
    });
    if (!any) ui.toast(this.placed ? _t("Sıradaki parça sende değil. Odada ara.") : _t("Gövde boş. Parçaları odada bul, sonra buraya yerleştir."), 3.5);
    else ui.toast(_t("Bir parçaya dokununca gövdeye yerleştirilir."), 3);
  }

  _hideLoose() {
    PARTS.forEach((_, k) => {
      if (k < this.placed) return;
      this.deskNodes[k].visible = false;
      this.deskThings[k].setEnabled(false);
    });
  }

  _tapPart(part, ui) {
    if (part.key !== 'apart' || this.busy || this.solved) return;
    const k = part.data.k, node = this.deskNodes[k];
    const seat = MATER_AT.clone().add(V(0, SEAT_Y[k], 0));
    this.busy = true;
    const tw = this.world.tween.bind(this.world);
    if (k === this.placed) {
      // doğru parça: gövdeye iner ve oturur
      tw(node.position, 'y', seat.y + 0.08, 0.2, () => {
        tw(node.position, 'x', seat.x, 0.35);
        tw(node.position, 'z', seat.z, 0.35, () => {
          tw(node.position, 'y', seat.y, 0.2, () => {
            node.rotation.y = 0;
            sfx.play('clunk', 1.2);
            this.busy = false;
            this._place(k);
            if (this.solved) {
              sfx.play('ok');
              ui.toast(_t("Usturlap tamamlandı. İç kapının kilidinde bir şey tık etti."), 3.5);
              setTimeout(() => { if (ui.inFocus()) ui.unfocus(); }, 1400);
            } else ui.toast(_t("{title} yerine oturdu.", { title: PARTS[k].title }), 2.2);
          });
        });
      });
    } else {
      // yanlış sıra: parça gövdenin üstüne gelir, oturmaz ve geri döner
      const home = SLOTS[k].clone();
      tw(node.position, 'y', seat.y + 0.1, 0.2, () => {
        tw(node.position, 'x', seat.x, 0.3);
        tw(node.position, 'z', seat.z, 0.3, () => {
          sfx.play('clunk', 0.6);
          tw(node.position, 'x', home.x, 0.35);
          tw(node.position, 'z', home.z, 0.35, () => {
            tw(node.position, 'y', home.y, 0.15, () => { this.busy = false; });
          });
        });
      });
      ui.wrong(this.placed === 0 ? _t("Bu parça gövdeye ilk oturmaz") : _t("Bu parçanın sırası değil"));
    }
  }

  /** k. parça gövdeye oturdu (canlandırmasız durum değişikliği). */
  _place(k) {
    const node = this.deskNodes[k];
    node.visible = true;
    node.position.copy(MATER_AT).add(V(0, SEAT_Y[k], 0));
    node.rotation.y = k === 2 ? 0.7 : 0;
    this.deskThings[k].setEnabled(false);
    run.removeItem(PARTS[k].id);
    this.taken.add(PARTS[k].id);
    if (this.worldNodes[PARTS[k].id]) this.worldNodes[PARTS[k].id].visible = false;
    if (this.worldThings[PARTS[k].id]) this.worldThings[PARTS[k].id].setEnabled(false);
    this.placed = Math.max(this.placed, k + 1);
    if (this.placed >= PARTS.length) this.setSolved();
    else this.changed();
  }

  // ───────────── ipucu, çözüm, kayıt ─────────────

  _missing() { return PARTS.filter((p, k) => k >= this.placed && !this.taken.has(p.id)); }

  puzzleStep() {
    return this._missing().length ? 'parts' : 'assemble';
  }

  puzzleThings() {
    const st = this.step();
    if (st === 'parts') {
      return this._missing().map((p) => (p.id === 'mec_plate' ? this.chestThing : this.worldThings[p.id]));
    }
    if (st === 'assemble') return [this.materThing, this.drawingThing];
    return [];
  }

  solveStep(ui) {
    switch (this.step()) {
      case 'parts':
        for (const p of this._missing()) {
          this._take(p.id);
          run.addItem(p.id, p.title, 'ring', this.rid);
        }
        ui.toast(_t("Üç parça toplandı: enlem levhası, örümcek ve gözetleme cetveli."), 3.5);
        break;
      case 'assemble':
        if (ui.inFocus()) ui.unfocus();
        this.busy = false;
        for (let k = this.placed; k < PARTS.length; k++) {
          // süren canlandırmaları kes: parça doğrudan yerine oturur
          const seat = MATER_AT.clone().add(V(0, SEAT_Y[k], 0));
          for (const ax of ['x', 'y', 'z']) this.world.tween(this.deskNodes[k].position, ax, seat[ax], 0.01);
          this._place(k);
        }
        ui.toast(_t("Usturlap kuruldu: enlem levhası, örümcek, gözetleme cetveli."), 3.5);
        break;
      default: break;
    }
  }

  saveExtra() {
    return { taken: [...this.taken], placed: this.placed };
  }

  loadExtra(d) {
    for (const id of d.taken || []) if (PARTS.some((p) => p.id === id)) this._take(id);
    const n = Math.min(PARTS.length, Math.max(0, Number(d.placed) || 0));
    const wasSolved = this.solved;
    for (let k = 0; k < n; k++) {
      const node = this.deskNodes[k];
      node.visible = true;
      node.position.copy(MATER_AT).add(V(0, SEAT_Y[k], 0));
      node.rotation.y = k === 2 ? 0.7 : 0;
      this.deskThings[k].setEnabled(false);
    }
    this.placed = n;
    this.solved = wasSolved || n >= PARTS.length;
  }
}
