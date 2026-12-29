#!/usr/bin/env python3
"""Mühür simgelerini çizer (eskilerle aynı kabartma üslupta): kandil (Rüfeyde), kalem (Şifâ), küre (Fâtıma el-Mecrîtiyye),
usturlap (Meryem), pergel (Lübnâ) ve cerrahi kitabı (Sabuncuoğlu'nun kadın cerrahları).
Göz ve terazi elle çizilmiş eski simgelerdir. Kullanım: python3 tools/make-seals.py
Sonra: node tools/build-assets.mjs (assets_src/ui → public/assets/ui)"""
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "assets_src" / "ui"
INK = (52, 30, 14, 255)

def canvas():
    return Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))

def emboss(im):
    a = np.array(im.copy())
    a[..., :3] = (236, 205, 150)
    a[..., 3] = (a[..., 3] * 0.55).astype(np.uint8)
    base = canvas()
    base.alpha_composite(Image.fromarray(a), (10, 12))
    base.alpha_composite(im)
    return base.resize((256, 256), Image.LANCZOS)

def pt(cx, cy, r, deg):
    a = math.radians(deg)
    return (cx + r * math.cos(a), cy + r * math.sin(a))

def reed_pen():
    """Kalem: eğik kamış kalem, kesik ucu, mürekkep hokkası ve yazı çizgileri."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK
    # hokka
    d.rounded_rectangle([(150, 650), (390, 860)], radius=40, outline=c, width=40)
    d.rectangle([(200, 600), (340, 660)], fill=c)
    # kamış kalem: hokkadan sağ üste
    a, b = (300, 640), (800, 150)
    d.line([a, b], fill=c, width=56)
    # kalemin kesik ucu (hokkanın içinde, sivri)
    d.polygon([(268, 672), (332, 608), (250, 700)], fill=c)
    for t in (0.3, 0.55, 0.8):        # kamış boğumları
        x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        d.line([(x - 42, y - 42), (x + 42, y + 42)], fill=c, width=18)
    # yazı satırları
    for y, x0, x1 in [(760, 470, 880), (850, 470, 820)]:
        d.line([(x0, y), (x1, y)], fill=c, width=26)
    d.arc([(560, 690), (660, 790)], 0, 180, fill=c, width=22)
    return emboss(im)

def globe():
    """Küre: ayaklı gök küresi, eğik ekliptik kuşağı, meridyen halkası ve yıldızlar."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK
    cx, cy, r = 512, 430, 250
    d.ellipse([(cx - r, cy - r), (cx + r, cy + r)], outline=c, width=44)
    d.ellipse([(cx - r - 50, cy - r - 50), (cx + r + 50, cy + r + 50)], outline=c, width=22)   # meridyen halkası
    band = Image.new("RGBA", im.size, (0, 0, 0, 0)); bd = ImageDraw.Draw(band)
    bd.ellipse([(cx - r + 20, cy - 70), (cx + r - 20, cy + 70)], outline=c, width=26)        # ekliptik
    band = band.rotate(-23, center=(cx, cy), resample=Image.BICUBIC)
    im.alpha_composite(band)
    d = ImageDraw.Draw(im)
    for (x, y, s) in [(430, 300, 20), (600, 330, 16), (455, 545, 16), (620, 520, 20), (520, 420, 14)]:
        d.polygon([(x, y - s * 2), (x + s * 0.6, y), (x, y + s * 2), (x - s * 0.6, y)], fill=c)
        d.polygon([(x - s * 2, y), (x, y - s * 0.6), (x + s * 2, y), (x, y + s * 0.6)], fill=c)
    d.line([(cx, cy + r + 50), (cx, 800)], fill=c, width=44)                                   # ayak
    d.polygon([(370, 870), (654, 870), (600, 800), (424, 800)], fill=c)
    return emboss(im)

def astrolabe():
    """Usturlap: askı halkası, taht (kürsü), dış halka ve derece çentikleri, örümcek ve alidad."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK
    cx, cy, r = 512, 560, 300
    d.ellipse([(472, 90), (552, 170)], outline=c, width=26)                   # askı halkası
    d.polygon([(430, 270), (594, 270), (560, 175), (464, 175)], fill=c)        # kürsü
    d.ellipse([(cx - r, cy - r), (cx + r, cy + r)], outline=c, width=46)
    for k in range(36):                                                       # derece çentikleri
        a = k * 10
        d.line([pt(cx, cy, r - 24, a), pt(cx, cy, r - (62 if k % 3 == 0 else 44), a)], fill=c, width=12)
    d.ellipse([(cx - 175, cy - 175), (cx + 175, cy + 175)], outline=c, width=18)  # ekliptik halkası
    d.arc([(cx - 220, cy - 120), (cx + 220, cy + 320)], 200, 340, fill=c, width=14)  # ufuk çizgisi
    for a in (-60, 30, 150, 230):                                              # örümcek sivri uçları
        tip = pt(cx, cy, 225, a); l = pt(cx, cy, 120, a - 14); rr = pt(cx, cy, 120, a + 14)
        d.polygon([tip, l, rr], fill=c)
    d.line([pt(cx, cy, 245, 180), pt(cx, cy, 245, 0)], fill=c, width=30)      # alidad (yatay)
    d.ellipse([(cx - 34, cy - 34), (cx + 34, cy + 34)], fill=c)
    return emboss(im)

def compass():
    """Pergel: iki bacak, ayar yayı ve bacakların altında çizilen yay."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK; w = 46
    d.ellipse([(452, 120), (572, 240)], outline=c, width=34)           # tepe
    d.line([(495, 235), (330, 720)], fill=c, width=w)                  # sol bacak
    d.line([(529, 235), (694, 720)], fill=c, width=w)                  # sağ bacak
    d.polygon([(330, 720), (312, 680), (348, 690), (330, 790)], fill=c) # sivri uç
    d.polygon([(694, 720), (676, 690), (712, 680), (694, 790)], fill=c) # kalem ucu
    d.arc([(380, 380), (644, 640)], 205, 335, fill=c, width=24)        # ayar yayı
    d.arc([(170, 470), (854, 900)], 25, 155, fill=c, width=24)         # çizilen yay (bacakların altında)
    return emboss(im)

def oil_lamp():
    """Kandil: hemşireliğin simgesi ve Bakım Odası'nın bulmacası. Gövde, uzun ağız, kulp ve ucunda alev."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK
    X = -40                                                              # bütün çizimi ortalamak için kaydırma
    d.ellipse([(230 + X, 580), (610 + X, 770)], outline=c, width=42)        # gövde
    d.ellipse([(375 + X, 600), (465 + X, 650)], fill=c)                     # doldurma deliği
    d.polygon([(585 + X, 625), (800 + X, 575), (825 + X, 618), (600 + X, 725)], fill=c)   # ağız
    d.arc([(140 + X, 600), (290 + X, 750)], 90, 270, fill=c, width=38)       # kulp
    d.rounded_rectangle([(330 + X, 772), (510 + X, 810)], radius=12, fill=c)  # ayak
    d.rectangle([(250 + X, 822), (590 + X, 860)], fill=c)
    fx, fy = 812 + X, 560                                                 # alev: ağzın ucunda
    d.polygon([(fx, fy - 280), (fx + 62, fy - 130), (fx + 50, fy - 50), (fx, fy - 8), (fx - 50, fy - 50), (fx - 62, fy - 130)], fill=c)
    d.polygon([(fx, fy - 170), (fx + 22, fy - 100), (fx, fy - 55), (fx - 22, fy - 100)], fill=(0, 0, 0, 0))
    for ang in (-160, -120, -60, -20):                                    # ışık çizgileri
        d.line([pt(fx, fy - 140, 120, ang), pt(fx, fy - 140, 165, ang)], fill=c, width=22)
    return emboss(im)

def surgery_book():
    """Cerrahi kitabı: açık kitap, sayfalarında satırlar ve bir neşter."""
    im = canvas(); d = ImageDraw.Draw(im); c = INK
    d.polygon([(512, 300), (512, 820), (140, 760), (140, 240)], outline=c, width=40)
    d.polygon([(512, 300), (512, 820), (884, 760), (884, 240)], outline=c, width=40)
    d.line([(512, 300), (512, 820)], fill=c, width=40)
    for k in range(4):                                                 # sol sayfa satırları
        y = 360 + k * 80
        d.line([(200, y - 40), (450, y + 4)], fill=c, width=20)
    # sağ sayfa: neşter çizimi
    d.line([(600, 650), (780, 380)], fill=c, width=34)                 # sap
    d.polygon([(780, 380), (840, 290), (800, 300), (760, 370)], fill=c) # ağız
    d.line([(560, 720), (830, 690)], fill=c, width=18)                 # alt satır
    return emboss(im)

oil_lamp().save(OUT / "seal_rufeyde.png")
reed_pen().save(OUT / "seal_sifa.png")
globe().save(OUT / "seal_mecritiyye.png")
astrolabe().save(OUT / "seal_meryem.png")
compass().save(OUT / "seal_lubna.png")
surgery_book().save(OUT / "seal_cerrah.png")
print("seal_rufeyde, seal_sifa, seal_mecritiyye, seal_meryem, seal_lubna, seal_cerrah yazıldı")
