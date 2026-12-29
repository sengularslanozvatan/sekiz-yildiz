// Meryem el-İcliyye · Usturlap Atölyesi
// Dev usturlabın ortası boş: sol duvardaki üç enlem levhasından ustanın çalıştığı şehrin (Halep) levhasını tak →
// üç halkadaki delikleri en üstteki işaretin hizasına getir → lambanın ışığı geçer, ön duvarda küçük bir güneş belirir.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { t as _t } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const PLATES = [['plate_halep', _t("HALEP 36°")], ['plate_bagdat', _t("BAĞDAT 33°")], ['plate_kurtuba', _t("KURTUBA 38°")]];
const RING_R = [[0.33, 0.44], [0.22, 0.33], [0.1, 0.22]];   // dış, orta, iç
const START = [6, 1, 2];                                    // sekizde bir tur cinsinden başlangıç
const ASTRO = V(-1.45, 1.33, -3.0);                         // halkaların merkezi (oda ekseni)

export class Meryem extends Room {
  recordSpot(i) {
    if (i === 0) return [this.cp(1.25, 0.97, 2.42), 0];    // masada, aletlerin önünde
    if (i === 1) return [this.cp(0.78, 0.72, 1.86), 0];   // küpün kapağının üstünde
    return [this.cp(2.4, 0.94, 2.8), 0];                   // masanın öbür ucunda, pirinç aletten uzakta
  }

  buildPuzzle() {
    this.plateIn = false;
    this.pos = [...START];
    this.goal = START.map((p) => -p * TAU / 8);   // halkaların dönüş hedefleri (canlandırma için)
    this.aligned = false;
    this.platesTaken = [];
    this.rings = [];
    this.plateNodes = {};
    // köşedeki eşyalar: yürüme engelleri
    this.blockC(0.75, 0.55, 1.3, 1.1);      // ocak
    this.blockC(1.45, 0.35, 2.4, 1.35);     // gök küresi
    this.blockC(0.55, 1.7, 1.0, 2.15);      // tabure
    this.blockC(0.3, 2.25, 2.6, 3.0);       // tezgâh
    // dev usturlap: ayak ve boş halka (Tripo), içine kodla halkalar
    this.put(K.model('astro', [0, 2.0, 0]), V(-1.45, 0, -3.0));
    this.put(K.blob(0.6, 0.5), V(-1.45, 0.006, -3.0));
    this.put(this._rug('rug_blue', 1.5, 2.2), V(-1.45, 0.004, -2.6));
    this.blockCircle(-1.45, -3.0, 0.42);
    this.astro = this.put(new THREE.Group(), ASTRO.clone());
    const brass = this._centered('astro_ring', 0.9, 0xffebbf);
    this.plateNode = K.mesh(K.ring(0, 0.47, 0.012, 48), this._centered('astro_plate', 0.94, 0xf2d9a6));
    this.plateNode.position.z = -0.012;
    this.plateNode.visible = false;
    this.astro.add(this.plateNode);
    const holeMat = K.colorMat(0x050508);
    const rimMat = K.colorMat(0x805c24, { metal: 0.8 });
    const tickMat = K.colorMat(0x4d3314);
    for (let k = 0; k < 3; k++) {
      const holder = new THREE.Group();
      holder.position.z = 0.004 + k * 0.006;
      this.astro.add(holder);
      const [r0, r1] = RING_R[k];
      holder.add(K.mesh(K.ring(r0 + 0.005, r1 - 0.005, 0.01, 48), brass));
      // delik: halkanın üstünde koyu bir daire ve pirinç çerçeve
      const mid = (r0 + r1) / 2;
      const hole = K.mesh(K.ring(0, 0.03, 0.012, 20), holeMat);
      hole.position.set(0, mid, 0.004);
      holder.add(hole);
      const rim = K.mesh(K.ring(0.03, 0.04, 0.014, 20), rimMat);
      rim.position.set(0, mid, 0.004);
      holder.add(rim);
      // halkaya işaret çentikleri
      for (let n = 0; n < 8; n++) {
        const tick = K.mesh(K.box(0.008, 0.03, 0.004), tickMat);
        const a = n * TAU / 8;
        tick.position.set(Math.sin(a) * (r1 - 0.02), Math.cos(a) * (r1 - 0.02), 0.008);
        tick.rotation.z = -a;
        holder.add(tick);
      }
      holder.rotation.z = this.goal[k];
      holder.visible = false;
      this.rings.push(holder);
    }
    // halkalar tek bir parça olarak seçilir; hangi halkaya dokunulduğu yarıçaptan anlaşılır
    this.face = this.thing('rings', _t("Halkalar"), [0.9, 0.9, 0.05], ASTRO.clone().add(V(0, 0, 0.04)));
    this.face.part = true;
    // tepe işareti (hizalama yeri)
    const marker = K.mesh(K.box(0.03, 0.08, 0.02), K.colorMat(0xe6b34d, { metal: 0.8, glow: 0.4 }));
    marker.position.set(0, 0.5, 0.03);
    this.astro.add(marker);
    // arkada lamba, önde ışın ve ön duvara düşen güneş işareti
    this.put(K.mesh(K.lathe([[0, 0], [0.12, 0], [0.1, 0.25], [0.05, 0.32], [0, 0.34]], 20), K.colorMat(0xb3853d, { metal: 0.8 })), V(-1.45, 1.48, -3.45));
    this.put(K.mesh(K.box(0.06, 1.48, 0.06), K.mat('wood_dark', 2)), V(-1.45, 0.74, -3.45));
    this.lampLight = this.light(V(-1.45, 1.66, -3.42), 0xffcc80, 0.6, 1.4);
    // ışın deliklerden çıkar ve ön duvara doğru genişler
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.03, 2.95, 20, 1, true), K.unlit(0xffdb8c, null, { add: true, opacity: 0.11 }));
    this.put(this.beam, V(-1.45, 1.75, -1.5));
    this.beam.rotation.x = Math.PI / 2;   // put() yalnızca yatay açıyı ayarlar
    this.beam.visible = false;
    this.sunMat = K.unlit(0xffe6a6, this._sunTex(), { add: true, opacity: 0 });
    this.sun = this.put(new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), this.sunMat), V(-1.45, 1.78, -0.02), 180);
    const astroT = this.thing('astro', _t("Dev usturlap"), [1.0, 1.4, 0.4], V(-1.45, 1.3, -3.0));
    astroT.reach = 2.2;
    astroT.stand = this.worldPt(V(-1.45, 0, -1.85));
    // enlem levhaları (sol duvarda)
    const plateMat = this._centered('astro_plate', 0.4, 0xf2d9a6);
    PLATES.forEach(([pid, label], k) => {
      const n = new THREE.Group();
      n.add(K.mesh(K.ring(0, 0.2, 0.014, 32), plateMat));
      const l = K.label(label, 0.36, { size: 48, lineH: 0.045, color: '#2e1a08', maxLines: 1, pad: 4 });
      l.position.set(0, -0.05, 0.012);
      n.add(l);
      const at = V(-2.68, 1.55, -4.55 + k * 0.5);
      this.put(n, at, 90);
      const t = this.thing('plate', _t("Levha · {label}", { label: label }), [0.1, 0.42, 0.42], at, _t("Al"));
      t.data = { id: pid, label };
      this.plateNodes[pid] = [n, t];
    });
  }

  /** Pirinç yüz: doku halkanın merkezine oturur. */
  _centered(tex, tile, tint) {
    const base = K.mat(tex, tile, tint);
    const map = base.map.clone();
    map.offset.set(0.5, 0.5);
    map.needsUpdate = true;
    return new THREE.MeshPhongMaterial({ map, color: tint, vertexColors: true, shininess: 50, specular: 0x6b5533 });
  }

  /** Halı: doku halının tamamına bir kez oturur. */
  _rug(tex, w, d) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), K.mat(tex, 1, 0xffffff, { vertexColors: false }));
    m.rotation.x = -Math.PI / 2;
    return m;
  }

  /** Ön duvara düşen ışık: ortada parlak bir daire ve çevresinde ışınlar (yazı yok). */
  _sunTex() {
    return K.canvasTex(256, 256, (g, w, h) => {
      const cx = w / 2, cy = h / 2;
      const glow = g.createRadialGradient(cx, cy, 0, cx, cy, w / 2);
      glow.addColorStop(0, 'rgba(255,245,210,0.85)');
      glow.addColorStop(0.25, 'rgba(255,225,150,0.35)');
      glow.addColorStop(1, 'rgba(255,200,120,0)');
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(255,240,200,0.9)';
      g.lineCap = 'round';
      for (let k = 0; k < 12; k++) {
        const a = k * TAU / 12;
        const r0 = 40, r1 = k % 2 ? 82 : 104;
        g.lineWidth = k % 2 ? 5 : 8;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,250,225,1)';
      g.beginPath();
      g.arc(cx, cy, 30, 0, TAU);
      g.fill();
    });
  }

  use(t, ui) {
    switch (t.key) {
      case 'plate': {
        const pid = t.data.id;
        ui.give(pid, _t("Levha · {label}", { label: t.data.label }), 'ring', this.rid);
        this.plateNodes[pid][0].visible = false;
        t.setEnabled(false);
        this.platesTaken.push(pid);
        this.changed();
        break;
      }
      case 'astro':
        if (this.aligned) { ui.toast(_t("Halkalar hizada; lambanın ışığı ön duvara düşüyor.")); return; }
        if (!this.plateIn) { this._askPlate(ui); return; }
        this._openRings(ui);
        break;
      default: break;
    }
  }

  _askPlate(ui) {
    const have = run.itemsWith('plate_');
    if (!have.length) { ui.toast(_t("Usturlabın ortası boş. Ortaya bir enlem levhası takılmalı; levhalar sol duvarda."), 3.5); return; }
    ui.choose(_t("Enlem levhası"), _t("Usturlap levhaları belli bir enleme göre yapılırdı. Hangi levhayı takacaksın?"), have.map((it) => it.title), (i) => {
      if (i < 0) return;
      if (have[i].id === 'plate_halep') {
        run.removeItem('plate_halep');
        this._insertPlate();
        ui.toast(_t("Halep levhası yerine oturdu. Şimdi halkaları hizala."), 3);
        setTimeout(() => this._openRings(ui), 50);
      } else ui.wrong(_t("Bu levha başka bir şehrin enlemi için"));
    });
  }

  _insertPlate() {
    this.plateIn = true;
    this.plateNode.visible = true;
    for (const r of this.rings) r.visible = true;
    sfx.play('clunk', 1.1);
    this.changed();
  }

  _openRings(ui) {
    ui.focus({
      pos: this.worldPt(ASTRO.clone().add(V(0, 0, 1.2))),
      look: this.worldPt(ASTRO),
      onTap: (part, ndc) => this._tapRing(part, ndc, ui),
    });
    ui.toast(_t("Bir halkaya dokununca sekizde bir tur döner; yanındaki iç halka da onunla döner."), 4);
  }

  /** Dokunulan noktanın usturlap yüzündeki yarıçapı: hangi halka? (-1: hiçbiri) */
  ringAt(ndc) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.world.camera);
    this.astro.updateMatrixWorld(true);
    const n = V(0, 0, 1).transformDirection(this.astro.matrixWorld);
    const c = this.astro.getWorldPosition(V(0, 0, 0));
    const hit = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, c), V(0, 0, 0));
    if (!hit) return -1;
    const local = this.astro.worldToLocal(hit);
    const r = Math.hypot(local.x, local.y);
    return RING_R.findIndex(([r0, r1]) => r >= r0 - 0.01 && r <= r1 + 0.01);
  }

  /** Bir halkanın üstündeki nokta (dünya ekseninde); sınamalar için. */
  ringPoint(k) {
    const mid = (RING_R[k][0] + RING_R[k][1]) / 2;
    this.astro.updateMatrixWorld(true);
    return this.astro.localToWorld(V(mid * 0.7071, -mid * 0.7071, 0.02));
  }

  _tapRing(part, ndc, ui) {
    if (part.key !== 'rings' || this.aligned) return;
    const k = this.ringAt(ndc);
    if (k < 0) return;
    for (const j of [k, k + 1]) {
      if (j >= 3) continue;
      this.pos[j] = (this.pos[j] + 1) % 8;
      this.goal[j] -= TAU / 8;
      const holder = this.rings[j];
      this.world.tween(holder.rotation, 'z', this.goal[j], 0.2, () => {
        this.goal[j] = -this.pos[j] * TAU / 8;
        holder.rotation.z = this.goal[j];
      });
    }
    sfx.play('tap', 1.3);
    this.changed();
    if (this.pos.every((p) => p === 0)) {
      ui.unfocus();
      this._align(true, ui);
    }
  }

  _align(animate, ui = null) {
    this.aligned = true;
    this.beam.visible = true;
    this.lampLight.intensity = 1.3;
    if (animate) {
      sfx.play('found', 1.0);
      this.world.tween(this.sunMat, 'opacity', 1, 1.6);
      if (ui) ui.info(_t("Işık geçti"), _t("Üç delik hizalandı. Lambanın ışığı halkalardan geçip ön duvara düştü; duvarda küçük bir güneş beliriyor."));
      this.setSolved();
    } else this.sunMat.opacity = 1;
    this.changed();
  }

  puzzleStep() { return this.plateIn ? 'rings' : 'plate'; }

  puzzleThings() {
    const st = this.step();
    return this.world.things.filter((t) => t.area === this.index && t.enabled && (
      t.key === 'astro' || (st === 'plate' && t.key === 'plate' && t.data.id === 'plate_halep')));
  }

  solveStep(ui) {
    if (this.step() === 'plate') {
      run.removeItem('plate_halep');
      const [n, t] = this.plateNodes.plate_halep;
      n.visible = false;
      t.setEnabled(false);
      if (!this.platesTaken.includes('plate_halep')) this.platesTaken.push('plate_halep');
      this._insertPlate();
      ui.toast(_t("El-İcliyye Halep'te çalıştı: Halep levhası takıldı."));
    } else if (this.step() === 'rings') {
      this._setRings([0, 0, 0]);
      if (ui.inFocus()) ui.unfocus();
      this._align(true, ui);
    }
  }

  _setRings(p) {
    this.pos = [...p];
    this.goal = this.pos.map((v) => -v * TAU / 8);
    this.rings.forEach((r, k) => {
      this.world.tween(r.rotation, 'z', this.goal[k], 0.001);   // yarım kalan dönüşü durdur
      r.rotation.z = this.goal[k];
    });
  }

  saveExtra() {
    return { plate: this.plateIn, pos: [...this.pos], aligned: this.aligned, taken: [...this.platesTaken] };
  }

  loadExtra(d) {
    for (const pid of d.taken || []) {
      if (!this.plateNodes[pid]) continue;
      this.plateNodes[pid][0].visible = false;
      this.plateNodes[pid][1].setEnabled(false);
      if (!this.platesTaken.includes(pid)) this.platesTaken.push(pid);
    }
    if (d.plate) this._insertPlate();
    if (Array.isArray(d.pos) && d.pos.length === 3) this._setRings(d.pos.map((v) => ((v | 0) % 8 + 8) % 8));
    if (d.aligned) this._align(false);
  }
}
