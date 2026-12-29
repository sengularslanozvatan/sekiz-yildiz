// Bir bilim kadınının odası. Tripo'nun kesit odası (iki duvar ve zemin) arka köşeye oturtulur;
// eksik duvarlar, tavan ve ön duvar kodla, odanın kendi dokusuyla tamamlanır.
//
// Oda ekseni: avludan girilen kapının eşiği orijinde, oda -Z yönünde uzanır (z: -D..0), x: -W/2..W/2.
// Odanın kilitli bir iç kapısı vardır; düzenek çözülüp kayıtların hepsi okununca açılır, ardındaki
// nişte mühür durur. Alt sınıflar (src/rooms/*.js) bulmacayı kurar: buildPuzzle, use, step, solveStep...

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Thing } from '../core/thing.js';
import { V2 } from '../core/nav.js';
import { sfx } from '../core/sfx.js';
import { t as _t } from '../i18n.js';

export const W = 5.4;
export const D = 5.2;
export const STEP = 0.12;          // köşe modelinin zemini oda zemininden bu kadar yüksekte (seki)
export const DOOR_HALF = 0.62;
export const DOOR_H = 2.47;

export class Room extends THREE.Group {
  /**
   * world: World; index: 0..7; data: game.json'daki oda; spec: rooms.json'daki ölçüler; style: duvar/zemin/ışık ayarları
   */
  constructor(world, index, data, spec, style) {
    super();
    this.world = world;
    this.index = index;
    this.data = data;
    this.rid = data.id;            // (Object3D.id değiştirilemez; oda kimliği rid)
    this.spec = spec;
    this.style = style;
    this.flip = !!style.flip;
    this.ceiling = 3.3 - spec.floor + STEP - 0.03;
    this.innerOpen = false;
    this.read = [];
    this.solved = false;
    this.sealTaken = false;
    this.visited = false;
    this.records = [];
    this.occluders = [];       // ışını kesen duvarlar
    this.wallHoles = {};       // back/left/right: [{x, y, w, h}] (duvar ekseninde)
    this.lights = [];          // ışık tanımları: {p (oda ekseni), color, intensity, distance, glow}
    this.onChange = null;
    this.name = 'Room_' + this.rid;
  }

  // ───────────── geometri yardımcıları ─────────────

  ix() { return this.spec.size[0] - this.spec.wall_x; }
  iz() { return this.spec.size[2] - this.spec.wall_z; }

  /** Köşe modelinin kapladığı dikdörtgen (oda ekseninde): [x0, z0, x1, z1]. */
  cornerRect() {
    if (this.flip) return [W / 2 - this.iz(), -D, W / 2, -D + this.ix()];
    return [-W / 2, -D, -W / 2 + this.ix(), -D + this.iz()];
  }

  /** Köşe modelinin ekseninden oda eksenine dönüşüm. */
  cornerMatrix() {
    const { wall_x: wx, wall_z: wz, floor } = this.spec;
    const fy = STEP - floor;
    const m = new THREE.Matrix4();
    if (this.flip) m.makeRotationY(-Math.PI / 2).setPosition(W / 2 + wz, fy, -D - wx);
    else m.makeTranslation(-W / 2 - wx, fy, -D - wz);
    return m;
  }

  /** Köşe modeli ekseninden (ölçüm tablolarındaki x, y, z) oda eksenine. */
  cp(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.cornerMatrix()); }

  /** Oda eksenindeki bir noktanın dünya XZ'si. */
  flat(v) { const w = v.clone().applyMatrix4(this.matrixWorld); return new V2(w.x, w.z); }

  worldPt(v) { return v.clone().applyMatrix4(this.matrixWorld); }

  /** Oda eksenine paralel bir kutuyu yürüme engeli yapar. */
  block(x0, z0, x1, z1, wall = false) {
    const c = this.flat(new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2));
    return this.world.nav.addBox(c, new V2(Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2), -this.rotation.y, this.index, wall);
  }

  /** Köşe modelinin eksenindeki bir kutuyu (ölçüm tablosundan) engel yapar. */
  blockC(x0, z0, x1, z1) {
    const a = this.cp(x0, 0, z0), b = this.cp(x1, 0, z1);
    return this.block(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z));
  }

  /** Daire biçimli engel (oda ekseninde merkez). */
  blockCircle(x, z, r) {
    return this.world.nav.addCircle(this.flat(new THREE.Vector3(x, 0, z)), r, this.index);
  }

  /** Bir nesneyi odaya ekler. at: oda ekseninde konum; yawDeg: yatay açı. */
  put(obj, at = null, yawDeg = 0) {
    this.add(obj);
    if (at) obj.position.copy(at);
    obj.rotation.y = THREE.MathUtils.degToRad(yawDeg);
    return obj;
  }

  /** Dokunulabilir nesne. size: [x, y, z] seçim kutusu, at: oda ekseninde merkez. */
  thing(key, title, size, at, verb = _t("İncele")) {
    const t = new Thing(key, title, size, verb);
    t.area = this.index;
    t.position.copy(at);
    this.add(t);
    this.world.things.push(t);
    return t;
  }

  /** Işık tanımı (oda ekseninde). Gerçek ışıklar dünya ışık takımından atanır. */
  light(p, color, intensity, distance = 7) {
    const L = { p, color: new THREE.Color(color), intensity, distance, room: this, base: intensity };
    this.lights.push(L);
    return L;
  }

  // ───────────── kurulum ─────────────

  build() {
    this.prepare();
    if (!this.spec.door) this._autoHole();
    this.updateMatrixWorld(true);
    this._buildShell();
    this._buildCorner();
    this._buildCloset();
    this._buildLights();
    this.buildPuzzle();
    (this.data.records || []).forEach((_, i) => this._placeRecord(i));
  }

  _wallMat() {
    const [tex, tile] = this.style.wall;
    return K.mat(tex, tile, this.style.wallTint ?? 0xffffff);
  }

  /** p0'dan p1'e (oda ekseninde XZ) uzanan duvar. */
  _wall(p0, p1, holes = [], top = -1, material = null, u0 = 0) {
    const h = top < 0 ? this.ceiling : top;
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const m = K.mesh(K.wall(len, h, holes, u0), material || this._wallMat());
    K.placeWall(m, p0, p1);
    this.add(m);
    this.occluders.push(m);
    return m;
  }

  _buildShell() {
    const cr = this.cornerRect();
    const hw = W / 2, t = this.world.WALL_T;
    const [ftex, ftile] = this.style.floor;
    this.add(K.mesh(K.plane(K.rectPoly(-hw, -D, hw, 0)), K.mat(ftex, ftile, this.style.floorTint ?? 0xffffff)));
    // tavan: tahta ve kirişler
    this.add(K.mesh(K.plane(K.rectPoly(-hw - 0.05, -D - 0.05, hw + 0.05, 0.05), false, this.ceiling), K.mat('wood_dark', 2, 0xcccccc)));
    const beamMat = K.mat('wood_dark', 2, 0xf2e6d9);
    for (let x = -hw + 0.55; x < hw; x += 1.1) {
      const b = K.mesh(K.box(0.2, 0.22, D + 0.1), beamMat);
      b.position.set(x, this.ceiling - 0.1, -D / 2);
      this.add(b);
    }
    const H = this.wallHoles;
    if (this.flip) {
      this._wall([-hw, -D], [cr[0], -D], H.back || []);
      this._wall([hw, cr[3]], [hw, 0], H.right || []);
      this._wall([-hw, 0], [-hw, -D], H.left || []);
      this._pilaster(new THREE.Vector3(cr[0], 0, -D), true);
      this._pilaster(new THREE.Vector3(hw, 0, cr[3]), false);
    } else {
      this._wall([cr[2], -D], [hw, -D], H.back || []);
      this._wall([-hw, 0], [-hw, cr[3]], H.left || []);
      this._wall([hw, -D], [hw, 0], H.right || []);
      this._pilaster(new THREE.Vector3(cr[2], 0, -D), true);
      this._pilaster(new THREE.Vector3(-hw, 0, cr[3]), false);
    }
    this._wall([hw, 0], [-hw, 0], [{ x: hw - DOOR_HALF, y: 0, w: DOOR_HALF * 2, h: DOOR_H }]);
    this._bands();
    // yürüme engelleri: dört duvar (kapı boşluğu açık). İç kapının önünde duvar yoktur:
    // ışın ve görüş nişe ulaşır, yalnızca yürümeye engel bir kutu konur.
    const k = 0.4;
    const span = this.innerSpan();
    const g0 = span.lo - 0.06, g1 = span.hi + 0.06;
    if (span.side === 'back') {
      this.block(-hw - k, -D - k, g0, -D, true);
      this.block(g1, -D - k, hw + k, -D, true);
      this.block(g0, -D - 0.3, g1, -D + 0.04);
    } else this.block(-hw - k, -D - k, hw + k, -D, true);
    if (span.side === 'left') {
      this.block(-hw - k, -D, -hw, g0, true);
      this.block(-hw - k, g1, -hw, t, true);
      this.block(-hw - 0.3, g0, -hw + 0.04, g1);
    } else this.block(-hw - k, -D, -hw, t, true);
    if (span.side === 'right') {
      this.block(hw, -D, hw + k, g0, true);
      this.block(hw, g1, hw + k, t, true);
      this.block(hw - 0.04, g0, hw + 0.3, g1);
    } else this.block(hw, -D, hw + k, t, true);
    this.block(-hw, 0, -DOOR_HALF, t, true);
    this.block(DOOR_HALF, 0, hw, t, true);
  }

  /** İç kapının oda eksenindeki yeri: hangi duvarda (back/left/right) ve hangi aralıkta. */
  innerSpan() {
    if (!this.spec.door) return this.spec.inner;   // kodla yapılan kapı: alt sınıf prepare() içinde verir
    let u0 = Infinity, u1 = -Infinity;
    for (const [u] of this.spec.door_line) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); }
    const { wall_x: wx, wall_z: wz } = this.spec;
    const back = this.spec.door_wall === 'back';
    const a = back ? this.cp(u0, 0, wz) : this.cp(wx, 0, u0);
    const b = back ? this.cp(u1, 0, wz) : this.cp(wx, 0, u1);
    if (Math.abs(a.z + D) < 0.05 && Math.abs(b.z + D) < 0.05) return { side: 'back', lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) };
    return { side: a.x < 0 ? 'left' : 'right', lo: Math.min(a.z, b.z), hi: Math.max(a.z, b.z) };
  }

  /** Duvar boyunca uzanan lambri ve süs şeritleri. */
  _bands() {
    const bands = this.style.bands || [];
    if (!bands.length) return;
    const cr = this.cornerRect(), hw = W / 2;
    // her parça: [başlangıç, bitiş, duvar adı]; duvar boşlukları (wallHoles) aynı başlangıçtan ölçülür
    const runs = this.flip
      ? [[[-hw, -D], [cr[0], -D], 'back'], [[hw, cr[3]], [hw, 0], 'right'], [[-hw, 0], [-hw, -D], 'left'], [[hw, 0], [DOOR_HALF, 0]], [[-DOOR_HALF, 0], [-hw, 0]]]
      : [[[cr[2], -D], [hw, -D], 'back'], [[-hw, 0], [-hw, cr[3]], 'left'], [[hw, -D], [hw, 0], 'right'], [[hw, 0], [DOOR_HALF, 0]], [[-DOOR_HALF, 0], [-hw, 0]]];
    for (const b of bands) {
      const material = K.mat(b.tex, b.tile ?? 2, b.tint ?? 0xffffff, b.vFit ? { vFit: true } : {});
      const y0 = b.y0 >= 0 ? b.y0 : this.ceiling + b.y0;
      const y1 = b.y1 > 0 ? b.y1 : this.ceiling + b.y1;
      const depth = b.depth ?? 0.025;
      for (const [p0, p1, side] of runs) {
        const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        if (len < 0.05) continue;
        const dir = [(p1[0] - p0[0]) / len, (p1[1] - p0[1]) / len];
        // şerit, duvardaki boşlukların (kapı, niş) önünden geçmez: parçalara bölünür
        let segs = [[0, len]];
        for (const h of (side && this.wallHoles[side]) || []) {
          if (h.y >= y1 || h.y + h.h <= y0) continue;
          segs = segs.flatMap(([a, c]) => [[a, Math.min(c, h.x)], [Math.max(a, h.x + h.w), c]]).filter(([a, c]) => c - a > 0.03);
        }
        for (const [a, c] of segs) {
          const q0 = [p0[0] + dir[0] * a, p0[1] + dir[1] * a], q1 = [p0[0] + dir[0] * c, p0[1] + dir[1] * c];
          const m = K.mesh(this._bandGeo(c - a, y1 - y0, !!b.vFit), material);
          K.placeWall(m, q0, q1, y0);
          const n = new THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
          m.position.addScaledVector(n, depth);
          this.add(m);
        }
      }
    }
  }

  _bandGeo(len, h, vFit) {
    const pos = [], uv = [], col = [];
    const pts = [[0, 0], [len, 0], [len, h], [0, h]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y] = pts[k];
      pos.push(x, y, 0);
      uv.push(x, vFit ? y / h : y);
      const s = Math.min(1, Math.max(0.7, 0.7 + 0.3 * y / Math.max(h, 0.01)));
      col.push(s, s, s);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }

  /** Kodla eklenen duvarla modelin duvarının birleştiği yeri örten ayak. */
  _pilaster(at, onBack) {
    const m = K.mesh(onBack ? K.box(0.26, this.ceiling, 0.14, true) : K.box(0.14, this.ceiling, 0.26, true), this._wallMat());
    m.position.copy(at).add(new THREE.Vector3(0, this.ceiling / 2, 0)).add(onBack ? new THREE.Vector3(0, 0, 0.03) : new THREE.Vector3(this.flip ? -0.03 : 0.03, 0, 0));
    this.add(m);
  }

  _buildCorner() {
    this.corner = new THREE.Group();
    this.corner.name = 'Corner';
    this.corner.applyMatrix4(this.cornerMatrix());
    this.add(this.corner);
    const src = this.world.assets.model('room_' + this.rid).clone(true);
    let body = null, door = null;
    src.traverse((o) => {
      if (!o.isMesh) return;
      const n = (o.name + ' ' + (o.parent ? o.parent.name : '')).toLowerCase();
      if (n.includes('door')) door = o; else if (!body) body = o;
    });
    this.corner.add(src);
    this.bodyMesh = body;
    if (this.spec.door) this._modelDoor(door);
    else this._codeDoor();
  }

  /** Modelden kesilmiş iç kapı: menteşesi kapı çizgisinin bir ucunda; kanat nişe doğru açılır. */
  _modelDoor(door) {
    let u0 = Infinity, u1 = -Infinity, top = 0, bottom = Infinity;
    for (const [u, y] of this.spec.door_line) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); top = Math.max(top, y); bottom = Math.min(bottom, y); }
    const back = this.spec.door_wall === 'back';
    const plane = back ? this.spec.wall_z : this.spec.wall_x;
    const hinge = back ? new THREE.Vector3(u0, 0, plane - 0.04) : new THREE.Vector3(plane - 0.04, 0, u0);
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.copy(hinge);
    this.corner.add(this.doorPivot);
    if (door) {
      door.removeFromParent();
      door.position.sub(hinge);
      this.doorPivot.add(door);
    }
    this._doorAxis = back ? 1 : -1;
    this.doorInfo = { back, u0, u1, top, bottom, plane };
    const mid = back ? new THREE.Vector3((u0 + u1) / 2, (bottom + top) / 2, plane + 0.15) : new THREE.Vector3(plane + 0.15, (bottom + top) / 2, (u0 + u1) / 2);
    const size = back ? [u1 - u0, top - bottom, 0.3] : [0.3, top - bottom, u1 - u0];
    this.innerThing = this.thing('inner_door', _t("İç kapı"), size, mid.applyMatrix4(this.cornerMatrix()), _t("Aç"));
    this.innerThing.rotation.copy(this.corner.rotation);
  }

  /**
   * Kodla yapılan iç kapı (modelinde kapı olmayan odalar): kodla örülen bir duvardaki boşluğa takılır.
   * spec.inner = {side: "left"|"right"|"back", lo, hi} (oda ekseninde, yan duvarlarda z aralığı).
   * Kapı ve niş, duvar çizgisine oturan bir çerçevede kurulur: çerçevenin x'i duvar boyunca, -z'si dışarı.
   */
  _codeDoor() {
    const s = this.spec.inner;
    const frame = new THREE.Group();
    let u0, u1;
    if (s.side === 'back') { frame.position.set(0, 0, -D); u0 = s.lo; u1 = s.hi; }
    else if (s.side === 'left') { frame.position.set(-W / 2, 0, 0); frame.rotation.y = Math.PI / 2; u0 = -s.hi; u1 = -s.lo; }
    else { frame.position.set(W / 2, 0, 0); frame.rotation.y = -Math.PI / 2; u0 = s.lo; u1 = s.hi; }
    this.add(frame);
    frame.updateMatrix();
    this.innerFrame = frame;
    const w = u1 - u0, h = DOOR_H - 0.2;
    const leaf = K.model('door', [w + 0.04, h + 0.04, 0.08]);
    leaf.position.set(w / 2, 0, 0);
    this.doorPivot = new THREE.Group();
    this.doorPivot.position.set(u0, 0, 0.05);
    this.doorPivot.add(leaf);
    frame.add(this.doorPivot);
    // pervaz: kapının iki yanı ve üstü
    const jamb = this._wallMat();
    for (const [x, sx] of [[u0 - 0.05, 0.1], [u1 + 0.05, 0.1]]) {
      const j = K.mesh(K.box(sx, h + 0.1, 0.16, true), jamb);
      j.position.set(x, (h + 0.1) / 2, 0.02);
      frame.add(j);
    }
    const lintel = K.mesh(K.box(w + 0.2, 0.1, 0.16, true), jamb);
    lintel.position.set((u0 + u1) / 2, h + 0.05, 0.02);
    frame.add(lintel);
    this._doorAxis = 1;
    this.doorInfo = { back: true, u0, u1, top: h, bottom: 0, plane: 0, frame };
    const mid = new THREE.Vector3((u0 + u1) / 2, h / 2, 0.15).applyMatrix4(frame.matrix);
    const size = s.side === 'back' ? [w, h, 0.3] : [0.3, h, w];
    this.innerThing = this.thing('inner_door', _t("İç kapı"), size, mid, _t("Aç"));
  }

  /** Kodla yapılan kapının duvardaki boşluğunu (duvar ekseninde) wallHoles'a ekler. */
  _autoHole() {
    const s = this.spec.inner;
    if (!s) return;
    const cr = this.cornerRect(), hw = W / 2, h = DOOR_H - 0.1;
    let a, b;
    if (s.side === 'back') { const o = this.flip ? -hw : cr[2]; a = s.lo - o; b = s.hi - o; }
    else if (s.side === 'left') { a = -s.hi; b = -s.lo; }
    else { const o = this.flip ? cr[3] : -D; a = s.lo - o; b = s.hi - o; }
    (this.wallHoles[s.side] ||= []).push({ x: a, y: 0, w: b - a, h });
  }

  /** Kapının ardındaki niş: koyu ahşap duvarlar, taş bir kaide ve mühür. */
  _buildCloset() {
    const info = this.doorInfo;
    const frame = info.frame || this.corner;
    const holder = new THREE.Group();
    holder.name = 'Closet';
    const dark = K.mat('wood_dark', 2, 0x8c807a);
    const stone = K.mat('stone_slab', 2, 0xb3ada3);
    // niş "u: kapı boyunca, d: duvardan geriye" ekseninde kurulur
    const back = info.back;
    const u0 = info.u0 - 0.3, u1 = info.u1 + 0.3;
    const top = info.top + 0.12;
    const bottom = info.frame ? 0 : this.spec.floor;
    const near = info.plane - 0.06, far = near - 1.25;
    const parts = [
      [[(u0 + u1) / 2, (bottom + top) / 2, far], [u1 - u0, top - bottom, 0.04], dark],
      [[u0, (bottom + top) / 2, (near + far) / 2], [0.04, top - bottom, near - far], dark],
      [[u1, (bottom + top) / 2, (near + far) / 2], [0.04, top - bottom, near - far], dark],
      [[(u0 + u1) / 2, top, (near + far) / 2], [u1 - u0, 0.04, near - far], dark],
      [[(u0 + u1) / 2, bottom - 0.02, (near + far) / 2], [u1 - u0, 0.04, near - far], stone],
    ];
    // köşe modelinde yan duvar: eksenler (d, y, u)
    for (const [c, sz, m] of parts) {
      const b = K.mesh(back ? K.box(...sz, true) : K.box(sz[2], sz[1], sz[0], true), m);
      b.position.set(...(back ? c : [c[2], c[1], c[0]]));
      holder.add(b);
    }
    const midU = (u0 + u1) / 2, pedD = far + 0.45;
    const pedAt = back ? new THREE.Vector3(midU, bottom + 0.45, pedD) : new THREE.Vector3(pedD, bottom + 0.45, midU);
    const ped = K.mesh(K.box(0.42, 0.9, 0.42, true), stone);
    ped.position.copy(pedAt);
    holder.add(ped);
    // Mühür kaidenin üstünde dik durur, simgesi kapıdan gelen oyuncuya dönük ve düz.
    this.sealNode = new THREE.Group();
    const medal = this.world.makeSeal(this.rid);
    medal.rotation.x = Math.PI / 2;                  // simge (diskin üst yüzü) +z'ye bakar, simgenin üstü yukarıda
    this.sealNode.add(medal);
    this.sealNode.position.copy(pedAt).add(new THREE.Vector3(0, 0.45 + 0.095, 0));
    this.sealNode.rotation.y = back ? 0 : Math.PI / 2;   // +z kapıya (odanın içine) dönsün
    holder.add(this.sealNode);
    frame.add(holder);
    frame.updateMatrix();
    const fm = frame.matrix;
    this.closetLight = this.light(pedAt.clone().add(new THREE.Vector3(0, 1.0, 0)).add(back ? new THREE.Vector3(0, 0, 0.35) : new THREE.Vector3(0.35, 0, 0)).applyMatrix4(fm), 0xffc780, 0, 2.4);
    this.closetLight.base = 1.4;
    const sealCenter = pedAt.clone().add(new THREE.Vector3(0, 0.5, 0)).applyMatrix4(fm);
    this.sealThing = this.thing('seal', this.data.seal || _t("Mühür"), [0.36, 0.3, 0.36], sealCenter, _t("Al"));
    this.sealThing.setEnabled(false);
    holder.visible = false;
    this.closet = holder;
  }

  _buildLights() {
    const lp = this.style.lamp || [0.6, -2.0];
    const lantern = K.model('lantern', [0, 0.62, 0]);
    lantern.position.set(lp[0], this.ceiling - 0.62 - 0.35, lp[1]);
    this.add(lantern);
    const chain = K.mesh(new THREE.BoxGeometry(0.02, 0.36, 0.02), K.colorMat(0x403320));
    chain.position.set(lp[0], this.ceiling - 0.18, lp[1]);
    this.add(chain);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), K.unlit(0xffbf66, null, { add: true, opacity: 0.9 }));
    glow.position.set(lp[0], this.ceiling - 0.73, lp[1]);
    this.add(glow);
    this.lamp = this.light(new THREE.Vector3(lp[0], this.ceiling - 0.75, lp[1]), this.style.lampColor ?? 0xffbd75, this.style.lampEnergy ?? 1.5, 8);
    const cr = this.cornerRect();
    this.fill = this.light(new THREE.Vector3((cr[0] + cr[2]) / 2, 2.3, (cr[1] + cr[3]) / 2 + 0.6), 0xffcc99, this.style.fillEnergy ?? 0.7, 6);
  }

  // ───────────── kayıtlar ─────────────

  /** Alt sınıflar her kaydın yerini verir: [konum (oda ekseni), yatay açı (derece)]. */
  recordSpot(i) { return [new THREE.Vector3(0, 0.9, -2 + i * 0.4), 0]; }

  _placeRecord(i) {
    const [at, yaw] = this.recordSpot(i);
    const t = this.thing('record', _t("Kayıt tomarı"), [0.36, 0.2, 0.3], at.clone().add(new THREE.Vector3(0, 0.05, 0)), _t("Oku"));
    t.data = { record: i };
    const scroll = K.model('scroll', [0.3, 0, 0]);
    scroll.position.y = -0.05;
    scroll.rotation.y = THREE.MathUtils.degToRad(yaw);
    t.add(scroll);
    this.records.push(t);
  }

  recordRead(i) { return this.read.includes(i); }

  markRead(i) {
    if (!this.read.includes(i)) { this.read.push(i); this.changed(); }
  }

  recordsLeft() { return (this.data.records || []).length - this.read.length; }

  changed() { if (this.onChange) this.onChange(this); }

  // ───────────── iç kapı ve mühür ─────────────

  /** Düzenek çözüldüğünde çağrılır. Kayıtlar tamamsa kapı açılır. */
  setSolved() {
    this.solved = true;
    this.changed();
    this.tryOpenInner();
  }

  tryOpenInner() {
    if (this.innerOpen || !this.solved || this.recordsLeft() > 0) return false;
    this.openInner(true);
    return true;
  }

  openInner(animate) {
    this.innerOpen = true;
    this.closet.visible = true;
    this.sealThing.setEnabled(!this.sealTaken);
    this.sealNode.visible = !this.sealTaken;
    this.innerThing.setEnabled(false);
    const target = THREE.MathUtils.degToRad(100) * this._doorAxis;
    if (animate) {
      sfx.play('door');
      this.world.tween(this.doorPivot.rotation, 'y', target, 1.6);
      this.world.tween(this.closetLight, 'intensity', 1.4, 1.2);
    } else {
      this.doorPivot.rotation.y = target;
      this.closetLight.intensity = 1.4;
    }
    this.changed();
  }

  takeSeal() {
    this.sealTaken = true;
    this.sealThing.setEnabled(false);
    this.sealNode.visible = false;
    this.changed();
  }

  // ───────────── alt sınıfların dolduracağı yerler ─────────────

  /** Duvarlar kurulmadan önce (duvar boşlukları, kodla yapılan kapının yeri gibi ayarlar için). */
  prepare() {}

  buildPuzzle() {}

  /** Bir nesneye dokunulduğunda (kayıt, iç kapı ve mühür dışındakiler). ui: ekran (kart, seçim, odak). */
  use(_t, _ui) {}

  /** Şu anki adımın adı (ipuçları bu adla seçilir). */
  step() {
    if (this.sealTaken) return 'done';
    if (this.innerOpen) return 'seal';
    if (this.solved) return 'records';
    return this.puzzleStep();
  }

  puzzleStep() { return ''; }

  /** Çözümü göster: şu anki adımı oyuncu yerine tamamlar. */
  solveStep(_ui) {}

  /** Şu anki adımla ilgili nesneler (ikinci ipucunda parlarlar). */
  stepThings() {
    const s = this.step();
    if (s === 'records') return this.records.filter((t) => !this.recordRead(t.data.record));
    if (s === 'seal') return [this.sealThing];
    return this.puzzleThings();
  }

  puzzleThings() { return []; }

  state() {
    return { read: [...this.read], solved: this.solved, open: this.innerOpen, seal: this.sealTaken, visited: this.visited, extra: this.saveExtra() };
  }

  restore(d) {
    this.read = [...(d.read || [])];
    this.solved = !!d.solved;
    this.sealTaken = !!d.seal;
    this.visited = !!d.visited;
    this.loadExtra(d.extra || {});
    if (d.open) this.openInner(false);
  }

  saveExtra() { return {}; }

  loadExtra(_d) {}

  /** Kare başına (canlandırmalar için). */
  tick(_dt, _t) {}
}
