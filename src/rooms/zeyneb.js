// Benî Evd'li Zeyneb · Hekim Odası
// "Uzan ki ilaç gözüne yayılsın": sedire uzanınca tavandan sarkan pirinç teller bir göz işareti çizer.
// İşareti dolaptaki dokuz kavanozdan birinde bul → kavanozdaki anahtarla iç kapıyı aç.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { Thing } from '../core/thing.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { t as _t } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ANSWER = [1, 1];            // işaret atlasında: satır (gözbebeği: yıldız), sütun (üç çizgi)
// dolaptaki dizilim: her hücrede atlas konumu [satır, sütun]; doğru kavanoz ortada değil
const LAYOUT = [
  [[0, 2], [2, 0], [1, 2]],
  [[2, 1], [0, 0], [1, 1]],
  [[1, 0], [2, 2], [0, 1]],
];
const GLAZES = [0x336b6b, 0x8c8061, 0x5c4d6b];
const GLOW = new THREE.Color(1.0, 0.75, 0.35);

export class Zeyneb extends Room {
  recordSpot(i) {
    if (i === 0) return [this.cp(0.36, 1.43, 1.05), 90];   // soldaki rafta
    if (i === 1) return [this.cp(1.62, 0.42, 1.22), 30];   // alçak sehpada
    return [this.cp(2.16, 0.3, 1.92), 0];                   // yerde, havanın yanında
  }

  buildPuzzle() {
    this.seen = false;
    this.keyFound = false;
    this.keyUsed = false;
    this.opened = [];               // açılan yanlış kavanozlar (hücre kimlikleri)
    this.jars = {};                 // hücre → {node, lid, thing}
    this.lying = false;
    this.blockC(0.3, 0.65, 0.95, 2.35);     // sedir (model)
    this.blockC(0.3, 2.38, 0.56, 2.62);     // testi
    this.blockC(2.2, 0.35, 2.95, 1.05);     // leğen
    this.blockC(2.5, 1.22, 2.92, 1.68);     // havan
    this.blockC(2.42, 2.02, 2.74, 2.33);    // lamba
    const trayC = this.cp(1.55, 0, 1.5);
    this.blockCircle(trayC.x, trayC.z, 0.28);
    // muayene sediri (sağ duvar boyunca, başucu arkada)
    this.put(K.model('couch', [0.82, 0.72, 2.0]), V(2.15, 0, -4.05), 0);
    this.put(K.blob(1.0, 0.45), V(2.15, 0.006, -4.05));
    this.block(1.72, -5.05, 2.58, -3.05);
    const couch = this.thing('couch', _t("Muayene sediri"), [0.9, 0.7, 2.0], V(2.15, 0.4, -4.05), _t("Uzan"));
    couch.reach = 2.4;
    this.eyePoint = V(2.15, 0.95, -4.62);                  // uzanınca gözün yeri (oda ekseni)
    this.lookDir = V(-0.18, 1.0, 0.52).normalize();        // işaretin tam görüldüğü bakış yönü
    this._buildWires();
    this._buildCabinet();
  }

  /**
   * Anamorfik işaret: her çizgi parçası, gözden çıkan ışınlar boyunca farklı uzaklıklara asılır.
   * Yalnızca sedirde uzanan birinin gözünden bakınca parçalar tek bir göz işaretine dönüşür.
   */
  _buildWires() {
    this.wires = this.put(new THREE.Group());
    this.wireMat = K.colorMat(0xc79442, { metal: 0.8 });
    this.wireMat.emissive = GLOW.clone();
    this.wireMat.emissiveIntensity = 0;
    const threadMat = K.colorMat(0xbfb8a6);
    const fwd = this.lookDir;
    // Çizim düzlemi, serbest bakan kameranın kendi sağı ve üstüyle hizalanır (kamera yana yatmaz,
    // ekranın üstü dünyanın yukarısından gelir). Böylece işaret, bakış tutunca dik ve düz görünür.
    let right = fwd.clone().cross(V(0, 1, 0));
    right = right.length() < 0.1 ? V(1, 0, 0) : right.normalize();
    const up = right.clone().cross(fwd).normalize();
    const strokes = [];
    // göz kapakları (iki yay), gözbebeği (sekiz kollu yıldız: dört çizgi), üstte üç çizgi
    const arcTop = [], arcBot = [];
    for (let k = 0; k < 9; k++) {
      const a = -1 + 2 * k / 8;
      arcTop.push([a * 0.42, 0.19 * (1 - a * a)]);
      arcBot.push([a * 0.42, -0.19 * (1 - a * a)]);
    }
    for (let k = 0; k < 8; k++) {
      strokes.push([arcTop[k], arcTop[k + 1]]);
      strokes.push([arcBot[k], arcBot[k + 1]]);
    }
    for (let k = 0; k < 4; k++) {
      const ang = k * Math.PI / 4;
      const d = [Math.cos(ang) * 0.085, Math.sin(ang) * 0.085];
      strokes.push([[-d[0], -d[1]], d]);
    }
    for (let k = 0; k < 3; k++) {
      const x = (k - 1) * 0.14;
      strokes.push([[x, 0.24], [x * 1.25, 0.37]]);
    }
    const rng = mulberry32(2131);
    const planeD = 1.0, ceil = this.ceiling;
    const eye = this.eyePoint;
    const onRay = (p2, t) => eye.clone().add(fwd.clone().multiplyScalar(planeD).addScaledVector(right, p2[0]).addScaledVector(up, p2[1]).multiplyScalar(t));
    const Y = V(0, 1, 0);
    for (const [a2, b2] of strokes) {
      let t = 0.8 + rng() * 0.8;
      // görüntü düzlemindeki noktayı t uzaklığına taşı (aynı ışın üzerinde)
      let pa = onRay(a2, t), pb = onRay(b2, t);
      if (pa.y > ceil - 0.12 || pb.y > ceil - 0.12) {
        t = (ceil - 0.15 - eye.y) / Math.max(fwd.y * planeD + 0.6, 0.2);
        pa = onRay(a2, t);
        pb = onRay(b2, t);
      }
      const mid = pa.clone().add(pb).multiplyScalar(0.5);
      const len = pa.distanceTo(pb);
      const wire = K.mesh(new THREE.CylinderGeometry(0.006 * t, 0.006 * t, len, 6, 1), this.wireMat);
      wire.position.copy(mid);
      wire.quaternion.setFromUnitVectors(Y, pb.clone().sub(pa).normalize());
      this.wires.add(wire);
      // tavana uzanan ince ip
      const h = Math.max(ceil - mid.y, 0.02);
      const thread = K.mesh(new THREE.CylinderGeometry(0.0025, 0.0025, h, 4, 1), threadMat);
      thread.position.set(mid.x, (ceil + mid.y) / 2, mid.z);
      this.wires.add(thread);
    }
  }

  _buildCabinet() {
    this.cabinet = this.put(new THREE.Group(), V(1.75, 0.82, -0.2), 180);
    const wood = K.mat('wood_warm', 1, 0xd9b899);
    const back = K.mesh(K.box(1.24, 1.24, 0.03, true), wood);
    back.position.set(0, 0.62, -0.16);
    this.cabinet.add(back);
    for (let k = 0; k < 4; k++) {
      const h = K.mesh(K.box(1.24, 0.03, 0.34), wood);
      h.position.set(0, k * 0.4 + 0.015, 0);
      this.cabinet.add(h);
      const v = K.mesh(K.box(0.03, 1.24, 0.34), wood);
      v.position.set(-0.6 + k * 0.4, 0.62, 0);
      this.cabinet.add(v);
    }
    this.block(1.1, -0.38, 2.4, 0.0);
    const marks = this.world.assets.image('jar_marks');
    const lidMat = K.colorMat(0x805c33);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cell = `${r}${c}`;
        const jar = new THREE.Group();
        jar.position.set((c - 1) * 0.4, (2 - r) * 0.4 + 0.03, 0.02);
        this.cabinet.add(jar);
        const profile = [[0, 0], [0.09, 0], [0.12, 0.08], [0.12, 0.2], [0.08, 0.27], [0.08, 0.3], [0, 0.3]];
        jar.add(K.mesh(K.lathe(profile, 20), K.colorMat(GLAZES[(r + c) % 3], { metal: 0.3 })));
        const lid = K.mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.05, 20), lidMat);
        lid.position.y = 0.32;
        jar.add(lid);
        // işaret: atlastan bir kare, kavanozun önünde (atlasın 0. satırı resmin üstündedir)
        const [mr, mc] = LAYOUT[r][c];
        const tex = marks.clone();
        tex.repeat.set(1 / 3, 1 / 3);
        tex.offset.set(mc / 3, (2 - mr) / 3);
        tex.needsUpdate = true;
        const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.19), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.05 }));
        mark.position.set(0, 0.15, 0.123);
        jar.add(mark);
        const t = new Thing('jar', _t("Kavanoz"), [0.26, 0.34, 0.26], _t("Aç"));
        t.position.y = 0.16;
        t.area = this.index;
        t.part = true;
        t.data = { cell, mark: [mr, mc] };
        jar.add(t);
        this.world.things.push(t);
        this.jars[cell] = { node: jar, lid, thing: t };
      }
    }
    const cab = this.thing('cabinet', _t("İlaç dolabı"), [1.24, 1.24, 0.4], V(1.75, 1.44, -0.22));
    cab.reach = 2.4;
    cab.stand = this.worldPt(V(1.75, 0, -1.4));
  }

  _isAnswer(mark) { return mark[0] === ANSWER[0] && mark[1] === ANSWER[1]; }

  _answerCell() {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (this._isAnswer(LAYOUT[r][c])) return `${r}${c}`;
    return '';
  }

  use(t, ui) {
    switch (t.key) {
      case 'couch': this._lieDown(ui); break;
      case 'cabinet': {
        if (this.keyFound) { ui.toast(_t("Dolaptaki anahtarı zaten aldın.")); return; }
        this.cabinet.updateMatrixWorld(true);
        const pos = this.cabinet.localToWorld(V(0, 0.66, 1.75));
        const look = this.cabinet.localToWorld(V(0, 0.62, 0));
        ui.focus({ pos, look, onTap: (part) => this._tapJar(part, ui) });
        ui.toast(_t("Doğru kavanoza dokun. Yanlış kavanoz 10 saniye götürür."), 3.0);
        break;
      }
      default: break;
    }
  }

  useInner(ui) {
    if (this.keyUsed) return false;
    if (run.hasItem('key_zeyneb')) {
      this.keyUsed = true;
      run.removeItem('key_zeyneb');
      sfx.play('unlock');
      ui.toast(_t("Anahtar kilidi çevirdi."));
      this.setSolved();
      if (this.recordsLeft() > 0) {
        const bolts = this.world.text('door_bolts').replace('%d', this.read.length).replace('%d', this.data.records.length);
        ui.toast(bolts, 3.5);
      }
      return true;
    }
    ui.toast(_t("İç kapı kilitli. Anahtarı bu odada bir yerde."));
    return true;
  }

  _lieDown(ui) {
    this.lying = true;
    this._ui = ui;                 // tick() içinde işaret görülünce bilgi penceresi için
    this.updateMatrixWorld(true);
    const eye = this.worldPt(this.eyePoint);
    const dir = V(0.1, 0.55, 1.0).normalize().transformDirection(this.matrixWorld);
    ui.focus({ pos: eye, look: eye.clone().add(dir), free: true, onExit: () => { this.lying = false; } });
    ui.toast(_t("Sedire uzandın. Etrafına bakmak için parmağını kaydır."), 3.5);
  }

  _glowWires(animate) {
    if (animate) this.world.tween(this.wireMat, 'emissiveIntensity', 0.9, 0.6);
    else this.wireMat.emissiveIntensity = 0.9;
  }

  tick() {
    if (!this.lying || this.seen) return;
    const cam = this.world.camera;
    const fwd = V(0, 0, -1).applyQuaternion(cam.quaternion);
    const want = this.lookDir.clone().transformDirection(this.matrixWorld);
    if (fwd.angleTo(want) < THREE.MathUtils.degToRad(8) && cam.position.distanceTo(this.worldPt(this.eyePoint)) < 0.2) {
      this.seen = true;
      sfx.play('found', 1.2);
      this._glowWires(true);
      this._ui?.info(_t("Teller birleşti"), _t("Uzandığın yerden bakınca tavandaki teller tek bir işarete dönüştü: bir göz. Gözbebeği sekiz kollu bir yıldız; gözün üstünde üç çizgi var."));
      this.changed();
    }
  }

  _tapJar(part, ui) {
    if (part.key !== 'jar') return;
    const cell = part.data.cell;
    if (this.opened.includes(cell) || this.keyFound) return;
    this._liftLid(cell, true);
    if (this._isAnswer(part.data.mark)) {
      this.keyFound = true;
      sfx.play('unlock', 1.3);
      ui.give('key_zeyneb', _t("Pirinç anahtar"), 'key', this.rid);
      ui.toast(_t("Kavanozun içinde pirinç bir anahtar var."), 3.0);
      ui.unfocus();
      this.changed();
    } else {
      this.opened.push(cell);
      ui.wrong(_t("Kavanozda kurumuş otlar var, anahtar yok"));
      this.changed();
    }
  }

  _liftLid(cell, animate) {
    const j = this.jars[cell];
    if (!j) return;
    // Kapak üst rafa girmesin diye az kalkar, yana kayar ve hafifçe eğilir (açık olduğu görünsün).
    const tw = this.world.tween.bind(this.world);
    if (animate) {
      tw(j.lid.position, 'y', 0.335, 0.2, () => {
        tw(j.lid.position, 'x', 0.09, 0.2);
        tw(j.lid.rotation, 'z', -0.25, 0.2);
      });
    } else {
      j.lid.position.set(0.09, 0.335, 0);
      j.lid.rotation.z = -0.25;
    }
  }

  // ───────────── ipucu ve çözüm ─────────────

  puzzleStep() {
    if (this.keyFound) return 'door';
    if (!this.seen) return 'look';
    return 'jar';
  }

  puzzleThings() {
    const st = this.step();
    const want = { look: 'couch', jar: 'cabinet', door: 'inner_door' }[st];
    return this.world.things.filter((t) => t.area === this.index && t.enabled && !t.part && t.key === want);
  }

  solveStep(ui) {
    switch (this.step()) {
      case 'look':
        this.seen = true;
        this._glowWires(false);
        ui.info(_t("Teller birleşti"), _t("Sedirde uzanan birinin gözünden teller bir göz çizer: gözbebeği sekiz kollu yıldız, üstünde üç çizgi."));
        break;
      case 'jar':
        this.keyFound = true;
        run.addItem('key_zeyneb', _t("Pirinç anahtar"), 'key', this.rid);
        this._liftLid(this._answerCell(), false);
        if (ui.inFocus()) ui.unfocus();
        ui.toast(_t("Anahtar, gözbebeği yıldız ve üstünde üç çizgi olan kavanozdaydı."), 3.5);
        break;
      case 'door':
        if (!run.hasItem('key_zeyneb')) run.addItem('key_zeyneb', _t("Pirinç anahtar"), 'key', this.rid);
        this.useInner(ui);
        break;
      default: break;
    }
    this.changed();
  }

  saveExtra() {
    return { seen: this.seen, key: this.keyFound, used: this.keyUsed, opened: [...this.opened] };
  }

  loadExtra(d) {
    this.seen = !!d.seen;
    this.keyFound = !!d.key;
    this.keyUsed = !!d.used;
    this.opened = [...(d.opened || [])];
    if (this.seen) this._glowWires(false);
    for (const cell of this.opened) this._liftLid(cell, false);
    if (this.keyFound) this._liftLid(this._answerCell(), false);
  }
}

/** Tohumlu, tekrarlanabilir rastgele sayı (tellerin uzaklıkları her açılışta aynı olsun). */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
