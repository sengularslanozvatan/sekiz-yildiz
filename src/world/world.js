// Oyunun dünyası: sekizgen avlu, sekiz oda, şadırvan ve çevresindeki sekiz köşeli yıldız (mühür yuvaları).
// Avlunun her kenarında bir oda kapısı vardır; k = 0 kuzey, saat yönünde artar.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { assets } from '../core/assets.js';
import { Nav, V2, Xform2, RADIUS } from '../core/nav.js';
import { Player, EYE } from '../core/player.js';
import { Thing } from '../core/thing.js';
import { sfx } from '../core/sfx.js';
import { W, D, DOOR_HALF, DOOR_H, STEP } from './room.js';
import { ROOM_CLASSES, STYLES } from '../rooms/index.js';
import ROOM_SPECS from '../data/rooms.json';
import { t as _t } from '../i18n.js';

const R = 7.0;            // avlunun merkezinden duvara uzaklık
const COURT_H = 4.8;
const PORTICO = 1.2;      // revak derinliği
const RIG = 6;            // aynı anda yanan noktasal ışık sayısı (telefonda hız için sabit)

export class World {
  constructor(renderer, data) {
    this.renderer = renderer;
    this.data = data;
    this.assets = assets;
    this.WALL_T = 0.55;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.05, 90);
    this.nav = new Nav();
    this.things = [];
    this.rooms = [];
    this.doors = [];
    this.area = -1;
    this.onRoomEntered = null;
    this.lightSpecs = [];       // avlu fenerleri (dünya ekseninde)
    this.occluders = [];        // ışını kesen duvarlar
    this._tweens = [];
    this._time = 0;
    this.slots = [];            // yıldızdaki ad yuvaları
  }

  text(key, fallback = '') { return (this.data.texts || {})[key] ?? fallback; }

  // ───────────── yerleşim ─────────────

  /** k kenarının dışa bakan birim vektörü (XZ). */
  outward(k) { const a = k * Math.PI / 4; return new V2(Math.sin(a), -Math.cos(a)); }

  /** k kenarında, merkezden dist uzaklıktaki çerçeveyi bir nesneye uygular: yerel -Z dışarı bakar. */
  sideXform(obj, k, dist) {
    const o = this.outward(k);
    obj.rotation.set(0, -k * Math.PI / 4, 0);
    obj.position.set(o.x * dist, obj.position.y, o.y * dist);
    return obj;
  }

  floorAt(p) {
    const a = this.nav.areaAt(p);
    if (a >= 0 && a < this.rooms.length) {
      const room = this.rooms[a];
      const l = new THREE.Vector3(p.x, 0, p.y).applyMatrix4(room.inverseWorld);
      const cr = room.cornerRect();
      if (l.x > cr[0] - 0.02 && l.x < cr[2] + 0.02 && l.z > cr[1] - 0.02 && l.z < cr[3] + 0.02) return STEP;
    }
    return 0;
  }

  // ───────────── kurulum ─────────────

  build() {
    this._buildEnvironment();
    this.court = new THREE.Group();
    this.court.name = 'Court';
    this.scene.add(this.court);
    this._buildCourt();
    this.data.rooms.forEach((rd, i) => {
      const Cls = ROOM_CLASSES[rd.id];
      const room = new Cls(this, i, rd, ROOM_SPECS[rd.id], STYLES[rd.id] || {});
      const t = new THREE.Object3D();
      this.sideXform(t, i, R + this.WALL_T);
      room.position.copy(t.position);
      room.rotation.copy(t.rotation);
      this.scene.add(room);
      room.updateMatrixWorld(true);
      room.inverseWorld = room.matrixWorld.clone().invert();
      room.build();
      room.visible = false;
      this.rooms.push(room);
      this._buildRoomDoor(i);
    });
    this.rooms.forEach((room, i) => {
      this.nav.addArea(i, Xform2.fromObject(room), { x: -W / 2, y: -D, w: W, h: D + this.WALL_T + 0.02 });
    });
    this.nav.addArea(-1, new Xform2(new V2(1, 0), new V2(0, 1), new V2(0, 0)), { x: -R - 0.2, y: -R - 0.2, w: 2 * R + 0.4, h: 2 * R + 0.4 });
    this.player = new Player(this.nav, this.camera);
    this.player.floorAt = (p) => this.floorAt(p);
    this.nav.openArea(-1);
    this._buildLightRig();
  }

  _buildEnvironment() {
    const s = this.scene;
    s.background = new THREE.Color(0x0b1024);
    s.fog = new THREE.FogExp2(0x101528, 0.018);
    this.hemi = new THREE.HemisphereLight(0x8a93c8, 0x3a2c22, 1.1);
    s.add(this.hemi);
    this.moon = new THREE.DirectionalLight(0xa8bcff, 0.9);
    this.moon.position.set(-6, 12, 7);
    s.add(this.moon);
    // gece göğü: üstte koyu lacivert bir kubbe ve yıldızlar
    const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, map: K.canvasTex(8, 256, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#060a1c'); gr.addColorStop(0.75, '#141c3c'); gr.addColorStop(1, '#2a2c48');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }) }));
    s.add(dome);
    const n = 700, pos = new Float32Array(n * 3);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < n; i++) {
      const az = rnd() * Math.PI * 2, el = Math.asin(0.12 + rnd() * 0.88);
      pos.set([Math.cos(el) * Math.sin(az) * 65, Math.sin(el) * 65, Math.cos(el) * Math.cos(az) * 65], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
    s.add(this.stars);
  }

  _buildCourt() {
    const side = 2 * R * Math.tan(Math.PI / 8);
    const rv = R / Math.cos(Math.PI / 8);
    const poly = [];
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; poly.push([Math.sin(a) * (rv + 0.05), -Math.cos(a) * (rv + 0.05)]); }
    const floor = K.mesh(K.plane(poly), K.mat('floor_court', 1.9));
    this.court.add(floor);
    const wallMat = K.mat('wall_court', 3);
    const corniceMat = K.mat('wall_court', 3, 0xd9d1c7);
    for (let k = 0; k < 8; k++) {
      const o = this.outward(k), dir = new V2(-o.y, o.x);
      const p0 = o.mul(R).sub(dir.mul(side / 2)), p1 = o.mul(R).add(dir.mul(side / 2));
      const holes = [{ x: side / 2 - DOOR_HALF, y: 0, w: DOOR_HALF * 2, h: DOOR_H }];
      // duvar avluya (içe) bakar
      const m = K.mesh(K.wall(side, COURT_H, holes, k * side), wallMat);
      K.placeWall(m, [p0.x, p0.y], [p1.x, p1.y]);
      this.court.add(m);
      this.occluders.push(m);
      const cornice = K.mesh(K.box(side + 0.6, 0.3, 0.7, true), corniceMat);
      this.sideXform(cornice, k, R + 0.2);
      cornice.position.y = COURT_H + 0.15;
      this.court.add(cornice);
      const portal = K.model('portal', [0, DOOR_H / 0.75, 0.62]);
      this.sideXform(portal, k, R - 0.06);
      portal.position.y = -0.135;
      this.court.add(portal);
      this.nav.addBox(o.mul(R - 0.25).sub(dir.mul(1.15)), new V2(0.28, 0.32), k * Math.PI / 4, -1);
      this.nav.addBox(o.mul(R - 0.25).add(dir.mul(1.15)), new V2(0.28, 0.32), k * Math.PI / 4, -1);
      this._doorSign(k);
      const seg = side / 2 - DOOR_HALF;
      for (const sgn of [-1, 1]) this.nav.addBox(o.mul(R + 0.3).add(dir.mul(sgn * (DOOR_HALF + seg / 2))), new V2(seg / 2, 0.3), k * Math.PI / 4, -1, true);
    }
    this._buildPortico(rv);
    this._buildFountain();
    this._buildTrees(rv);
  }

  /** Revak: köşelerde sütunlar, üstte kirişler, duvara uzanan ahşap saçak ve her kapının önünde bir fener. */
  _buildPortico(rv) {
    const rc = rv - PORTICO / Math.cos(Math.PI / 8);
    const beamMat = K.mat('wood_dark', 2, 0xffebd9);
    const soffitMat = K.mat('wood_dark', 2, 0xb3a89e);
    const roofMat = K.mat('wood_dark', 2, 0x8c7366);
    const colH = 3.7;
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + Math.PI / 8;
      const p = new V2(Math.sin(a) * rc, -Math.cos(a) * rc);
      pts.push(p);
      const col = K.model('column', [0, colH, 0]);
      col.position.set(p.x, 0, p.y);
      this.court.add(col);
      this.nav.addCircle(p, 0.2, -1);
    }
    for (let k = 0; k < 8; k++) {
      const a = pts[(k + 7) % 8], b = pts[k];
      const mid = a.add(b).mul(0.5), len = a.dist(b);
      const beam = K.mesh(K.box(len + 0.3, 0.32, 0.26, true), beamMat);
      this.sideXform(beam, k, mid.len());
      beam.position.y = colH + 0.16;
      this.court.add(beam);
      const soffit = K.mesh(K.box(len + 0.2, 0.08, PORTICO + 0.1, true), soffitMat);
      this.sideXform(soffit, k, mid.len() + PORTICO / 2);
      soffit.position.y = colH + 0.36;
      this.court.add(soffit);
      const roof = K.mesh(K.box(len + 0.4, 0.06, PORTICO + 0.6, true), roofMat);
      this.sideXform(roof, k, mid.len() + PORTICO / 2 + 0.1);
      roof.position.y = colH + 0.62;
      roof.rotateX(THREE.MathUtils.degToRad(-14));
      this.court.add(roof);
      const lantern = K.model('lantern', [0, 0.7, 0]);
      const at = mid.mul(0.995);
      lantern.position.set(at.x, colH - 1.0, at.y);   // levhanın yazısını örtmesin diye biraz aşağıda
      this.court.add(lantern);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), K.unlit(0xffb866, null, { add: true, opacity: 0.85 }));
      glow.position.set(at.x, colH - 0.75, at.y);
      this.court.add(glow);
      this.lightSpecs.push({ p: new THREE.Vector3(at.x, colH - 0.7, at.y), color: new THREE.Color(0xffb36b), intensity: 1.05, base: 1.05, distance: 5.5, court: true, phase: k * 1.7 });
    }
  }

  _buildFountain() {
    const f = K.model('fountain', [2.3, 0, 0]);
    this.court.add(f);
    const bb = new THREE.Box3().setFromObject(f);
    this.nav.addCircle(new V2(0, 0), 1.2, -1);
    this._water = [];
    for (const [r, y] of [[0.99, (bb.max.y) * 0.3], [0.32, bb.max.y * 0.86]]) {
      const t = assets.tex('floor_marble').clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(0.6, 0.6);
      t.needsUpdate = true;
      const m = new THREE.MeshPhongMaterial({ color: 0x2a4d61, map: t, transparent: true, opacity: 0.82, shininess: 90, specular: 0x8899aa });
      const w = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m);
      w.rotation.x = -Math.PI / 2;
      w.position.y = y;
      this.court.add(w);
      this._water.push(t);
    }
    this._buildStar();
  }

  /** Şadırvanın çevresinde, yere işlenmiş sekiz köşeli yıldız ve her köşede bir ad yuvası. */
  _buildStar() {
    const r0 = 2.05;
    const ring = new THREE.Group();
    ring.name = 'Star';
    this.court.add(ring);
    // yıldız: iç içe iki kare (sekiz köşe); yere çok yakın, ince pirinç çizgiler
    const brass = new THREE.MeshPhongMaterial({ color: 0x9a7430, shininess: 60, specular: 0x665533 });
    const starPts = [];
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      const rr = i % 2 === 0 ? r0 + 0.55 : r0 - 0.05;
      starPts.push(new THREE.Vector2(Math.sin(a) * rr, -Math.cos(a) * rr));
    }
    const shape = new THREE.Shape(starPts);
    const inner = new THREE.Path();
    inner.absarc(0, 0, r0 - 0.15, 0, Math.PI * 2, true);
    shape.holes.push(inner);
    const sg = new THREE.ShapeGeometry(shape, 24);
    sg.rotateX(Math.PI / 2);
    this.starMat = new THREE.MeshPhongMaterial({ color: 0x6b5126, shininess: 50, specular: 0x554422, emissive: 0x000000 });
    const star = new THREE.Mesh(sg, this.starMat);
    star.position.y = 0.012;
    ring.add(star);
    const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(starPts.map((p) => new THREE.Vector3(p.x, 0.016, p.y))), new THREE.LineBasicMaterial({ color: 0xc89a4a }));
    ring.add(edge);
    // her köşede bir yuva: pirinç halka ve altında bir ad levhası
    const names = this.data.rooms.map((r) => r.name);
    const order = this.data.slot_order || [3, 0, 5, 1, 6, 2, 7, 4];
    for (let n = 0; n < 8; n++) {
      const a = n * Math.PI / 4;
      const p = new V2(Math.sin(a) * (r0 + 0.32), -Math.cos(a) * (r0 + 0.32));
      const slot = new THREE.Group();
      slot.position.set(p.x, 0.02, p.y);
      slot.rotation.y = -a;
      ring.add(slot);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.03, 32), brass);
      disc.position.y = 0.01;
      slot.add(disc);
      const owner = this.data.rooms[order[n]].id;
      const l = K.label(names[order[n]], 0.95, { size: 46, lineH: 0.13, color: '#fbe9c2', outline: '#1a0e04', maxLines: 2 });
      l.rotation.x = -Math.PI / 2;
      l.rotation.z = Math.PI;
      l.position.set(0, 0.03, 0.42);
      slot.add(l);
      const t = new Thing('slot', names[order[n]], [0.7, 0.12, 0.7], _t("Mührü bas"));
      t.position.set(0, 0.06, 0.2);
      t.data = { slot: n, owner };
      t.reach = 2.6;
      slot.add(t);
      this.things.push(t);
      this.slots.push({ node: slot, owner, seal: null, thing: t });
    }
    this.nav.addCircle(new V2(0, 0), 1.25, -1);
  }

  _buildTrees(rv) {
    for (const k of [1, 3, 5, 7]) {
      const a = k * Math.PI / 4;
      const p = new V2(Math.sin(a), -Math.cos(a)).mul(rv - PORTICO / Math.cos(Math.PI / 8) - 0.9);
      const tree = K.model('tree', [0, 2.1, 0]);
      tree.position.set(p.x, 0, p.y);
      tree.rotation.y = a;
      this.court.add(tree);
      const b = K.blob(0.7, 0.5);
      b.position.set(p.x, 0.006, p.y);
      this.court.add(b);
      this.nav.addCircle(p, 0.42, -1);
    }
  }

  /** Kapı üstündeki ahşap levha: odanın adı; mühür alınınca yeşile döner. */
  _doorSign(k) {
    const rd = this.data.rooms[k];
    const holder = new THREE.Group();
    this.sideXform(holder, k, R - 0.36);
    holder.position.y = 3.62;
    this.court.add(holder);
    const board = K.mesh(K.box(2.3, 0.46, 0.06, true), K.mat('wood_dark', 2, 0xffe6cc));
    holder.add(board);
    const l = K.label(rd.title, 2.2, { size: 64, lineH: 0.25, color: '#fad68c', outline: '#1f0f05', maxLines: 1 });
    l.position.z = 0.035;
    holder.add(l);
    holder.userData.label = l;
    holder.name = 'Sign_' + rd.id;
    holder.rotation.y += 0;
    this.doorSigns = this.doorSigns || [];
    this.doorSigns[k] = holder;
  }

  _buildRoomDoor(i) {
    const room = this.rooms[i];
    const hingeX = room.flip ? DOOR_HALF : -DOOR_HALF;
    // kanat avluya bağlı: oda gizliyken de görünür
    const pivot = new THREE.Group();
    this.court.add(pivot);
    pivot.position.copy(new THREE.Vector3(hingeX, 0, 0.05).applyMatrix4(room.matrixWorld));
    pivot.rotation.y = room.rotation.y;
    const leaf = K.model('door', [DOOR_HALF * 2 + 0.1, DOOR_H + 0.08, 0.09]);
    leaf.position.x = -hingeX;
    pivot.add(leaf);
    // kapı geçidi: yan yüzler, üst ve eşik avluya aittir
    const passage = new THREE.Group();
    passage.position.copy(room.position);
    passage.rotation.copy(room.rotation);
    this.court.add(passage);
    const jamb = K.mat('wall_court', 3, 0xd9d1c7);
    const h = DOOR_HALF, t = this.WALL_T;
    for (const [p0, p1] of [[[-h, t], [-h, 0]], [[h, 0], [h, t]]]) {
      const m = K.mesh(K.wall(t, DOOR_H, [], 0, false), jamb);
      K.placeWall(m, p0, p1);
      passage.add(m);
    }
    const lintel = K.mesh(K.box(h * 2, 0.05, t), jamb);
    lintel.position.set(0, DOOR_H + 0.025, t / 2);
    passage.add(lintel);
    passage.add(K.mesh(K.plane(K.rectPoly(-h, -0.02, h, t + 0.02), true, 0.004), K.mat('stone_slab', 2)));
    const o = this.outward(i);
    const solid = this.nav.addBox(o.mul(R + t / 2), new V2(DOOR_HALF + 0.05, t / 2), i * Math.PI / 4, -1, true);
    const center = new THREE.Vector3(0, 1.2, t + 0.1).applyMatrix4(room.matrixWorld);
    const th = new Thing('room_door', room.data.title, [1.3, 2.4, 0.4], _t("Aç"));
    th.position.copy(center);
    th.rotation.y = room.rotation.y;
    th.reach = 2.6;
    th.data = { room: i };
    th.stand = new THREE.Vector3(0, 0, t + 1.2).applyMatrix4(room.matrixWorld);
    this.scene.add(th);
    this.things.push(th);
    this.doors.push({ pivot, open: false, solid, thing: th, sign: this.doorSigns[i] });
  }

  openRoomDoor(i, animate = true) {
    const d = this.doors[i];
    if (d.open) return;
    d.open = true;
    const room = this.rooms[i];
    room.visible = true;
    this.nav.setOn(d.solid, false);
    if (!this.nav.isOpen(i)) this.nav.openArea(i);
    this.nav.refresh(new V2(room.position.x, room.position.z), 1.6);
    d.thing.setEnabled(false);
    const target = d.pivot.rotation.y + THREE.MathUtils.degToRad(room.flip ? -158 : 158);
    if (animate) {
      sfx.play('door', 0.9);
      this.tween(d.pivot.rotation, 'y', target, 1.1);
    } else d.pivot.rotation.y = target;
  }

  /** Mühür alınan odanın kapı levhası yeşile döner. */
  markRoomDone(i) {
    const sign = this.doors[i].sign;
    const old = sign.userData.label;
    const l = K.label('✓ ' + this.rooms[i].data.title, 2.2, { size: 64, lineH: 0.25, color: '#9dffcf', outline: '#082014', maxLines: 1 });
    l.position.copy(old.position);
    l.rotation.copy(old.rotation);
    sign.remove(old);
    sign.add(l);
    sign.userData.label = l;
  }

  /** Pirinç mühür: kalın bir disk ve üstünde odanın simgesi. */
  makeSeal(id) {
    const holder = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.035, 36), new THREE.MeshPhongMaterial({ color: 0xc79440, shininess: 70, specular: 0x886633 }));
    holder.add(disc);
    const icon = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), new THREE.MeshLambertMaterial({ map: assets.image('seal_' + id), transparent: true }));
    icon.rotation.x = -Math.PI / 2;
    icon.position.y = 0.0185;
    holder.add(icon);
    return holder;
  }

  // ───────────── ışık takımı ─────────────

  _buildLightRig() {
    this.rig = [];
    for (let i = 0; i < RIG; i++) {
      const l = new THREE.PointLight(0xffaa66, 0, 6, 1.3);
      l.userData.spec = null;
      this.scene.add(l);
      this.rig.push(l);
    }
  }

  /** O an en çok etki eden ışık tanımlarını sabit sayıdaki gerçek ışığa atar (gölgesiz, hızlı). */
  _updateLights(dt) {
    const eye = this.player.eye();
    const cands = [];
    for (const s of this.lightSpecs) cands.push({ s, w: s.p });
    for (const room of this.rooms) {
      if (!room.visible) continue;
      for (const s of room.lights) cands.push({ s, w: s.p.clone().applyMatrix4(room.matrixWorld) });
    }
    for (const c of cands) {
      const d = c.w.distanceTo(eye);
      const same = c.s.court ? this.area === -1 : (this.area === c.s.room.index);
      c.score = (c.s.intensity + 0.2) / (1 + d * d * 0.08) * (same ? 3 : 1);
    }
    cands.sort((a, b) => b.score - a.score);
    const want = cands.slice(0, RIG);
    // zaten atanmış olanlar yerinde kalır; boşalan ışıklara yeniler gelir (yumuşak geçişle)
    const keep = new Set(want.map((c) => c.s));
    const assigned = new Set();
    for (const l of this.rig) if (l.userData.spec && keep.has(l.userData.spec)) assigned.add(l.userData.spec);
    const fresh = want.filter((c) => !assigned.has(c.s));
    for (const l of this.rig) {
      const s = l.userData.spec;
      if (!s || !keep.has(s)) {
        // eski ışığı söndür, sonra yenisini yak
        l.userData.fade = Math.max(0, (l.userData.fade ?? 0) - dt * 4);
        if (l.userData.fade <= 0 && fresh.length) { const c = fresh.shift(); l.userData.spec = c.s; l.userData.w = c.w; }
      } else {
        l.userData.fade = Math.min(1, (l.userData.fade ?? 0) + dt * 4);
        const c = want.find((x) => x.s === s);
        if (c) l.userData.w = c.w;
      }
      const sp = l.userData.spec;
      if (sp) {
        l.position.copy(l.userData.w);
        l.color.copy(sp.color);
        l.distance = sp.distance;
        l.intensity = sp.intensity * 5 * (l.userData.fade ?? 0);
      } else l.intensity = 0;
    }
  }

  // ───────────── seçme ─────────────

  _pickable(t, partsOnly) {
    if (!t || !t.enabled) return false;
    let o = t;
    while (o) { if (!o.visible) return false; o = o.parent; }
    if (partsOnly !== t.part) return false;
    return t.area === -1 || this.rooms[t.area].visible;
  }

  _vol(t) { return t.size[0] * t.size[1] * t.size[2]; }

  /** Işının t'nin seçim kutusundan çıktığı uzaklık. */
  _exitDist(ray, t) {
    const inv = t.hit.matrixWorld.clone().invert();
    const r = ray.clone().applyMatrix4(inv);
    let far = Infinity;
    for (const k of ['x', 'y', 'z']) {
      const half = t.size['xyz'.indexOf(k)] / 2, d = r.direction[k];
      if (Math.abs(d) < 1e-9) continue;
      const t1 = (-half - r.origin[k]) / d, t2 = (half - r.origin[k]) / d;
      far = Math.min(far, Math.max(t1, t2));
    }
    // yerel uzaklığı dünya uzaklığına çevir (ölçek yoksa aynıdır)
    const pt = r.at(far, new THREE.Vector3()).applyMatrix4(t.hit.matrixWorld);
    return ray.origin.distanceTo(pt) + 0.01;
  }

  /** Ekrandaki bir noktaya (NDC: -1..1) dokunulunca: önce ışın, olmazsa ekranda yakın nesne. */
  pick(ndc, partsOnly = false, px = null) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    ray.far = 14;
    const hits = this.things.filter((t) => this._pickable(t, partsOnly)).map((t) => t.hit);
    const occ = [...this.occluders];
    for (const r of this.rooms) if (r.visible) { occ.push(...r.occluders || []); if (r.bodyMesh) occ.push(r.bodyMesh); }
    const list = ray.intersectObjects([...hits, ...occ], false);
    // ilk engelden en fazla 15 cm geride kalan bir nesne de seçilir (sandık kapağı gibi yüzeylerin kenarında kalanlar)
    let wallD = Infinity, first = null, firstEnd = 0, boxEnd = 0;
    const inside = [];
    for (const h of list) {
      const t = h.object.userData.thing;
      if (first && h.distance > firstEnd) break;
      if (t) {
        if (!first) {
          first = t;
          // büyük kutular (kitaplık, yatak, rahle) çoğunlukla boşluktur: arkalarındaki küçük nesne de seçilebilir
          boxEnd = this._exitDist(ray.ray, t);
          firstEnd = this._vol(t) > 0.15 ? Math.min(wallD + 0.15, h.distance + 3) : boxEnd;
          firstEnd = Math.max(firstEnd, boxEnd);
        } else if (t !== first && !inside.includes(t)) inside.push(t);
        continue;
      }
      if (first) { if (wallD === Infinity) { wallD = h.distance; firstEnd = Math.max(boxEnd, Math.min(firstEnd, wallD + 0.15)); } continue; }
      if (wallD === Infinity) wallD = h.distance;
      else if (h.distance > wallD + 0.15) break;
    }
    // büyük bir kutunun (kitaplık, yatak) içinde kalan küçük nesne (tomar, kâğıt) öncelikli
    if (first) {
      let best = first;
      for (const t of inside) if (this._vol(t) < this._vol(best)) best = t;
      return best;
    }
    // yakın nesne: ekranda 70 piksel içinde ve önünde engel olmayan
    if (!px) return null;
    const from = this.camera.position, size = px.size;
    let best = null, bestPx = 70;
    for (const t of this.things) {
      if (!this._pickable(t, partsOnly)) continue;
      const c = t.center();
      const d = from.distanceTo(c);
      if (d > 9 || d > wallD + 0.35) continue;
      const v = c.clone().project(this.camera);
      if (v.z > 1) continue;
      if (this.nav.wallBetween(new V2(from.x, from.z), new V2(c.x, c.z))) continue;
      const sx = (v.x + 1) / 2 * size.x, sy = (1 - v.y) / 2 * size.y;
      const dd = Math.hypot(sx - px.x, sy - px.y);
      if (dd < bestPx) { bestPx = dd; best = t; }
    }
    return best;
  }

  /** Dokunulan yerdeki zemin noktası (yürümek için) ya da null. */
  floorPoint(ndc) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const dir = ray.ray.direction, from = ray.ray.origin;
    if (dir.y > -0.05) return null;
    const t = (this.player.height - from.y) / dir.y;
    if (t > 14) return null;
    return from.clone().addScaledVector(dir, t);
  }

  /** Bakış merkezine en yakın, uzanılabilecek nesne (eylem düğmesi için). */
  focusedThing() {
    const eye = this.player.eye();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.player.viewTransform().q);
    let best = null, bestA = THREE.MathUtils.degToRad(16);
    for (const t of this.things) {
      if (!this._pickable(t, false)) continue;
      const c = t.center(), to = c.clone().sub(eye), d = to.length();
      if (d > t.reach + 0.2 || d < 0.05) continue;
      const a = fwd.angleTo(to);
      if (a < bestA && !this.nav.wallBetween(new V2(eye.x, eye.z), new V2(c.x, c.z))) { bestA = a; best = t; }
    }
    return best;
  }

  inReach(t) { return this.player.eye().distanceTo(t.center()) <= t.reach + 0.2; }

  /** Nesneye uzanılabilecek bir yere giden yol (V2 listesi) ya da boş dizi. */
  approach(t) {
    const c3 = t.center(), c = new V2(c3.x, c3.z);
    const cands = [];
    for (const r of [0.55, 0.8, 1.05, 1.3, 1.6, 1.9]) for (let k = 0; k < 16; k++) { const a = k * Math.PI * 2 / 16; cands.push(c.add(new V2(Math.cos(a), Math.sin(a)).mul(r))); }
    const from = this.player.pos;
    cands.sort((p, q) => p.dist(from) - q.dist(from));
    if (t.stand) cands.unshift(new V2(t.stand.x, t.stand.z));
    for (const p of cands) {
      if (this.nav.blocked(p, RADIUS * 0.95)) continue;
      const eye = new THREE.Vector3(p.x, this.floorAt(p) + EYE, p.y);
      if (eye.distanceTo(c3) > t.reach - 0.12) continue;
      if (this.nav.wallBetween(p, c)) continue;
      const path = this.nav.path(from, p);
      if (path.length >= 2 && path[path.length - 1].dist(p) < 0.2) return path;
    }
    return [];
  }

  // ───────────── canlandırma ─────────────

  /** obj[prop] değerini time saniyede target'a yumuşakça götürür. */
  tween(obj, prop, target, time, done = null) {
    this._tweens = this._tweens.filter((t) => !(t.obj === obj && t.prop === prop));
    this._tweens.push({ obj, prop, from: obj[prop], target, time, t: 0, done });
  }

  update(dt) {
    this._time += dt;
    const T = this._time;
    for (const tw of [...this._tweens]) {
      tw.t = Math.min(1, tw.t + dt / tw.time);
      const k = 0.5 - 0.5 * Math.cos(Math.PI * tw.t);
      tw.obj[tw.prop] = tw.from + (tw.target - tw.from) * k;
      if (tw.t >= 1) { this._tweens.splice(this._tweens.indexOf(tw), 1); if (tw.done) tw.done(); }
    }
    for (const w of this._water) w.offset.set(T * 0.012, T * 0.008);
    for (const s of this.lightSpecs) s.intensity = s.base + 0.06 * Math.sin(T * 7.3 + s.phase) + 0.04 * Math.sin(T * 13.1 + s.phase);
    for (const t of this.things) t.tick(T);
    this.player.update(dt);
    let a = this.nav.areaAt(this.player.pos);
    if (a === -100) a = this.area;
    if (a !== this.area) {
      this.area = a;
      if (a >= 0) this.rooms[a].visible = true;
      this._visibility();
      if (this.onRoomEntered) this.onRoomEntered(a);
    }
    for (const room of this.rooms) if (room.visible) room.tick(dt, T);
    // odadayken ay ışığı odayı aydınlatmasın
    this.moon.intensity += ((this.area === -1 ? 0.9 : 0.15) - this.moon.intensity) * Math.min(1, dt * 3);
    this._updateLights(dt);
  }

  /** Görünen odalar: içindeysen yalnızca o; avludaysan kapısı açık olanlar. */
  _visibility() {
    this.rooms.forEach((room, i) => {
      room.visible = this.area === -1 ? this.doors[i].open : this.area === i;
    });
  }
}
