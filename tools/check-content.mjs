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
const specs = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/rooms.json'), 'utf8'));
const index = fs.readFileSync(path.join(ROOT, 'src/rooms/index.js'), 'utf8');
const problems = [];
let bad;
// Her dilin oyun dosyası ve "Kaynaklara göre"nin o dildeki karşılığı
const LANGS = [
  ['tr', 'src/data/game.json', /kaynaklara göre/i, 'Kaynaklara göre'],
  ['en', 'src/data/game.en.json', /according to sources/i, 'According to sources'],
  ['ar', 'src/data/game.ar.json', /وفقًا للمصادر|بحسب المصادر/, 'وفقًا للمصادر'],
];
const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/game.json'), 'utf8'));
let data = base;
const checked = [];
for (const [code, file, HEDGE, HW] of LANGS) {
if (!fs.existsSync(path.join(ROOT, file))) continue;
data = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
if (data._taslak) { console.log(`(${code}: çeviri taslak, denetlenmedi)`); continue; }
bad = (m) => problems.push(`[${code}] ${m}`);
checked.push(code);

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
    if (n < 2) bad(`${where}: kaynağı zayıf kişi; kayıtların en az ikisinde "${HW}" olmalı (${n} var).`);
    if (!HEDGE.test(r.opened)) bad(`${where}: "opened" metninde "${HW}" olmalı.`);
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
if (code !== 'tr') {
  // Çeviri Türkçe dosyayla aynı yapıda olmalı: aynı odalar, aynı sayıda kayıt, aynı ipuçları, aynı "hedge"
  for (const b of base.rooms) {
    const r = (data.rooms || []).find((x) => x.id === b.id);
    if (!r) { bad(`Oda "${b.id}" çeviride yok.`); continue; }
    if (r.hedge !== b.hedge) bad(`Oda "${b.id}": "hedge" Türkçe dosyadakiyle aynı olmalı.`);
    if ((r.records || []).length !== b.records.length) bad(`Oda "${b.id}": kayıt sayısı Türkçe dosyadakiyle aynı olmalı.`);
    if (Object.keys(r.hints || {}).sort().join() !== Object.keys(b.hints).sort().join()) bad(`Oda "${b.id}": ipucu adları Türkçe dosyadakiyle aynı olmalı.`);
    if (/[çğışöüÇĞİŞÖÜ]/.test(JSON.stringify([r.name, r.records, r.opened, r.brief, r.hints]).replace(/Sabuncuoğlu|Şerefeddin/g, ''))) bad(`Oda "${b.id}": çeviride Türkçe metin kalmış görünüyor.`);
  }
}
}

if (problems.length) {
  console.error('İÇERİKTE SORUN VAR:\n- ' + problems.join('\n- '));
  process.exit(1);
}
const recs = base.rooms.reduce((a, r) => a + r.records.length, 0);
const langs = checked.join(', ');
console.log(`İÇERİK TAMAM: ${base.rooms.length} oda, ${recs} kayıt, kaynağı zayıf ${base.rooms.filter((r) => r.hedge).length} kişi (diller: ${langs}).`);
