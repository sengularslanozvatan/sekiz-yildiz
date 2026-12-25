#!/usr/bin/env node
// Oyunun ses efektlerini sfxr ile üretir. sfxr.me sitesinin kullandığı motor (jsfxr, kamu malı / Unlicense) budur.
// Her sesin ayarları aşağıda; çıktı assets_src/audio/<ad>.wav ve tools/sfx-paylasim.txt (sfxr.me bağlantıları).
// Bir sesi değiştirmek için: sfx-paylasim.txt'deki bağlantıyı sfxr.me'de aç, beğenene kadar oynat, ayarları buraya yaz.
// Kullanım: node tools/make-sfx.mjs   sonra: ffmpeg ile mp3 (ya da node tools/build-assets.mjs)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { sfxr, Params } = require('jsfxr');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets_src', 'audio');

const SQUARE = 0, SINE = 2, NOISE = 3;
// Yumuşak, kulağı yormayan sesler: çoğu sinüs, yüksek frekanslar alçak geçiren süzgeçle kısılır.
const SOUNDS = {
  // dokunma ve seçme: kısa, yumuşak bir tık
  tap: { wave_type: SINE, p_base_freq: 0.42, p_env_sustain: 0.07, p_env_decay: 0.2, p_lpf_freq: 0.7, sound_vol: 0.35 },
  // kadran ya da sayı değişimi
  tick: { wave_type: SQUARE, p_duty: 0.5, p_base_freq: 0.55, p_env_sustain: 0.04, p_env_decay: 0.12, p_lpf_freq: 0.45, sound_vol: 0.25 },
  // ağır bir şey yerine oturur (kese, harf, mühür)
  clunk: { wave_type: NOISE, p_base_freq: 0.18, p_freq_ramp: -0.15, p_env_sustain: 0.1, p_env_decay: 0.32, p_env_punch: 0.4, p_lpf_freq: 0.35, p_lpf_ramp: -0.1, sound_vol: 0.45 },
  // tomar ya da eşya bulundu: yukarı çıkan iki nota
  found: { wave_type: SINE, p_base_freq: 0.36, p_arp_mod: 0.32, p_arp_speed: 0.62, p_env_sustain: 0.12, p_env_decay: 0.38, p_env_punch: 0.25, p_lpf_freq: 0.8, sound_vol: 0.4 },
  // doğru cevap: parlak ve kısa yükseliş
  ok: { wave_type: SINE, p_base_freq: 0.4, p_freq_ramp: 0.18, p_arp_mod: 0.22, p_arp_speed: 0.55, p_env_sustain: 0.1, p_env_decay: 0.3, p_env_punch: 0.3, p_lpf_freq: 0.85, sound_vol: 0.4 },
  // yanlış cevap: aşağı inen, boğuk bir ses
  bad: { wave_type: SQUARE, p_duty: 0.5, p_base_freq: 0.3, p_freq_ramp: -0.22, p_env_sustain: 0.1, p_env_decay: 0.28, p_lpf_freq: 0.3, p_vib_strength: 0.15, p_vib_speed: 0.5, sound_vol: 0.3 },
  // kilit açıldı: tekrar eden, yükselen tıkırtı
  unlock: { wave_type: SQUARE, p_duty: 0.35, p_base_freq: 0.3, p_freq_ramp: 0.12, p_repeat_speed: 0.6, p_env_sustain: 0.4, p_env_decay: 0.5, p_lpf_freq: 0.42, p_pha_offset: 0.1, sound_vol: 0.3 },
  // kapı açılırken hava sesi
  whoosh: { wave_type: NOISE, p_base_freq: 0.5, p_freq_ramp: -0.12, p_env_attack: 0.12, p_env_sustain: 0.15, p_env_decay: 0.35, p_hpf_freq: 0.15, p_hpf_ramp: 0.05, p_lpf_freq: 0.5, sound_vol: 0.3 },
  // mühür alındı ya da yıldıza basıldı: çan gibi
  star: { wave_type: SINE, p_base_freq: 0.5, p_arp_mod: 0.45, p_arp_speed: 0.5, p_env_sustain: 0.2, p_env_decay: 0.55, p_env_punch: 0.35, p_vib_strength: 0.05, p_vib_speed: 0.6, p_lpf_freq: 0.9, sound_vol: 0.38 },
  // oyun bitti: uzun, tekrar eden yükseliş
  win: { wave_type: SINE, p_base_freq: 0.32, p_freq_ramp: 0.1, p_repeat_speed: 0.42, p_arp_mod: 0.3, p_arp_speed: 0.6, p_env_sustain: 0.5, p_env_decay: 0.6, p_env_punch: 0.2, p_lpf_freq: 0.85, sound_vol: 0.4 },
};

// Her sesin hedef ortalama düzeyi (dB): eski seslerden 2 dB kadar yumuşak; telefonda müziğin üstünde duyulur.
const LEVEL = { tap: -15, tick: -18, clunk: -18, found: -16, ok: -15.5, bad: -16, unlock: -18, whoosh: -20, star: -17, win: -18.5 };

const links = [];
for (const [name, cfg] of Object.entries(SOUNDS)) {
  const p = new Params();
  Object.assign(p, { sample_rate: 44100, sample_size: 16 }, cfg);
  const wave = sfxr.toWave(p);
  const raw = path.join(OUT, `${name}.raw.wav`), dst = path.join(OUT, `${name}.wav`);
  fs.writeFileSync(raw, Buffer.from(wave.wav));
  // düzeyi ayarla (tepe −1 dB'yi geçmesin)
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const mean = +(/mean_volume: (-?[\d.]+)/.exec(r.stderr)?.[1] ?? -20), peak = +(/max_volume: (-?[\d.]+)/.exec(r.stderr)?.[1] ?? 0);
  const gain = Math.min(LEVEL[name] - mean, -1 - peak);
  spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${gain.toFixed(2)}dB`, dst]);
  fs.rmSync(raw);
  links.push(`${name}: https://sfxr.me/#${sfxr.b58encode(p)}`);
}
fs.writeFileSync(path.join(ROOT, 'tools', 'sfx-paylasim.txt'), '# sfxr.me bağlantıları (her sesi sitede açıp dinlemek ve değiştirmek için)\n' + links.join('\n') + '\n');
console.log(`${links.length} ses yazıldı: ${Object.keys(SOUNDS).join(', ')}`);
