#!/usr/bin/env node
// Çeviri denetimi: kaynaktaki _t('...') metinlerini toplar, src/data/i18n/<dil>.json'da eksik olanları gösterir.
// Kullanım: node tools/i18n-keys.mjs            (eksikleri listeler, varsa çıkış kodu 1)
//           node tools/i18n-keys.mjs --write    (eksik anahtarları boş değerle dosyalara ekler, artık kullanılmayanları siler)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'ar'];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

export function sourceKeys() {
  const keys = new Set();
  const re = /_t\(\s*(["'])((?:\\.|(?!\1)[^\\])*)\1/g;
  for (const f of walk(path.join(ROOT, 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(re)) {
      const body = m[1] === '"' ? m[2] : m[2].replace(/\\'/g, "'").replace(/"/g, '\\"');
      keys.add(JSON.parse(`"${body}"`));
    }
  }
  return keys;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const keys = sourceKeys();
  const write = process.argv.includes('--write');
  let missing = 0;
  for (const L of LANGS) {
    const file = path.join(ROOT, 'src/data/i18n', `${L}.json`);
    const dict = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    const miss = [...keys].filter((k) => !dict[k]);
    missing += miss.length;
    console.log(`${L}: ${keys.size} metin, ${miss.length} eksik`);
    if (!write) for (const k of miss.slice(0, 40)) console.log('   - ' + k);
    if (write) {
      const out = {};
      for (const k of [...keys].sort((a, b) => a.localeCompare(b, 'tr'))) out[k] = dict[k] || '';
      fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
    }
  }
  if (!write && missing) process.exitCode = 1;
}
