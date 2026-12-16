#!/usr/bin/env node
// Ham varlıkları (assets_src) oyunun kullandığı hafif biçimlere çevirir (public/assets).
//
//   modeller (.glb)  → meshopt ile sıkıştırılmış geometri, KTX2 (ETC1S) dokular
//   dokular (.jpg)   → KTX2 (ETC1S, mipmap'li); telefonda ekran kartında sıkıştırılmış kalır
//   arayüz (.png)    → olduğu gibi kopyalanır
//   sesler (.wav)    → .mp3
//   yazı tipleri     → olduğu gibi kopyalanır
//
// Yalnızca değişen dosyalar yeniden işlenir. Kullanım: node tools/build-assets.mjs [--force]
// Gerekenler: npm paketleri (gltf-transform), KTX araçları (toktx: bash tools/setup-tools.sh), sesler için ffmpeg.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets_src');
const OUT = path.join(ROOT, 'public', 'assets');
const FORCE = process.argv.includes('--force');
const BIN = path.join(ROOT, '.tools', 'bin');
const env = { ...process.env, PATH: `${BIN}:${process.env.PATH}`, LD_LIBRARY_PATH: `${BIN}:${process.env.LD_LIBRARY_PATH || ''}` };
try { execFileSync('toktx', ['--version'], { env, stdio: 'ignore' }); } catch {
  console.error('KTX araçları (toktx) bulunamadı. Önce şunu çalıştırın: bash tools/setup-tools.sh');
  process.exit(1);
}
const gltf = path.join(ROOT, 'node_modules', '.bin', 'gltf-transform');

// Model başına en büyük doku boyu. Odaların tek dokusu bütün odayı kapladığından büyük kalır.
const TEX_SIZE = { rooms: 2048, models: 1024 };

function stale(src, dst) {
  if (FORCE || !fs.existsSync(dst)) return true;
  return fs.statSync(src).mtimeMs > fs.statSync(dst).mtimeMs;
}

function run(cmd, args) {
  execFileSync(cmd, args, { env, stdio: ['ignore', 'ignore', 'pipe'] });
}

function each(dir, ext, fn) {
  const d = path.join(SRC, dir);
  if (!fs.existsSync(d)) return;
  for (const f of fs.readdirSync(d).sort()) if (f.endsWith(ext)) fn(path.join(d, f), f.slice(0, -ext.length));
}

/** JPEG'in boyutları (dış araç gerektirmeden, SOF başlığından). */
function jpegSize(file) {
  const b = fs.readFileSync(file);
  let i = 2;
  while (i < b.length) {
    const m = b[i + 1], len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error('JPEG boyutu okunamadı: ' + file);
}

let made = 0;
for (const group of ['rooms', 'models']) {
  fs.mkdirSync(path.join(OUT, group), { recursive: true });
  each(group, '.glb', (src, name) => {
    const dst = path.join(OUT, group, `${name}.glb`);
    if (!stale(src, dst)) return;
    // Düğümler ayrı kalır (kapı kanadı gibi parçalar adıyla bulunur).
    run(gltf, ['optimize', src, dst, '--flatten', 'false', '--join', 'false', '--palette', 'false',
      '--instance', 'false', '--simplify', 'false', '--texture-compress', 'ktx2',
      '--texture-size', String(TEX_SIZE[group])]);
    made++;
    console.log(`model  ${group}/${name}.glb  ${(fs.statSync(dst).size / 1e6).toFixed(2)} MB`);
  });
}

fs.mkdirSync(path.join(OUT, 'tex'), { recursive: true });
each('tex', '.jpg', (src, name) => {
  const dst = path.join(OUT, 'tex', `${name}.ktx2`);
  if (!stale(src, dst)) return;
  // Kenarları 2'nin kuvveti olmayan dokular en yakın kuvvete getirilir (tekrar eden dokular için gerekli).
  const [w, h] = jpegSize(src);
  const pot = (n) => 2 ** Math.round(Math.log2(n));
  const args = ['--t2', '--encode', 'etc1s', '--clevel', '2', '--qlevel', '160', '--genmipmap', '--assign_oetf', 'srgb'];
  if (pot(w) !== w || pot(h) !== h) args.push('--resize', `${pot(w)}x${pot(h)}`);
  run('toktx', [...args, dst, src]);
  made++;
  console.log(`doku   tex/${name}.ktx2  ${(fs.statSync(dst).size / 1e3).toFixed(0)} KB`);
});

for (const [dir, ext] of [['ui', '.png'], ['fonts', '.ttf']]) {
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  each(dir, ext, (src, name) => {
    const dst = path.join(OUT, dir, name + ext);
    if (!stale(src, dst)) return;
    fs.copyFileSync(src, dst);
    made++;
  });
}

fs.mkdirSync(path.join(OUT, 'audio'), { recursive: true });
each('audio', '.wav', (src, name) => {
  const dst = path.join(OUT, 'audio', `${name}.mp3`);
  if (!stale(src, dst)) return;
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error(`ffmpeg yok; ${name}.wav çevrilmedi.`); return; }
  run('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, '-codec:a', 'libmp3lame', '-b:a', '96k', dst]);
  made++;
});

let total = 0;
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else total += fs.statSync(p).size; } };
walk(OUT);
console.log(`${made} dosya işlendi; varlıkların toplamı ${(total / 1e6).toFixed(1)} MB`);
