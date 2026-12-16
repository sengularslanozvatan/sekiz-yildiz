# Oda bulmacası yazma kılavuzu (geliştirici notu)

Bu belge, `src/rooms/<kimlik>.js` dosyalarındaki oda bulmacalarını yazarken bilinmesi gerekenleri toplar.
Örnek olarak `src/rooms/rufeyde.js` dosyasına bakın; bütün kalıplar orada kullanılmıştır.

## Eksenler

- three.js, Y yukarı. Oda ekseni: avludan girilen kapının eşiği orijinde, oda **-Z** yönünde uzanır
  (`z: -5.2..0`), `x: -2.7..2.7`. Tavan yaklaşık 3.1 m.
- Tripo'nun kesit oda modeli (iki duvar ve zemin) arka köşeye oturur. `this.cp(x, y, z)` köşe modelinin
  kendi ekseninden (en küçük köşe 0,0,0; ölçüler `src/data/rooms.json`) oda eksenine çevirir.
  `flip: true` olan odalarda köşe arka sağdadır ve model -90° döndürülmüştür; `cp` bunu hesaba katar.
- Yürüme engelleri: `this.block(x0, z0, x1, z1)` (oda ekseninde kutu), `this.blockC(...)` (köşe ekseninde),
  `this.blockCircle(x, z, r)`.
- `this.worldPt(v)` oda eksenindeki noktayı dünyaya çevirir (yakın çekim kamerası ve `thing.stand` dünya ekseni ister).

## Odanın yaşam döngüsü (Room sınıfı, src/world/room.js)

| Yöntem | Ne zaman | Ne yapar |
| --- | --- | --- |
| `prepare()` | duvarlardan önce | duvar boşlukları (`this.wallHoles`), kodla yapılan kapının yeri (`this.spec.inner`) |
| `buildPuzzle()` | kurulumda | eşyalar, dokunulabilir nesneler, bulmacanın durumu |
| `recordSpot(i)` | kurulumda | i. kayıt tomarının yeri: `[Vector3 (oda ekseni), yatay açı (derece)]` |
| `use(t, ui)` | nesneye dokunulunca | kayıt, iç kapı ve mühür dışındaki nesneler |
| `useInner(ui)` | iç kapıya dokunulunca | isteğe bağlı; anahtarla açılan kapılar için. `true` dönerse kapının varsayılan davranışı çalışmaz |
| `puzzleStep()` | ipucu sorulunca | şu anki adımın adı; `src/data/game.json`'daki `hints` anahtarlarıyla aynı olmalı |
| `puzzleThings()` | ikinci ipucunda | parlayacak nesneler |
| `solveStep(ui)` | "Çözümü göster" | şu anki adımı oyuncu yerine tamamlar |
| `saveExtra()` / `loadExtra(d)` | kayıt | bulmacanın durumu (JSON) |
| `tick(dt, t)` | her kare (oda görünürken) | canlandırmalar |

Düzenek çözülünce `this.setSolved()` çağrılır; kayıtların hepsi okunmuşsa iç kapı açılır, ardındaki nişte mühür durur.

## Yapı taşları (src/core/kit.js, `import * as K`)

- `K.model(ad, [genişlik, yükseklik, derinlik])`: Tripo modeli; 0 verilen eksen orantılı ölçeklenir. Önü +Z'ye bakar.
  Modeller: astro, basin, bookcase, column, cot, couch, door, fountain, lantern, pedestal, portal, scroll, table, tree,
  easel (yazı tahtası), lectern (rahle), instruments (alet kutusu), globe (gök küresi).
- `K.mat(doku, metre, renk)`: dokulu malzeme. Dokular: `src/rooms/index.js` içindeki TEXTURES listesi.
- `K.colorMat(renk, {metal, glow})`, `K.unlit(renk, doku, {add, opacity})`.
- `K.box(x, y, z, tabanaDoğruKarar)`, `K.lathe([[yarıçap, y], ...])`, `K.ring(r0, r1, kalınlık)`, `K.plane(çokgen)`.
- `K.label(metin, genişlik, {size, lineH, color, outline, maxLines})`: 3B yazı levhası (+Z'ye bakar).
- `K.canvasTex(w, h, (g, w, h) => {...})`: tuvale çizilmiş doku (bulmaca levhaları, çizimler).
- `K.blob(yarıçap)`: yere düşen yumuşak gölge.
- `this.put(nesne, konum, yatayAçıDerece)`: odaya ekler.
- `this.thing(anahtar, başlık, [x, y, z], konum, fiil)`: dokunulabilir nesne. `t.reach` (uzanma), `t.stand` (dünya
  ekseninde duruş noktası), `t.data`, `t.part = true` (yalnızca yakın çekimde seçilir), `t.setEnabled(bool)`.
- `this.light(konum, renk, güç, menzil)`: ışık tanımı; `L.intensity` değiştirilebilir (gerçek ışıklar dünya tarafından atanır).
- `this.world.tween(nesne, 'özellik', hedef, saniye, bitince)`: yumuşak geçiş.
- `this.world.assets.image('care_marks')`: arayüz görselleri.

## Ekran (ui) işlevleri

`use(t, ui)` ve `solveStep(ui)` içindeki `ui`:

- `ui.toast(metin, saniye)`, `ui.info(başlık, metin, kapanınca)`, `ui.card(başlık, metin, {note, hedge, onClose})`
- `ui.choose(başlık, soru, seçenekler, (i) => ...)` (vazgeçilirse -1); seçenekler metin ya da `{text, img}`
- `ui.sequence(başlık, soru, seçenekler, adet, (sıra) => ...)`
- `ui.wrong(metin)`: yanlış deneme (−10 sn), `ui.give(id, başlık, simge, this.rid)`: envantere ekler
- `ui.focus({pos, look, onTap, panel, onExit, free})`: kamerayı bulmacanın önüne götürür. `pos` ve `look` **dünya**
  ekseninde (`this.worldPt(...)`). `onTap(thing)` yalnızca `part = true` olan nesneler için çağrılır. `panel` alt kısımda
  gösterilen bir DOM öğesidir (düğmeler için `el`, `button` yardımcıları: `src/ui/dom.js`). `ui.unfocus()`, `ui.inFocus()`.
- Envanter: `run.hasItem(id)`, `run.removeItem(id)`, `run.itemsWith(önek)` (`import { run } from '../game/run.js'`).
- Ses: `sfx.play('ok' | 'bad' | 'found' | 'clunk' | 'unlock' | 'tap' | 'tick' | 'star' | 'whoosh' | 'win', perde)`.

## İçerik kuralları

Kayıt metinleri, odanın tanıtımı, ipuçları ve "opened" metni `src/data/game.json` içindedir; bulmaca kodu bunları
değiştirmez. Bulmacanın içindeki metinler (levha, kâğıt, seçenek) kişiler hakkında **yeni bilgi içermez**; yalnızca
kayıtlardaki bilgilere dayanır. Kaynağı zayıf kişilerde (`hedge: true`) kişiyle ilgili her cümle "Kaynaklara göre" ile kurulur.
