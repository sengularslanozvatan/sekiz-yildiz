// Varlık yükleyici: GLB modeller (meshopt + KTX2), KTX2 dokular, arayüz görselleri.
// Her şey bir kez indirilir ve önbellekte tutulur. İlerleme, yükleme ekranına bildirilir.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL + 'assets/';

class Assets {
  constructor() {
    this.models = new Map();
    this.textures = new Map();
    this.images = new Map();
    this.loaded = 0;
    this.total = 0;
    this.onProgress = null;
  }

  init(renderer) {
    this.ktx = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer);
    this.gltf = new GLTFLoader().setKTX2Loader(this.ktx).setMeshoptDecoder(MeshoptDecoder);
  }

  _tick() {
    this.loaded++;
    if (this.onProgress) this.onProgress(this.loaded, this.total);
  }

  /** Bir model grubunu yükler: names, 'models' ya da 'rooms' klasöründen. */
  async loadModels(names, dir = 'models') {
    this.total += names.length;
    await Promise.all(names.map(async (n) => {
      if (this.models.has(n)) { this._tick(); return; }
      const g = await this.gltf.loadAsync(`${BASE}${dir}/${n}.glb`);
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        // Tripo malzemelerini telefonda hızlı Lambert malzemeye çevir; dokuyu koru
        const src = o.material;
        const m = new THREE.MeshLambertMaterial({ map: src.map || null, color: src.color || 0xffffff, side: THREE.FrontSide });
        if (m.map) m.map.anisotropy = 4;
        o.material = m;
        o.castShadow = false;
        o.receiveShadow = false;
      });
      this.models.set(n, g.scene);
      this._tick();
    }));
  }

  async loadTextures(names) {
    this.total += names.length;
    await Promise.all(names.map(async (n) => {
      if (this.textures.has(n)) { this._tick(); return; }
      const t = await this.ktx.loadAsync(`${BASE}tex/${n}.ktx2`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      this.textures.set(n, t);
      this._tick();
    }));
  }

  async loadImages(names) {
    this.total += names.length;
    const loader = new THREE.TextureLoader();
    await Promise.all(names.map(async (n) => {
      const t = await loader.loadAsync(`${BASE}ui/${n}.png`);
      t.colorSpace = THREE.SRGBColorSpace;
      this.images.set(n, t);
      this._tick();
    }));
  }

  model(name) {
    const m = this.models.get(name);
    if (!m) throw new Error(`Model yüklenmedi: ${name}`);
    return m;
  }

  tex(name) {
    const t = this.textures.get(name);
    if (!t) throw new Error(`Doku yüklenmedi: ${name}`);
    return t;
  }

  image(name) {
    const t = this.images.get(name);
    if (!t) throw new Error(`Görsel yüklenmedi: ${name}`);
    return t;
  }

  url(path) {
    return BASE + path;
  }
}

export const assets = new Assets();
