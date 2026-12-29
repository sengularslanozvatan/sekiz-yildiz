// Dokunulabilen nesne: kayıt tomarı, kapı, sandık, bulmaca parçası gibi.
// Seçim için görünmez bir kutu taşır; ışın bu kutuyu arar.

import * as THREE from 'three';
import { t as _t } from '../i18n.js';

let sparkTex = null;
function spark() {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const dx = (x - 31.5) / 32, dy = (y - 31.5) / 32;
    const star = Math.max(0, 1 - Math.abs(dx) * 9) * Math.max(0, 1 - Math.abs(dy)) + Math.max(0, 1 - Math.abs(dy) * 9) * Math.max(0, 1 - Math.abs(dx));
    const a = Math.min(1, star + Math.max(0, 1 - Math.hypot(dx, dy) * 2.2));
    const i = (y * 64 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  sparkTex = new THREE.CanvasTexture(c);
  return sparkTex;
}

const hitMat = new THREE.MeshBasicMaterial({ visible: false });

export class Thing extends THREE.Group {
  /**
   * key: tür (ör. "record", "inner_door"); title: ekranda görünen ad; size: [x, y, z] seçim kutusu;
   * verb: eylem düğmesindeki fiil.
   */
  constructor(key, title, size, verb = _t("İncele")) {
    super();
    this.key = key;
    this.title = title;
    this.verb = verb;
    this.reach = 2.3;        // bu uzaklıktan yakınsa dokunmak yeter, uzaksa oyuncu önce yürür
    this.stand = null;       // yürüyerek gelinecek nokta (dünya Vector3); null: hesaplanır
    this.area = -1;          // -1 avlu, 0..7 odalar
    this.enabled = true;
    this.part = false;       // bulmaca parçası: yalnızca yakın çekimde seçilir
    this.data = {};
    this.size = size;
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(...size), hitMat);
    this.hit.userData.thing = this;
    this.add(this.hit);
    this._glint = null;
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.glint(false);
  }

  resize(size) {
    this.size = size;
    this.hit.geometry.dispose();
    this.hit.geometry = new THREE.BoxGeometry(...size);
  }

  center() { return this.getWorldPosition(new THREE.Vector3()); }

  /** İpucu ışıltısı: nesnenin üstünde yavaşça büyüyüp küçülen küçük bir parıltı. */
  glint(on) {
    if (on && !this._glint) {
      const m = new THREE.SpriteMaterial({ map: spark(), color: 0xffd98a, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
      this._glint = new THREE.Sprite(m);
      this._glint.scale.setScalar(0.22);
      this._glint.position.y = this.size[1] / 2 + 0.08;
      this._glint.renderOrder = 10;
      this.add(this._glint);
    }
    if (this._glint) this._glint.visible = on;
  }

  tick(t) {
    if (this._glint && this._glint.visible) this._glint.scale.setScalar(0.22 * (0.75 + 0.35 * Math.sin(t * 4)));
  }
}
