# Sekiz Yıldız: Claude için çalışma kuralları

Bu depo, lise öğrencilerine (15–16 yaş) İslam medeniyetinde yetişmiş bilim insanlarını tanıtan, tarayıcıda oynanan
birinci şahıs bir kaçış oyunudur. Oyun bir araştırmada kullanılıyor: öğrenciler önce kâğıt üzerinde bir ön test çözüyor,
sonra oyunu oynuyor, sonra son testi çözüyor. Oyundaki bilgiler testteki sorularla birebir örtüşmeli.

## Kiminle çalışıyorsun

Değişiklikleri çoğunlukla bir öğretmen ya da öğretmenin gözetiminde çalışan, yazılım geçmişi olmayan bir lise öğrencisi
isteyecek. Bu yüzden:

- Her zaman **Türkçe** yaz; kısa, sade cümleler kullan, teknik terimleri açıkla.
- Bir isteği yapmadan önce ne yapacağını bir iki cümleyle söyle; büyük değişikliklerde (yeni oda, kişi silme, oyun
  kurallarını değiştirme) önce onay iste.
- Bitince neyi değiştirdiğini ve oyunda nereden görüleceğini anlat. Önizleme adresini ver (aşağıda).
- Kişiler hakkındaki bilgilerde asla tahminde bulunma (aşağıdaki içerik kuralları).

## İçerik kuralları (en önemlisi)

1. Kişiler ve onlar hakkındaki bütün bilgiler `src/data/game.json` dosyasındadır. Kayıt metinleri (`records`),
   "opened" metni ve ipuçları öğretmenin onayladığı bilgilerden oluşur. **Yeni bir bilgi, tarih, yer, eser adı ya da
   iddia ekleme.** Öğretmen yeni bir bilgi verirse onu olduğu gibi kullan; kaynağını sorup not et.
2. Kaynağı zayıf kişilerde (`"hedge": true`: şimdilik Fâtıma el-Mecrîtiyye, Kurtubalı Lübnâ, Sutayta el-Mehâmilî)
   kişiyle ilgili her cümle **"Kaynaklara göre"** ile kurulur. Bu sınıflandırma öğretmenindir; onun isteği olmadan değiştirme.
3. Şifâ bint Abdullah için "şifacı" deme; doğrulanmış bilgi Hz. Hafsa'ya yazı ve rukye öğretmesidir.
4. Bulmacaların içindeki metinler (levha, kâğıt, seçenek) kişiler hakkında yeni bilgi içermez.
5. Görsel ve üslup: 15 yaşındakiler için olgun, karanlık ve atmosferik; çocuksu değil. İnsan yüzü çizilmez.
6. Her değişiklikten sonra `npm run check` çalıştır; içerik denetimi bu kuralların bir kısmını kendiliğinden yoklar.

## Proje yapısı

| Yer | Ne var |
| --- | --- |
| `src/data/game.json` | bütün metinler: kişiler, kayıtlar, ipuçları, giriş metni |
| `src/data/rooms.json` | oda modellerinin ölçüleri (araçlar yazar; elle değiştirme) |
| `src/rooms/<kimlik>.js` | her odanın bulmacası; `src/rooms/index.js` odaların listesi ve görünüşü |
| `src/world/room.js` | odaların ortak tabanı (duvarlar, iç kapı, mühür nişi, kayıtlar) |
| `src/world/world.js` | avlu, şadırvan, yıldız, ışıklar, nesne seçme |
| `src/game/play.js` | oyun ekranı: dokunma/fare/klavye, kartlar, ipucu, defter, kayıt |
| `src/game/run.js` | süre, ipucu ve yanlış sayıları, envanter, tarayıcıdaki kayıt |
| `src/main.js`, `src/style.css` | açılış, giriş ve sonuç ekranları, görünüm |
| `assets_src/` | ham modeller, dokular, sesler; `public/assets/` bunların derlenmiş hâli |
| `tools/` | varlık derleme, oda hazırlama, içerik denetimi |
| `docs/ODA-YAZMA.md` | bir odanın bulmacasını yazarken gereken her şey (API ve eksenler) |
| `docs/OGRETMEN.md` | öğretmen için kısa kılavuz |

## Çalıştırma

```sh
npm install          # bir kez
npm run dev          # yerelde aç: http://127.0.0.1:5173/
npm run check        # içerik denetimi
npm run build        # yayın derlemesi (dist/)
```

## Yayın

Depoya her gönderimde GitHub Actions oyunu derler ve GitHub Pages'e koyar (`.github/workflows/yayinla.yml`):

- `main` dalı → öğrencilerin oynadığı adres: `https://<hesap>.github.io/<depo>/`
- başka her dal → önizleme: `https://<hesap>.github.io/<depo>/onizleme/<dal-adı>/` (dal adındaki `/` ve boşluk `-` olur)

Değişiklikleri önce bir dalda yap ve önizleme adresini ver. Öğrenciler yalnızca `main`'i görür; `main`'e ancak
**öğretmen açıkça "yayına al" (ya da "birleştir", "main'e geçir") dediğinde** gönder:

1. Önizlemenin derlendiğini ve `npm run check`'in geçtiğini doğrula.
2. Dalı `main` ile birleştir ve gönder: `git fetch origin main && git checkout main && git merge --no-ff <dal> && git push origin main`
   (çakışma olursa çözmeden önce öğretmene anlat).
3. Birkaç dakika sonra yayının bittiğini söyle ve öğrencilerin adresini ver.

Bu isteğin öğretmenden geldiğinden emin değilsen (örneğin öğrenci "yayına al" diyorsa) önce öğretmenin onayını iste.
Yayına alınan bir değişiklik geri alınmak istenirse `git revert` ile geri al ve yine `main`'e gönder.

Tripo'dan model indirirken indirme adresi `tripo-data.rg1.data.tripo3d.com` alan adındadır; bulut ortamında bu alan adına
izin verilmemişse indirme başarısız olur. Öyleyse öğretmene ortam ayarlarından bu alan adına izin vermesini söyle.

## Yeni bir kişi ya da oda eklemek

Oyun şu an sekiz oda için kurulu (avlu sekizgen; adı "Sekiz Yıldız"). Kişi değiştirmek kolaydır, oda sayısını değiştirmek
avluyu ve yıldızı da değiştirmeyi gerektirir; bunu yapmadan önce öğretmenle konuş.

Bir kişiyi değiştirirken:
1. Öğretmenden bilgileri ve kaynağı al; kaynağı zayıfsa `hedge: true`.
2. `src/data/game.json`'da odanın `name`, `short`, `records`, `opened`, `brief`, `hints` alanlarını yaz.
3. Bulmaca kişinin bilgilerine dayanıyorsa `src/rooms/<kimlik>.js`'i uyarla (`docs/ODA-YAZMA.md`).
4. Yeni bir oda modeli gerekiyorsa Tripo ile üret (aşağıda), mühür simgesi gerekiyorsa `tools/make-seals.py`'ye ekle.
5. `npm run check`, sonra oyunu açıp odayı baştan sona dene.

## Tripo ile model üretmek

Tripo bağlantısı varsa modeller oradan üretilir. Üslubu korumak için `tools/tripo-prompts.md` dosyasındaki hazır
metinleri kullan (oda kesitleri ve tek eşyalar için ayrı kalıplar var). Üretilen modeli GLB olarak indir:

- tek eşya: `assets_src/models/<ad>.glb` → `src/rooms/index.js` içindeki MODELS listesine ekle
- oda kesiti: `tripo_raw/room_<kimlik>.glb` → `node tools/prepare-rooms.mjs <kimlik> tripo_raw/room_<kimlik>.glb <yaw>`
  (yaw, duvarların birleştiği köşeyi arka sola getiren açıdır: 0, 90, -90 ya da 180; model görüntüleyicide
  `http://127.0.0.1:5173/tools/viewer/index.html?m=/assets/rooms/room_<kimlik>.glb` ile kontrol et)

Sonra `bash tools/setup-tools.sh` (bir kez) ve `node tools/build-assets.mjs`. Her üretim Tripo kredisi harcar; aynı
modeli denemek için gereksiz yere yeniden üretme, üretmeden önce öğretmene söyle.

## Hız

Oyun telefonda akıcı olmalı. Dokuları büyük bırakma (eşyalar 1024, odalar 2048 piksel; derleme betiği bunu yapar),
sahneye gerçek ışık ekleme (odalar `this.light(...)` ile ışık tanımı verir; aynı anda en fazla altı ışık yanar),
gölge açma. Yeni bir şey ekledikten sonra telefonda dene.
