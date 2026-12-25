// Yapı taşları: dokulu malzemeler, duvar/zemin/kutu ağları, döner gövdeler, halkalar,
// Tripo modellerini yerleştirme, 3B yazı levhası ve temas gölgesi.
//
// Eksen: Y yukarı; odalar -Z yönünde uzanır. Ağların UV'leri metre cinsindendir; malzemenin
// "tile" değeri dokunun kaç metrede bir tekrar edeceğini söyler.

import * as THREE from 'three';
import { assets } from './assets.js';
import { rtl } from '../i18n.js';

const mats = new Map();

/** Dokulu malzeme (Lambert: telefonda hızlı). tile: dokunun gerçek boyu (m). */
export function mat(name, tile = 2, tint = 0xffffff, opts = {}) {
  const key = `${name}|${tile}|${tint}|${JSON.stringify(opts)}`;
  if (mats.has(key)) return mats.get(key);
  const base = assets.tex(name);
  const map = base.clone();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1 / tile, opts.vFit ? 1 : 1 / tile);
  map.needsUpdate = true;
  const m = new THREE.MeshLambertMaterial({ map, color: tint, vertexColors: opts.vertexColors !== false });
  mats.set(key, m);
  return m;
}

/** Düz renkli malzeme. metal > 0 ise biraz parlak (pirinç, demir). */
export function colorMat(color, { metal = 0, glow = 0 } = {}) {
  if (metal > 0) {
    return new THREE.MeshPhongMaterial({ color, shininess: 40 + metal * 40, specular: new THREE.Color(color).multiplyScalar(0.6), emissive: glow ? color : 0x000000, emissiveIntensity: glow });
  }
  return new THREE.MeshLambertMaterial({ color, emissive: glow ? color : 0x000000, emissiveIntensity: glow });
}

/** Işıktan etkilenmeyen malzeme (levha yazıları, parıltılar). */
export function unlit(color = 0xffffff, map = null, { add = false, opacity = 1, depthTest = true } = {}) {
  return new THREE.MeshBasicMaterial({
    color, map, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: !add, depthTest,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

function uniq(a) {
  a.sort((x, y) => x - y);
  const out = [];
  for (const v of a) if (!out.length || Math.abs(v - out[out.length - 1]) > 0.004) out.push(v);
  return out;
}

function wallShade(x, y, w, h, ends) {
  let k = 1 - 0.32 * Math.exp(-y / 0.45) - 0.22 * Math.exp(-(h - y) / 0.35);
  if (ends) k -= 0.2 * Math.exp(-x / 0.35) + 0.2 * Math.exp(-(w - x) / 0.35);
  return Math.min(1, Math.max(0.42, k));
}

/**
 * Yerel XY düzleminde, +Z'ye bakan duvar (x: 0..w, y: 0..h).
 * holes: [{x, y, w, h}] boşlukları (kapı, niş). Köşelere ve tabana yakın yerler hafifçe kararır.
 */
export function wall(w, h, holes = [], u0 = 0, shadeEnds = true) {
  let xs = [0, w], ys = [0, h];
  for (let t = 0.55; t < w; t += 0.55) xs.push(t);
  for (let t = 0.55; t < h; t += 0.55) ys.push(t);
  for (const r of holes) {
    xs.push(Math.min(w, Math.max(0, r.x)), Math.min(w, Math.max(0, r.x + r.w)));
    ys.push(Math.min(h, Math.max(0, r.y)), Math.min(h, Math.max(0, r.y + r.h)));
  }
  xs = uniq(xs); ys = uniq(ys);
  const pos = [], uv = [], col = [];
  const inHole = (cx, cy) => holes.some((r) => cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      if (inHole((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) continue;
      const q = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [x, y] = q[k];
        pos.push(x, y, 0);
        uv.push(x + u0, y);
        const s = wallShade(x, y, w, h, shadeEnds);
        col.push(s, s, s);
      }
    }
  }
  return geo(pos, uv, col, [0, 0, 1]);
}

function geo(pos, uv, col, normal) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (normal) {
    const n = [];
    for (let i = 0; i < pos.length / 3; i++) n.push(...normal);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  } else g.computeVertexNormals();
  return g;
}

/** Yatay düzlem (zemin ya da tavan): poly XZ noktaları [[x,z],...]; up: yüz yukarı mı. */
export function plane(poly, up = true, y = 0) {
  const shape = poly.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(shape, []);
  const pos = [], uv = [], col = [];
  for (let [a, b, c] of tris) {
    const A = poly[a], B = poly[b], C = poly[c];
    // three.js'te ön yüz saat yönünün tersine sarılır; XZ'de yukarı bakan yüz için çapraz çarpım eksi olmalı
    const cross = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if ((cross > 0) === up) [b, c] = [c, b];
    for (const k of [a, b, c]) {
      pos.push(poly[k][0], y, poly[k][1]);
      uv.push(poly[k][0], -poly[k][1]);
      col.push(1, 1, 1);
    }
  }
  return geo(pos, uv, col, [0, up ? 1 : -1, 0]);
}

export const rectPoly = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Merkezli kutu; her yüzün UV'si metre cinsinden. shadeBottom: tabana doğru kararır. */
export function box(sx, sy, sz, shadeBottom = false) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const col = [];
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ax > 0.5) uv.setXY(i, z, y); else if (ay > 0.5) uv.setXY(i, x, z); else uv.setXY(i, x, y);
    const s = shadeBottom ? Math.min(1, Math.max(0.6, 0.6 + 0.4 * (y + sy / 2) / sy)) : 1;
    col.push(s, s, s);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Döner gövde (çömlek, kandil, kase): profile [[yarıçap, yükseklik], ...] alttan üste. */
export function lathe(profile, segments = 24) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  const col = new Array(g.attributes.position.count * 3).fill(1);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Halka (usturlap diskleri): iç ve dış yarıçap, kalınlık; +Z'ye bakar. */
export function ring(r0, r1, depth, segments = 48) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, 0, Math.PI * 2, false);
  if (r0 > 0) { const h = new THREE.Path(); h.absarc(0, 0, r0, 0, Math.PI * 2, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: segments });
  g.translate(0, 0, -depth / 2);
  const col = new Array(g.attributes.position.count * 3).fill(1);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function mesh(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.matrixAutoUpdate = true;
  return m;
}

/**
 * Tripo modeli: ön yüzü +Z'ye döner, tabanı y=0'da, yatayda ortalanmış.
 * size: [genişlik, yükseklik, derinlik]; 0 verilen eksen ötekilere göre orantılı ölçeklenir.
 */
export function model(name, size) {
  const src = assets.model(name);
  const inst = src.clone(true);
  const holder = new THREE.Group();
  holder.name = name;
  // Tripo modelleri +X'e bakar: -90° döndür (+X → +Z); dönünce genişlik eski Z, derinlik eski X olur
  inst.rotation.y = -Math.PI / 2;
  inst.updateMatrixWorld(true);
  const bb0 = new THREE.Box3().setFromObject(src);
  const raw = bb0.getSize(new THREE.Vector3());
  const [w, h, d] = size;
  const k = h > 0 ? h / raw.y : w > 0 ? w / raw.z : d / raw.x;
  const sx = d > 0 ? d / raw.x : k, sy = h > 0 ? h / raw.y : k, sz = w > 0 ? w / raw.z : k;
  inst.scale.set(sx, sy, sz);
  const c = bb0.getCenter(new THREE.Vector3());
  // dönüş ve ölçek sonrası merkezi ortala, tabanı sıfıra indir
  const off = new THREE.Vector3(c.x * sx, bb0.min.y * sy, c.z * sz).applyAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
  inst.position.set(-off.x, -off.y, -off.z);
  holder.add(inst);
  return holder;
}

const labelCache = new Map();

/**
 * 3B yazı levhası (tuval dokusu). width: levhanın metre cinsinden genişliği.
 * opts: size (piksel), color, outline, font ('display' | 'body'), weight, align, bg, lines
 */
export function label(text, width, opts = {}) {
  const { size = 64, color = '#2a1c10', outline = null, font = 'display', weight = 700, bg = null, pad = 12, align = 'center', maxLines = 3, lineH = 0.11 } = opts;
  const family = font === 'display' || rtl() ? '"El Messiri", serif' : 'Nunito, sans-serif';   // Nunito'da Arapça harf yok
  const key = JSON.stringify([text, width, opts]);
  let tex = labelCache.get(key);
  const pxPerM = size / lineH;   // lineH: bir satırın metre cinsinden yüksekliği
  const cw = Math.max(64, Math.round(width * pxPerM));
  let lines = [], ch = 0;
  if (!tex) {
    const c = document.createElement('canvas');
    const g = c.getContext('2d');
    // sözcük sözcük satırlara böl; yazı sığmazsa (satır sayısı aşılır ya da bir sözcük taşarsa) harfleri küçült
    const words = String(text).split(/[ \t\r\n]+/); // bölünmez boşluk (\u00a0) iki kelimeyi aynı satırda tutar
    let fs = size;
    for (;;) {
      g.font = `${weight} ${fs}px ${family}`;
      lines = [];
      let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (g.measureText(t).width > cw - pad * 2 && cur) { lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      const fits = lines.length <= maxLines && lines.every((ln) => g.measureText(ln).width <= cw - pad * 2);
      if (fits || fs <= size * 0.5) break;
      fs = Math.max(Math.round(size * 0.5), Math.floor(fs * 0.92));
    }
    lines = lines.slice(0, maxLines);
    ch = Math.round(lines.length * fs * 1.2 + pad * 2);
    c.width = cw; c.height = ch;
    g.font = `${weight} ${fs}px ${family}`;
    g.textBaseline = 'middle';
    g.textAlign = align;
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); }
    lines.forEach((ln, i) => {
      const x = align === 'center' ? cw / 2 : pad, y = pad + fs * 0.6 + i * fs * 1.2;
      if (outline) { g.lineWidth = fs * 0.16; g.strokeStyle = outline; g.lineJoin = 'round'; g.strokeText(ln, x, y); }
      g.fillStyle = color;
      g.fillText(ln, x, y);
    });
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.userData.h = ch / pxPerM;
    labelCache.set(key, tex);
  }
  const h = tex.userData.h;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, h), unlit(0xffffff, tex));
  m.userData.labelHeight = h;
  return m;
}

let blobTex = null;
/** Nesnenin altına düşen yumuşak gölge. */
export function blob(radius, strength = 0.55) {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: strength, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.006;
  m.renderOrder = -1;
  return m;
}

/** Bir duvarı p0'dan p1'e (XZ) dikilecek biçimde konumlar: yüzü yolun soluna (içe) bakar. */
export function placeWall(m, p0, p1, y = 0) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
  const len = Math.hypot(dx, dz);
  const dir = new THREE.Vector3(dx / len, 0, dz / len);
  const normal = new THREE.Vector3(-dz / len, 0, dx / len); // dir × yukarı: sağ elli eksen takımı
  const basis = new THREE.Matrix4().makeBasis(dir, new THREE.Vector3(0, 1, 0), normal);
  m.quaternion.setFromRotationMatrix(basis);
  m.position.set(p0[0], y, p0[1]);
  return len;
}

/** Tuvale çizilmiş bir doku (bulmaca levhaları için). draw(g, w, h) */
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function setShadowless(obj) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return obj;
}
