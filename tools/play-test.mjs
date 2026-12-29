#!/usr/bin/env node
// Otomatik oyun denemesi: oyunu görünmez bir Chrome'da açar ve baştan sona oynatır.
// Her odada bulmacanın adımlarını "çözümü göster" yoluyla tamamlar, kayıtları okur, mührü alır;
// sonunda sekiz mührü yıldıza basar ve sonuç ekranını bekler. Sayfada hata çıkarsa ya da bir oda
// takılırsa başarısız olur. Ekran görüntüleri: --out klasörü (varsayılan: test-ciktisi/).
//
// Kullanım: npm run test:play  (başka dil: npm run test:play -- --dil=en)
//                     (Chrome ya da Chromium kurulu olmalı; yolu CHROME ile verilebilir)

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.argv.find((a) => a.startsWith('--out='))?.slice(6) || path.join(ROOT, 'test-ciktisi'));
const MOBILE = process.argv.includes('--mobile');
const DIL = process.argv.find((a) => a.startsWith('--dil='))?.slice(6) || 'tr';
fs.mkdirSync(OUT, { recursive: true });

const CHROMES = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
const chromePath = CHROMES.find((p) => p && fs.existsSync(p));
if (!chromePath) { console.error('Chrome bulunamadı. CHROME=/yol/chrome ile verin.'); process.exit(1); }

const server = await createServer({ root: ROOT, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const url = `http://127.0.0.1:${server.config.server.port || server.httpServer.address().port}/`;
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(OUT, '.profil')}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', '--no-sandbox', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 60 && !ws; i++) {
  try { const j = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = j.find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch { /* Chrome açılıyor */ }
  if (!ws) await sleep(250);
}
await new Promise((r) => ws.addEventListener('open', r));
let id = 0;
const pend = {}, errors = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; }
  else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'değerlendirme hatası');
  return r.result?.result?.value;
};
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64')); };
const W = MOBILE ? 844 : 1280, H = MOBILE ? 390 : 720;

let ok = true;
try {
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: MOBILE });
  await send('Page.navigate', { url: url + '?dil=' + DIL });
  for (let i = 0; i < 240 && !(await ev("!document.getElementById('boot')").catch(() => false)); i++) await sleep(500);
  await ev("document.querySelector('.btn.primary').click()");
  await sleep(2500);
  await ev("document.querySelector('.modal .btn.primary').click()");
  await sleep(800);
  await shot('00-avlu');
  // sayfada çalışan yardımcılar
  await ev(`window.__t = {
    close() { let n = 0; for (let k = 0; k < 6; k++) { const b = document.querySelector('.modal .btn.primary'); if (!b) break; b.click(); n++; } return n; },
    go(i, x, z, yaw) { const p = __play, r = p.world.rooms[i]; const v = r.worldPt(new r.position.constructor(x, 0, z)); p.player.place(new __V2(v.x, v.z), r.rotation.y + yaw); },
  }; true`);
  const rooms = await ev('__play.world.rooms.map((r) => r.rid)');
  for (let i = 0; i < rooms.length; i++) {
    const log = await ev(`(async () => {
      const p = __play, w = p.world, r = w.rooms[${i}], steps = [];
      if (p.inFocus()) p.unfocus();
      w.openRoomDoor(${i}, false);
      __t.go(${i}, 0, -1.2, 0);
      await new Promise((res) => setTimeout(res, 400));
      for (let k = 0; k < 20 && !r.solved; k++) {
        const s = r.step(); steps.push(s);
        r.solveStep(p); __t.close();
        if (p.inFocus()) p.unfocus();
        await new Promise((res) => setTimeout(res, 150)); __t.close();
      }
      if (!r.solved) return { ok: false, steps, why: 'düzenek çözülmedi' };
      r.records.forEach((t) => { r.markRead(t.data.record); p._readRecord(r, t.data.record); __t.close(); });   // önceden okunmuş sayılır: okuma süresi beklenmez
      await new Promise((res) => setTimeout(res, 300)); __t.close();
      if (!r.innerOpen) r.tryOpenInner();
      if (r.step() !== 'seal') return { ok: false, steps, why: 'iç kapı açılmadı: ' + r.step() };
      await new Promise((res) => setTimeout(res, 1800));
      p._use(r.sealThing); __t.close();
      return { ok: r.step() === 'done', steps, why: r.step() };
    })()`);
    const good = log && log.ok;
    if (!good) ok = false;
    console.log(`${good ? 'TAMAM' : 'SORUN'}  ${rooms[i].padEnd(11)} adımlar: ${(log?.steps || []).join(' → ')}${good ? '' : '  · ' + log?.why}`);
    await shot(`${String(i + 1).padStart(2, '0')}-${rooms[i]}`);
  }
  // yıldız: sekiz mühür
  const star = await ev(`(async () => {
    const p = __play, w = p.world;
    __t.go(0, 0, 3.5, Math.PI); p.player.place(new __V2(0, 3.4), 0);
    if (p.run.seals.length !== 8) return 'mühür sayısı ' + p.run.seals.length;
    for (const s of w.slots) p._setSlot(s, s.owner);
    p._checkStar();
    await new Promise((res) => setTimeout(res, 5200));
    return document.querySelector('.result') ? 'sonuç ekranı' : 'sonuç ekranı açılmadı';
  })()`);
  console.log(`${star === 'sonuç ekranı' ? 'TAMAM' : 'SORUN'}  yıldız       ${star}`);
  if (star !== 'sonuç ekranı') ok = false;
  await shot('99-sonuc');
  if (DIL !== 'tr') {
    const miss = await ev('[...(window.__missing || [])]');
    if (miss.length) { ok = false; console.log('ÇEVİRİSİ EKSİK METİNLER (' + DIL + '):\n  ' + miss.join('\n  ')); }
    else console.log('TAMAM  çeviri       eksik metin yok (' + DIL + ')');
  }
} catch (e) {
  ok = false;
  console.error('Deneme yarıda kaldı:', e.message);
}
if (errors.length) { ok = false; console.error('Sayfa hataları:\n  ' + errors.slice(0, 10).join('\n  ')); }
console.log(ok ? `OYUN DENEMESİ TAMAM (görüntüler: ${OUT})` : 'OYUN DENEMESİ BAŞARISIZ');
ws.close();
chrome.kill();
await server.close();
process.exit(ok ? 0 : 1);
