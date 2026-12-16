#!/usr/bin/env node
// İçerik denetimi: src/data/game.json kurallara uyuyor mu?
//   • sekiz oda var; her odanın adı, başlığı, mührü, tanıtımı, ipuçları ve "opened" metni dolu
//   • her odada en az iki kayıt var; her kaydın başlığı ve metni dolu
//   • kaynağı zayıf kişilerde (hedge: true) kişiyle ilgili kayıtların en az ikisi ve "opened" metni "Kaynaklara göre" içerir
//   • ipuçları ikişer basamaklı
//   • her odanın sınıfı, görünüş ayarı, oda modeli ve mühür simgesi var
// Kullanım: npm run check   (sorun varsa çıkış kodu 1)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/game.json'), 'utf8'));
const specs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/rooms.json'), 'utf8'));
const index = fs.readFileSync(path.join(ROOT, 'src/rooms/index.js'), 'utf8');
const problems = [];
const bad = (m) => problems.push(m);
const HEDGE = /kaynaklara göre/i;

if (!Array.isArray(data.rooms) || data.rooms.length !== 8) bad(`Sekiz oda olmalı; ${data.rooms?.length ?? 0} var.`);
const ids = new Set();
for (const r of data.rooms || []) {
  const where = `Oda "${r.id}"`;
  if (ids.has(r.id)) bad(`${where} iki kez yazılmış.`);
  ids.add(r.id);
  for (const f of ['name', 'short', 'title', 'seal', 'brief', 'opened']) if (!String(r[f] || '').trim()) bad(`${where}: "${f}" boş.`);
  if (typeof r.hedge !== 'boolean') bad(`${where}: "hedge" true ya da false olmalı.`);
  const recs = r.records || [];
  if (recs.length < 2) bad(`${where}: en az iki kayıt olmalı.`);
  recs.forEach((x, i) => { if (!String(x.title || '').trim() || !String(x.text || '').trim()) bad(`${where}: ${i + 1}. kaydın başlığı ya da metni boş.`); });
  if (r.hedge) {
    const n = recs.filter((x) => HEDGE.test(x.text)).length;
    if (n < 2) bad(`${where}: kaynağı zayıf kişi; kayıtların en az ikisinde "Kaynaklara göre" olmalı (${n} var).`);
    if (!HEDGE.test(r.opened)) bad(`${where}: "opened" metninde "Kaynaklara göre" olmalı.`);
  }
  const hints = r.hints || {};
  if (!Object.keys(hints).length) bad(`${where}: ipucu yok.`);
  for (const [k, v] of Object.entries(hints)) if (!Array.isArray(v) || v.length < 2 || v.some((s) => !String(s).trim())) bad(`${where}: "${k}" ipucu iki dolu basamak içermeli.`);
  if (!specs[r.id]) bad(`${where}: src/data/rooms.json içinde ölçüleri yok.`);
  if (!new RegExp(`\\b${r.id}\\s*:`).test(index)) bad(`${where}: src/rooms/index.js içinde sınıfı ya da görünüş ayarı yok.`);
  for (const f of [`public/assets/rooms/room_${r.id}.glb`, `public/assets/ui/seal_${r.id}.png`, `src/rooms/${r.id}.js`]) {
    if (!fs.existsSync(path.join(ROOT, f))) bad(`${where}: ${f} dosyası yok.`);
  }
}
const order = data.slot_order || [];
if ([...order].sort().join() !== [0, 1, 2, 3, 4, 5, 6, 7].join()) bad('"slot_order" 0..7 sayılarını birer kez içermeli.');
for (const k of ['title', 'intro', 'rules', 'controls_touch', 'controls_desktop']) if (!String(data.texts?.[k] || '').trim()) bad(`texts.${k} boş.`);
const sh = data.star?.hints?.seals || [];
if (sh.length < 2) bad('Yıldızın (mühür yuvaları) iki ipucu olmalı.');

if (problems.length) {
  console.error('İÇERİKTE SORUN VAR:\n- ' + problems.join('\n- '));
  process.exit(1);
}
const recs = data.rooms.reduce((a, r) => a + r.records.length, 0);
console.log(`İÇERİK TAMAM: ${data.rooms.length} oda, ${recs} kayıt, kaynağı zayıf ${data.rooms.filter((r) => r.hedge).length} kişi.`);
