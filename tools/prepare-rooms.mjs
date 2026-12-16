#!/usr/bin/env node
// Tripo'dan gelen kesit oda modelini (iki duvar ve zemin) oyunun oda eksenine getirir:
// duvarların birleştiği köşe arka solda (-x, -z) durur, duvar boyu 3,3 m olur, en küçük köşe (0,0,0)'a gelir.
// Sonra iç yüzeylerin yerini ölçer (yan duvar x, arka duvar z, zemin y) ve src/data/rooms.json'a yazar.
//
// Kullanım: node tools/prepare-rooms.mjs <kimlik> <ham.glb> <yaw derece>
//   ör. node tools/prepare-rooms.mjs mecritiyye tripo_raw/room_mecritiyye.glb -90
// Çıktı: assets_src/rooms/room_<kimlik>.glb (ardından: node tools/build-assets.mjs)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, flatten, transformMesh } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WALL = 3.3;
const [id, src, yawDeg] = process.argv.slice(2);
if (!id || !src) {
  console.error('Kullanım: node tools/prepare-rooms.mjs <kimlik> <ham.glb> <yaw derece>');
  process.exit(1);
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.resolve(src));
await doc.transform(dequantize(), flatten());
for (const name of ['EXT_meshopt_compression', 'KHR_mesh_quantization']) {
  doc.getRoot().listExtensionsUsed().find((e) => e.extensionName === name)?.dispose();
}

// Bütün ağları dünya eksenine taşı (düğüm dönüşümlerini ağa işle).
const meshes = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  transformMesh(mesh, node.getWorldMatrix());
  node.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  for (const c of node.listChildren()) node.removeChild(c);
  meshes.push({ node, mesh });
}

const prims = meshes.flatMap(({ mesh }) => mesh.listPrimitives());
const each = (fn) => {
  for (const p of prims) {
    const pos = p.getAttribute('POSITION');
    for (let i = 0; i < pos.getCount(); i++) fn(pos.getElement(i, []), i, p);
  }
};

// 1) dönüş ve ölçek: köşe arka sola gelsin, duvar 3,3 m olsun
const a = ((+yawDeg || 0) * Math.PI) / 180;
const cos = Math.cos(a), sin = Math.sin(a);
let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
const rot = ([x, y, z]) => [x * cos + z * sin, y, -x * sin + z * cos];
each((v) => { const r = rot(v); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], r[k]); hi[k] = Math.max(hi[k], r[k]); } });
const scale = WALL / (hi[1] - lo[1]);
for (const p of prims) {
  const pos = p.getAttribute('POSITION');
  for (let i = 0; i < pos.getCount(); i++) {
    const r = rot(pos.getElement(i, []));
    pos.setElement(i, [(r[0] - lo[0]) * scale, (r[1] - lo[1]) * scale, (r[2] - lo[2]) * scale]);
  }
  const nor = p.getAttribute('NORMAL');
  if (nor) for (let i = 0; i < nor.getCount(); i++) nor.setElement(i, rot(nor.getElement(i, [])));
  p.setAttribute('TANGENT', null);
}
const size = [(hi[0] - lo[0]) * scale, WALL, (hi[2] - lo[2]) * scale];

// 2) iç yüzeyler: o yöne bakan üçgenlerin alan ağırlıklı en sık konumu
function plane(axis) {
  const step = 0.02, hist = new Map();
  for (const p of prims) {
    const pos = p.getAttribute('POSITION'), idx = p.getIndices();
    const n = idx ? idx.getCount() : pos.getCount();
    const at = (k) => pos.getElement(idx ? idx.getScalar(k) : k, []);
    for (let k = 0; k + 2 < n; k += 3) {
      const A = at(k), B = at(k + 1), C = at(k + 2);
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const len = Math.hypot(...cr);
      if (len === 0) continue;
      const c = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      const ok = axis === 1 ? c[1] < 0.6 : c[axis] < size[axis] * 0.3 && c[1] > 0.6;
      if (cr[axis] / len > 0.9 && ok) {
        const q = Math.floor(c[axis] / step);
        hist.set(q, (hist.get(q) || 0) + len / 2);
      }
    }
  }
  let best = 0, at = 0;
  for (const [q, v] of hist) if (v > best) { best = v; at = q; }
  return +((at + 0.5) * step).toFixed(3);
}
const spec = { size: size.map((v) => +v.toFixed(3)), wall_x: plane(0), wall_z: plane(2), floor: plane(1), door: false };

meshes[0].node.setName('body');
const out = path.join(ROOT, 'assets_src', 'rooms', `room_${id}.glb`);
await io.write(out, doc);

const dataPath = path.join(ROOT, 'src', 'data', 'rooms.json');
const data = fs.existsSync(dataPath) ? JSON.parse(fs.readFileSync(dataPath, 'utf8')) : {};
data[id] = { ...(data[id] || {}), ...spec };
fs.writeFileSync(dataPath, JSON.stringify(data, null, 2) + '\n');
console.log(id, JSON.stringify(spec));
