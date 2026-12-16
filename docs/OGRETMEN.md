# Öğretmen için kılavuz

## Oyun nerede?

- Öğrencilerin oynadığı adres: **https://sengularslanozvatan.github.io/sekiz-yildiz/**
- Telefonda, tablette ve bilgisayarda tarayıcıdan açılır; kurulum gerekmez. İlk açılışta yaklaşık 20 MB indirilir.
- İlerleme o cihazın tarayıcısında saklanır. Gizli sekmede oynanırsa ya da tarayıcı verisi silinirse kaybolur.

## Claude ile değişiklik yapmak

1. Tabletten **claude.ai/code** adresini açın (Claude uygulamasında "Code" bölümü de olur) ve bu depoyu seçin:
   `sengularslanozvatan/sekiz-yildiz`.
2. İsteğinizi Türkçe yazın. Örnekler:
   - "Rufeyde'nin odasındaki ikinci kaydın metnini şöyle değiştir: …"
   - "Sutayta'nın odasındaki terazi bulmacasını biraz zorlaştır."
   - "Giriş ekranındaki alt başlığı değiştir."
3. Claude değişikliği ayrı bir dalda yapar ve bir **önizleme adresi** verir:
   `https://sengularslanozvatan.github.io/sekiz-yildiz/onizleme/<dal-adı>/`. Gönderimden birkaç dakika sonra açılır.
4. Önizlemede oyunu deneyin. Beğenirseniz Claude'dan bir "pull request" (birleştirme isteği) açmasını isteyin; ardından
   github.com'da deponun **Pull requests** sekmesinde isteği açıp **Merge** düğmesine basın. Öğrencilerin adresi birkaç
   dakika içinde güncellenir. (Birleştirmeyi siz yaparsınız; Claude `main`'e kendisi geçiremez.)

Kişiler hakkındaki bilgiler (kayıtlar) yalnızca sizin verdiğiniz bilgilerden oluşur. Claude yeni bir bilgi eklemez;
bir bilgiyi değiştirmek isterseniz metni ve kaynağını siz verin. Kaynağı zayıf kişilerde "Kaynaklara göre" ifadesi korunur.

## Öğrenci çalışırken

Öğrenci Claude'u sizin hesabınızdan ve sizin gözetiminizde kullanmalı. Claude'un yaptığı değişiklikler `main`'e siz onay
vermeden geçmez; önizlemede kontrol etmek sizin elinizde.

## Yeni model (Tripo)

Claude'a Tripo bağlantısı eklenmişse yeni bir oda ya da eşya modeli de ürettirebilirsiniz ("Sabuncuoğlu'nun odasına bir
doğum sandalyesi modeli ekle" gibi). Her model Tripo kredisi harcar (yaklaşık 40 kredi); Claude üretmeden önce size sorar.
