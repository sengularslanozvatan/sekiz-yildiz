// Sekiz odanın sınıfları ve görünüş ayarları. Oda sırası src/data/game.json'daki "rooms" sırasıdır;
// avluda k = 0 kuzeyde, saat yönünde dizilir.
//
// Görünüş ayarları: wall [doku, metre], floor [doku, metre], flip (köşe modeli arka sağda),
// lamp [x, z] tavan lambasının yeri, lampEnergy/fillEnergy ışık gücü, bands duvar şeritleri.

import { Rufeyde } from './rufeyde.js';
import { Sifa } from './sifa.js';
import { Zeyneb } from './zeyneb.js';
import { Mecritiyye } from './mecritiyye.js';
import { Meryem } from './meryem.js';
import { Lubna } from './lubna.js';
import { Sutayta } from './sutayta.js';
import { Cerrah } from './cerrah.js';

export const ROOM_CLASSES = {
  rufeyde: Rufeyde,
  sifa: Sifa,
  zeyneb: Zeyneb,
  mecritiyye: Mecritiyye,
  meryem: Meryem,
  lubna: Lubna,
  sutayta: Sutayta,
  cerrah: Cerrah,
};

export const STYLES = {
  rufeyde: { wall: ['wall_rufeyde', 2.0], floor: ['floor_rufeyde', 1.8], lamp: [1.0, -1.5] },
  sifa: { wall: ['wall_sifa', 3.0], floor: ['floor_sifa', 1.8], flip: true, lamp: [-1.1, -1.6],
    bands: [{ tex: 'wood_dark', tile: 2.0, y0: 0, y1: 0.72, tint: 0xffdbb8 }] },
  zeyneb: { wall: ['wall_zeyneb', 2.0], floor: ['floor_zeyneb', 1.9], lamp: [1.0, -1.7],
    bands: [{ tex: 'wood_warm', tile: 1.0, y0: 0, y1: 0.84 }] },
  mecritiyye: { wall: ['wall_fatima', 3.67], floor: ['floor_meryem', 1.8], lamp: [0.9, -1.6], lampEnergy: 1.6,
    bands: [{ tex: 'tile_fatima', tile: 2.4, y0: 0, y1: 1.05, vFit: true }] },
  meryem: { wall: ['wall_meryem', 2.1], floor: ['floor_meryem', 1.8], flip: true, lamp: [-0.6, -1.5], lampEnergy: 1.7, fillEnergy: 0.9 },
  lubna: { wall: ['wall_lubna', 2.0], floor: ['floor_lubna', 3.0], lamp: [1.1, -1.3],
    bands: [{ tex: 'stone_lubna', tile: 1.9, y0: 0, y1: 0.86 }, { tex: 'frieze_lubna', tile: 3.74, y0: -0.42, y1: -0.14, vFit: true }] },
  sutayta: { wall: ['wall_sutayta', 2.0], floor: ['floor_sutayta', 1.9], flip: true, lamp: [-1.0, -1.5], lampEnergy: 1.6 },
  cerrah: { wall: ['wall_cerrah', 2.2], floor: ['floor_marble', 1.5], lamp: [0.9, -1.7], lampEnergy: 1.6,
    bands: [{ tex: 'tile_cerrah', tile: 2.4, y0: 0.9, y1: 1.5, vFit: true }] },
};

/** Oyunun açılışında indirilecek dokular ve modeller. */
export const TEXTURES = ['astro_plate', 'astro_ring', 'floor_court', 'floor_lubna', 'floor_marble', 'floor_meryem', 'floor_rufeyde',
  'floor_sifa', 'floor_sutayta', 'floor_zeyneb', 'frieze_lubna', 'linen', 'rug_blue', 'rug_red', 'stone_lubna', 'stone_slab',
  'tile_fatima', 'tile_cerrah', 'wall_court', 'wall_fatima', 'wall_lubna', 'wall_meryem', 'wall_rufeyde', 'wall_sifa', 'wall_sutayta',
  'wall_zeyneb', 'wall_cerrah', 'wood_dark', 'wood_warm'];
export const MODELS = ['astro', 'basin', 'bookcase', 'column', 'cot', 'couch', 'door', 'fountain', 'lantern', 'pedestal', 'portal',
  'scroll', 'table', 'tree', 'easel', 'lectern', 'instruments', 'globe'];
export const IMAGES = ['care_marks', 'jar_marks', 'seal_rufeyde', 'seal_sifa', 'seal_zeyneb', 'seal_mecritiyye', 'seal_meryem',
  'seal_lubna', 'seal_sutayta', 'seal_cerrah'];
