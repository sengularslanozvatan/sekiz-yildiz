// Rufeyde el-Eslemiyye · Bakım Odası
// Kandili yak (çakmaktaşı testide) → gerili bezde bakımın sırası belirir → su, merhem, sargı ve örtüyü topla →
// yatağın başucuna doğru adı as ve bakımı sırasıyla yap → iç kapı açılır.

import * as THREE from 'three';
import * as K from '../core/kit.js';
import { Room } from '../world/room.js';
import { sfx } from '../core/sfx.js';
import { run } from '../game/run.js';
import { t as _t } from '../i18n.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUPPLIES = [
  ['sup_water', _t("Su tası"), 'drop'],
  ['sup_salve', _t("Merhem kabı"), 'jar'],
  ['sup_bandage', _t("Sargı bezi"), 'bandage'],
  ['sup_blanket', _t("Örtü"), 'blanket'],
];
const TAGS = [_t("Sa'd bin Muâz"), _t("Seyfüddevle"), _t("II. Hakem")];

export class Rufeyde extends Room {
  recordSpot(i) {
    if (i === 0) return [this.cp(2.62, 0.62, 2.62), 20];   // köşedeki yatakta
    if (i === 1) return [V(2.05, 0.42, -2.65), 90];         // boş bakım yatağının ayak ucunda
    return [this.cp(1.22, 0.6, 2.42), 90];                  // alçak masada, çanakların yanında
  }

  buildPuzzle() {
    this.lampLit = false;
    this.flintFound = false;
    this.tagHung = false;
    this.supplyNodes = {};
    // köşedeki eşyalar: yürüme engelleri
    this.blockC(0.35, 2.85, 0.75, 3.2);
    this.blockC(1.36, 2.12, 1.66, 3.1);
    this.blockC(0.44, 0.71, 1.0, 1.45);
    this.blockC(2.35, 0.95, 3.4, 1.75);
    this.blockC(2.95, 0.45, 3.5, 0.95);
    this.blockC(2.25, 2.3, 3.5, 3.05);
    // boş bakım yatağı
    this.put(K.model('cot', [0.9, 0.62, 1.95]), V(2.08, 0, -3.3));
    this.put(K.blob(1.0, 0.45), V(2.08, 0.006, -3.3));
    this.block(1.62, -4.3, 2.55, -2.3);
    const cot = this.thing('cot', _t("Bakım yatağı"), [0.95, 0.7, 1.9], V(2.08, 0.4, -3.3));
    cot.reach = 2.4;
    // başucundaki askı ve isim levhası yeri
    const wood = K.mat('wood_dark', 2);
    this.put(K.mesh(K.box(0.07, 1.45, 0.07), wood), V(2.48, 0.72, -4.33));
    this.put(K.mesh(K.box(0.05, 0.05, 0.18), wood), V(2.48, 1.32, -4.24));
    this.tagNode = this.put(this._tagBoard(TAGS[0]), V(2.48, 1.16, -4.13));
    this.tagNode.visible = false;
    // isim levhaları (sağ duvarda)
    TAGS.forEach((name, k) => this.put(this._tagBoard(name), V(2.66, 1.55, -2.56 + k * 0.42), -90));   // üçü de bezin bu yanında
    const tags = this.thing('tags', _t("İsim levhaları"), [0.2, 0.4, 1.3], V(2.6, 1.5, -2.14));
    tags.reach = 2.2;
    // gerili bez ve arkasındaki kandil
    for (const x of [0.85, 2.55]) {
      this.put(K.mesh(K.box(0.07, 2.3, 0.07), wood), V(x, 1.15, -1.28));
      this.block(x - 0.08, -1.36, x + 0.08, -1.2);
    }
    this.put(K.mesh(K.box(1.78, 0.05, 0.05), wood), V(1.7, 2.12, -1.28));
    const clothMat = K.mat('linen', 1, 0xf2ebdb).clone();
    clothMat.side = THREE.DoubleSide;
    clothMat.vertexColors = false;
    clothMat.map = clothMat.map.clone();
    clothMat.map.repeat.set(1, 1);
    this.put(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.62), clothMat), V(1.7, 1.26, -1.28), 180);
    this.block(0.85, -1.33, 2.55, -1.23);
    this.marksMat = K.unlit(0xffffff, this.world.assets.image('care_marks'), { opacity: 0 });
    this.put(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), this.marksMat), V(1.7, 1.4, -1.295), 180);
    const cloth = this.thing('cloth', _t("Gerili keten bez"), [1.6, 1.6, 0.1], V(1.7, 1.26, -1.28));
    cloth.reach = 3.0;
    cloth.stand = this.worldPt(V(1.7, 0, -2.4));
    this.put(K.mesh(K.box(0.36, 0.5, 0.36, true), K.mat('wood_dark', 2, 0xffd9b3)), V(1.7, 0.25, -0.62));
    this.block(1.5, -0.82, 1.9, -0.42);
    this.put(K.mesh(K.lathe([[0, 0], [0.07, 0.01], [0.09, 0.04], [0.05, 0.07], [0.02, 0.075], [0, 0.08]], 20), K.colorMat(0x9e522e)), V(1.7, 0.5, -0.62));
    this.flame = this.put(new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), K.unlit(0xffb34d, null, { add: true, opacity: 0.95 })), V(1.78, 0.6, -0.62));
    this.flame.scale.y = 1.4;
    this.flame.visible = false;
    this.lampLight = this.light(V(1.75, 0.75, -0.62), 0xffa857, 0, 3);
    const lamp = this.thing('lamp', _t("Kandil"), [0.3, 0.25, 0.3], V(1.7, 0.58, -0.62));
    lamp.reach = 1.9;
    lamp.stand = this.worldPt(V(1.0, 0, -0.75));
    // çakmaktaşının saklandığı testiler (soldaki rafta)
    this.thing('jar', _t("Testi"), [0.24, 0.32, 0.24], this.cp(0.47, 1.36, 2.36)).data = { flint: true };
    this.thing('jar', _t("Testi"), [0.24, 0.32, 0.24], this.cp(0.47, 1.36, 2.72)).data = { flint: false };
    // dört bakım malzemesi
    this._supply('sup_water', this.cp(1.5, 0.63, 2.78), this._bowl());
    this._supply('sup_salve', this.cp(0.47, 1.2, 1.98), this._pot());
    this._supply('sup_bandage', this.cp(1.12, 0.27, 1.05), this._roll());
    this._supply('sup_blanket', this.cp(2.18, 0.25, 1.42), this._blanket());
  }

  _tagBoard(text) {
    const n = new THREE.Group();
    n.add(K.mesh(K.box(0.36, 0.13, 0.025, true), K.mat('wood_warm', 1, 0xffebcc)));
    const l = K.label(text, 0.34, { size: 48, lineH: 0.06, color: '#f0dcae', maxLines: 1, pad: 4 });   // koyu tahtada açık renk yazı
    l.position.z = 0.014;
    n.add(l);
    return n;
  }

  _supply(id, at, node) {
    const title = SUPPLIES.find((s) => s[0] === id)[1];
    this.put(node, at);
    const t = this.thing('supply', title, [0.32, 0.22, 0.32], at.clone().add(V(0, 0.08, 0)), _t("Al"));
    t.data = { id };
    t.reach = 2.3;
    this.supplyNodes[id] = [node, t];
  }

  _bowl() {
    const n = new THREE.Group();
    n.add(K.mesh(K.lathe([[0, 0], [0.06, 0], [0.1, 0.04], [0.115, 0.075], [0.105, 0.08]], 24), K.colorMat(0x944d29)));
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), K.colorMat(0x405c6b, { metal: 0.5 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.065;
    n.add(water);
    return n;
  }

  _pot() {
    return K.mesh(K.lathe([[0, 0], [0.05, 0], [0.065, 0.05], [0.05, 0.1], [0.06, 0.11], [0.06, 0.125], [0, 0.13]], 20), K.colorMat(0x6b805c));
  }

  _roll() {
    const n = new THREE.Group();
    const m = K.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 16), K.mat('linen', 0.5, 0xffffff, { vertexColors: false }));
    m.rotation.z = Math.PI / 2;
    m.position.y = 0.07;
    n.add(m);
    return n;
  }

  _blanket() {
    // katlanmış yün battaniye: üst üste üç kat, düz koyu kırmızı
    const n = new THREE.Group();
    const wool = K.colorMat(0x6b2a20);
    const edge = K.colorMat(0x4f1d16);
    [[0.48, 0.02, 0, 0], [0.46, 0.062, 0.012, 0.04], [0.44, 0.104, -0.008, -0.03]].forEach(([w, y, dx, rot]) => {
      const m = K.mesh(K.box(w, 0.04, 0.34, true), wool);
      m.position.set(dx, y, 0);
      m.rotation.y = rot;
      n.add(m);
      const hem = K.mesh(K.box(0.012, 0.042, 0.34, true), edge);
      hem.position.set(dx + w / 2, y, 0);
      hem.rotation.y = rot;
      n.add(hem);
    });
    return n;
  }

  _haveAll() { return SUPPLIES.filter((s) => run.hasItem(s[0])).length; }

  use(t, ui) {
    switch (t.key) {
      case 'jar':
        if (t.data.flint && !this.flintFound) {
          this.flintFound = true;
          ui.give('flint', _t("Çakmaktaşı"), 'lamp', this.rid);
          ui.toast(_t("Testinin dibinde bir çakmaktaşı var."));
        } else ui.toast(_t("Testi boş."));
        break;
      case 'lamp':
        if (this.lampLit) ui.toast(_t("Kandil yanıyor; ışığı gerili bezin üstüne düşüyor."));
        else if (run.hasItem('flint')) { this._lightLamp(true); ui.toast(_t("Kandil yandı. Bezin öbür yüzüne geç ve bak."), 3.5); }
        else ui.toast(_t("Kandil sönük. Yakmak için çakmaktaşı gerek; sol duvardaki raftaki testilerin içine bak."), 4.5);
        break;
      case 'cloth':
        if (this.lampLit) ui.info(_t("Gerili keten bez"), _t("Arkadan vuran kandil ışığında bezin üstünde dört işaret belirdi: bir su damlası, bir merhem kabı, bir sargı rulosu ve katlanmış bir örtü. Her işaretin üstünde sırasını gösteren noktalar var: bir, iki, üç, dört."));
        else ui.toast(_t("Gerili keten bez. Arkasında sönük bir kandil duruyor."));
        break;
      case 'tags':
        ui.toast(_t("Üç isim levhası: Sa'd bin Muâz, Seyfüddevle, II. Hakem. Birini yatağın başucuna asabilirsin."), 4);
        break;
      case 'supply': {
        const sid = t.data.id;
        ui.give(sid, t.title, SUPPLIES.find((s) => s[0] === sid)[2], this.rid);
        this.supplyNodes[sid][0].visible = false;
        t.setEnabled(false);
        break;
      }
      case 'cot': this._useCot(ui); break;
      default: break;
    }
  }

  _useCot(ui) {
    if (this.solved) { ui.toast(_t("Yatak hazır.")); return; }
    if (!this.tagHung) {
      ui.choose(_t("Başucu askısı"), _t("Yatağın başucundaki askı boş. Bu yatağa kimin adı asılmalı?"), TAGS, (i) => {
        if (i < 0) return;
        if (i === 0) {
          this._hangTag();
          ui.toast(_t("Levha asıldı: Sa'd bin Muâz."));
          if (this._haveAll() === SUPPLIES.length) setTimeout(() => this._useCot(ui), 50);
        } else ui.wrong(_t("Bu ad bu yatağa ait değil"));
      });
      return;
    }
    const have = this._haveAll();
    if (have < SUPPLIES.length) { ui.toast(_t("Yatak için su, merhem, sargı ve örtü gerek ({have}/4).", { have: have })); return; }
    ui.sequence(_t("Bakım"), _t("Bakımı hangi sırayla yapacaksın? Malzemelere sırayla dokun."), SUPPLIES.map((s) => s[1]), 4, (order) => {
      if (order.join() === '0,1,2,3') {
        this._finishCare();
        sfx.play('ok');
        ui.toast(_t("Yatak hazır. İç kapının kilidinde bir şey tık etti."), 3.5);
      } else ui.wrong(_t("Sıra yanlış"));
    });
  }

  _finishCare() {
    for (const s of SUPPLIES) run.removeItem(s[0]);
    run.removeItem('flint');
    this.setSolved();
  }

  _hangTag() {
    this.tagHung = true;
    this.tagNode.visible = true;
    sfx.play('clunk', 1.3);
    this.changed();
  }

  _lightLamp(animate) {
    this.lampLit = true;
    this.flame.visible = true;
    if (animate) {
      sfx.play('flame');
      this.world.tween(this.lampLight, 'intensity', 1.6, 1.0);
      this.world.tween(this.marksMat, 'opacity', 0.88, 1.6);
    } else {
      this.lampLight.intensity = 1.6;
      this.marksMat.opacity = 0.88;
    }
    this.changed();
  }

  puzzleStep() {
    if (!this.lampLit) return this.flintFound || run.hasItem('flint') ? 'lamp' : 'flint';
    if (this._haveAll() < SUPPLIES.length) return 'supplies';
    if (!this.tagHung) return 'tag';
    return 'order';
  }

  puzzleThings() {
    const st = this.step();
    return this.world.things.filter((t) => t.area === this.index && t.enabled && (
      (st === 'flint' && t.key === 'jar' && t.data.flint) ||
      (st === 'lamp' && (t.key === 'lamp' || t.key === 'cloth')) ||
      (st === 'supplies' && t.key === 'supply') ||
      ((st === 'tag' || st === 'order') && t.key === 'cot')));
  }

  solveStep(ui) {
    switch (this.step()) {
      case 'flint':
        this.flintFound = true;
        run.addItem('flint', _t("Çakmaktaşı"), 'lamp', this.rid);
        ui.toast(_t("Çakmaktaşı: soldaki raftaki testinin içindeydi."));
        break;
      case 'lamp':
        this._lightLamp(true);
        ui.info(_t("Gerili keten bez"), _t("Kandil yandı. Bezde bakımın sırası göründü: su, merhem, sargı, örtü."));
        break;
      case 'supplies':
        for (const [id, title, icon] of SUPPLIES) {
          if (run.hasItem(id)) continue;
          run.addItem(id, title, icon, this.rid);
          this.supplyNodes[id][0].visible = false;
          this.supplyNodes[id][1].setEnabled(false);
        }
        ui.toast(_t("Dört malzeme toplandı."));
        break;
      case 'tag':
        this._hangTag();
        ui.toast(_t("Başucuna Sa'd bin Muâz'ın adı asıldı."));
        break;
      case 'order':
        this._finishCare();
        ui.toast(_t("Bakım yapıldı: su, merhem, sargı, örtü."));
        break;
      default: break;
    }
  }

  saveExtra() {
    return { lamp: this.lampLit, flint: this.flintFound, tag: this.tagHung, taken: Object.keys(this.supplyNodes).filter((k) => !this.supplyNodes[k][1].enabled) };
  }

  loadExtra(d) {
    this.flintFound = !!d.flint;
    if (d.lamp) this._lightLamp(false);
    if (d.tag) this._hangTag();
    for (const sid of d.taken || []) {
      if (!this.supplyNodes[sid]) continue;
      this.supplyNodes[sid][0].visible = false;
      this.supplyNodes[sid][1].setEnabled(false);
    }
  }
}
