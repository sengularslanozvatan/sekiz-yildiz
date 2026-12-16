#!/usr/bin/env python3
"""Yeni mühür simgelerini çizer (eskilerle aynı üslupta): küre (Fâtıma el-Mecrîtiyye) ve pergel (Lübnâ).
Kitap simgesi Sabuncuoğlu'nun kadın cerrahlarına verilir. Kullanım: python3 tools/make-seals.py"""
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

def globe():
    im = canvas(); d = ImageDraw.Draw(im); c = INK; w = 44
    d.ellipse([(262, 170), (762, 670)], outline=c, width=w)            # küre
    d.ellipse([(392, 170), (632, 670)], outline=c, width=24)           # meridyen
    d.line([(272, 420), (752, 420)], fill=c, width=24)                 # ekvator
    d.arc([(200, 110), (824, 734)], 200, 340, fill=c, width=w)         # dış halka
    d.line([(512, 670), (512, 800)], fill=c, width=w)                  # ayak
    d.polygon([(380, 860), (644, 860), (590, 790), (434, 790)], fill=c)
    for (x, y) in [(430, 300), (600, 360), (470, 520), (610, 560)]:    # yıldızlar
        d.ellipse([(x - 16, y - 16), (x + 16, y + 16)], fill=c)
    return emboss(im)

def compass():
    im = canvas(); d = ImageDraw.Draw(im); c = INK; w = 46
    d.ellipse([(452, 140), (572, 260)], outline=c, width=34)           # tepe
    d.line([(490, 250), (300, 840)], fill=c, width=w)                  # sol bacak
    d.line([(534, 250), (724, 840)], fill=c, width=w)                  # sağ bacak
    d.polygon([(300, 840), (280, 790), (330, 800)], fill=c)
    d.line([(380, 600), (644, 600)], fill=c, width=26)                 # ayar kolu
    pts = [(512 + 330 * math.cos(math.radians(a)), 840 + 330 * math.sin(math.radians(a))) for a in np.linspace(205, 335, 40)]
    d.line(pts, fill=c, width=22, joint="curve")                       # çizilen yay
    return emboss(im)

globe().save(OUT / "seal_mecritiyye.png")
compass().save(OUT / "seal_lubna.png")
print("seal_mecritiyye.png, seal_lubna.png yazıldı")
