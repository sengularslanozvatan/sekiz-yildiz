#!/usr/bin/env python3
"""Eylem sesleri: kâğıt, tomar, para, sandık, kapı, kilit, kadran, ahşap, taş, alev, sayfa.

sfxr (sfxr.me) tonlu, oyun salonu türü sesler üretir; kâğıt hışırtısı ya da para şıngırtısı gibi gerçek sesleri
yapamaz. Bu yüzden bu sesler burada fiziksel benzetimle sıfırdan hesaplanır: süzülmüş gürültü taneleri (kâğıt,
kumaş), sönümlenen uyumsuz kısmi titreşimler (metal, para), kısa vuruş ve rezonans (ahşap, taş). Hiçbir kayıt
kullanılmaz; çıktı tamamen telifsizdir. Uyarı ve ödül sesleri (ok, bad, found, star, win, tap) sfxr'den gelir
(tools/make-sfx.mjs).

Kullanım: python3 tools/make-realsfx.py   (çıktı: assets_src/audio/<ad>.wav)
Sonra mp3: ffmpeg -y -i assets_src/audio/<ad>.wav -codec:a libmp3lame -b:a 96k public/assets/audio/<ad>.mp3
"""
from pathlib import Path
import wave
import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / 'assets_src' / 'audio'
rng = np.random.default_rng(8)


def t_axis(dur):
    return np.arange(int(SR * dur)) / SR


def band(x, lo, hi):
    """FFT ile bant geçiren süzgeç (yumuşak kenarlı)."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    w = np.ones_like(f)
    if lo > 0:
        w *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi > 0:
        w *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * w, n)


def env_adsr(n, a, d, peak=1.0):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), np.exp(-(t - a) / max(d, 1e-4)))
    return e * peak


def grains(dur, rate, glen, lo, hi, shape=None, seed=None):
    """Kâğıt ya da kumaş hışırtısı: rastgele zamanlı, süzülmüş kısa gürültü taneleri."""
    r = np.random.default_rng(seed)
    n = int(SR * dur)
    out = np.zeros(n + int(SR * 0.06))
    t = 0.0
    while t < dur:
        dens = shape(t / dur) if shape else 1.0
        t += r.exponential(1 / (rate * max(dens, 0.15)))
        if t >= dur:
            break
        L = int(SR * glen * r.uniform(0.4, 1.6))
        g = r.normal(size=L) * np.exp(-np.linspace(0, r.uniform(3, 7), L))
        amp = r.uniform(0.2, 1.0) ** 2 * dens
        i = int(t * SR)
        out[i:i + L] += g * amp
    out = band(out, lo, hi)
    return out[:n + int(SR * 0.03)]


def modes(dur, freqs, decays, amps, jitter=0.0, seed=None):
    """Sönümlenen kısmi titreşimler (metal, ahşap, taş)."""
    r = np.random.default_rng(seed)
    t = t_axis(dur)
    y = np.zeros_like(t)
    for f, d, a in zip(freqs, decays, amps):
        f = f * (1 + r.uniform(-jitter, jitter))
        y += a * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t / d)
    return y


def hit(dur, lo, hi, decay, seed=None):
    r = np.random.default_rng(seed)
    n = int(SR * dur)
    x = r.normal(size=n) * np.exp(-np.arange(n) / (SR * decay))
    return band(x, lo, hi)


def add(*parts):
    """Uzunlukları farklı sesleri toplar (kısa olan sessizlikle uzatılır)."""
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return out


def place(dst, src, at, gain=1.0):
    i = int(at * SR)
    end = min(len(dst), i + len(src))
    dst[i:end] += src[:end - i] * gain


def room(x, amount=0.12, length=0.35):
    """Küçük taş oda yankısı: üstel sönen gürültü ile evrişim."""
    n = int(SR * length)
    ir = rng.normal(size=n) * np.exp(-np.arange(n) / (SR * length / 5))
    ir = band(ir, 200, 5000)
    ir /= np.sqrt(np.sum(ir ** 2))
    wet = np.fft.irfft(np.fft.rfft(x, len(x) + n) * np.fft.rfft(ir, len(x) + n), len(x) + n)
    y = np.concatenate([x, np.zeros(n)])
    return y + wet * amount


def finish(x, target_rms_db, fade=0.02):
    x = x - np.mean(x)
    n = int(SR * fade)
    x[-n:] *= np.linspace(1, 0, n)
    x[:64] *= np.linspace(0, 1, 64)
    # sessiz kuyruğu kes
    a = np.abs(x)
    thr = a.max() * 0.003
    last = np.nonzero(a > thr)[0]
    if len(last):
        x = x[:min(len(x), last[-1] + int(SR * 0.05))]
    loud = x[np.abs(x) > a.max() * 0.05]
    rms = np.sqrt(np.mean(loud ** 2)) if len(loud) else 1e-6
    x *= 10 ** (target_rms_db / 20) / rms
    peak = np.abs(x).max()
    if peak > 0.89:
        x *= 0.89 / peak
    return x


def save(name, x):
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(str(OUT / f'{name}.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f'{name}: {len(x) / SR:.2f} sn')


# ── kâğıt ve tomar ──

def scroll():
    """Tomar açılır: ip çözülür, kalın kâğıt hışırdayarak açılır, sonunda düzlenir."""
    y = np.zeros(int(SR * 1.3))
    place(y, grains(0.18, 90, 0.004, 1500, 6000, seed=1), 0.0, 0.5)                        # ip/mühür
    shape = lambda u: np.sin(np.pi * min(1, u * 1.1)) ** 0.7
    body = grains(0.8, 520, 0.006, 700, 5200, shape, seed=2)                              # açılma
    crack = grains(0.8, 60, 0.0025, 2500, 9000, shape, seed=3)                            # çıtırtı
    place(y, body, 0.12, 1.0)
    place(y, crack, 0.12, 0.6)
    place(y, grains(0.12, 300, 0.008, 300, 2500, seed=4), 0.9, 0.8)                       # düzlenme
    return finish(room(y, 0.08), -19)


def paper():
    """Kâğıt ya da yaprak alınır: kısa, hafif hışırtı."""
    shape = lambda u: np.sin(np.pi * u) ** 0.8
    y = grains(0.32, 420, 0.005, 900, 6500, shape, seed=5)
    y += 0.5 * grains(0.32, 50, 0.002, 3000, 9000, shape, seed=6)
    return finish(room(y, 0.06), -19)


def page():
    """Kitap sayfaları çevrilir / açılır: hava ve kâğıt sürtünmesi."""
    shape = lambda u: (np.sin(np.pi * u) ** 1.5)
    y = grains(0.45, 700, 0.006, 500, 4000, shape, seed=7)
    swish = band(rng.normal(size=int(SR * 0.45)), 300, 2500) * np.sin(np.pi * np.linspace(0, 1, int(SR * 0.45))) ** 2
    place(y, swish, 0.0, 0.35)
    return finish(room(y, 0.06), -20)


# ── para ──

def coin(seed, base):
    r = np.random.default_rng(seed)
    fr = base * np.array([1.0, 2.31, 3.95, 5.6, 7.4]) * r.uniform(0.92, 1.08)
    return add(modes(0.6, fr, [0.18, 0.12, 0.08, 0.05, 0.035], [1, 0.7, 0.5, 0.35, 0.2], 0.02, seed), 0.3 * hit(0.01, 3000, 12000, 0.002, seed))


def coins():
    """Para kesesi: deri kese içinde birbirine çarpan dinarlar."""
    y = np.zeros(int(SR * 0.9))
    r = np.random.default_rng(11)
    t = 0.02
    for k in range(9):
        place(y, band(coin(20 + k, r.uniform(1500, 2300)), 200, 7000), t, r.uniform(0.25, 0.8) * np.exp(-k * 0.15))
        t += r.uniform(0.02, 0.07)
    place(y, grains(0.35, 300, 0.006, 300, 2500, seed=12), 0.0, 0.5)                     # deri kese
    return finish(room(y, 0.1), -19)


# ── ahşap, taş, metal ──

def knock(seed, f0=180, q=0.06):
    y = modes(0.4, [f0, f0 * 2.7, f0 * 4.1, f0 * 6.3], [q, q * 0.6, q * 0.35, q * 0.2], [1, 0.5, 0.25, 0.12], 0.03, seed)
    return add(y, 0.6 * hit(0.03, 200, 3000, 0.006, seed))


def clunk():
    """Ahşap bir şey yerine oturur (harf kalıbı, levha, parça)."""
    y = np.zeros(int(SR * 0.5))
    place(y, knock(30, 210), 0.0, 1.0)
    place(y, knock(31, 260, 0.03), 0.045, 0.35)                                           # küçük sekme
    return finish(room(y, 0.12), -16)


def stone():
    """Taş mühür yuvasına oturur: tok vuruş ve hafif taş çınlaması."""
    y = np.zeros(int(SR * 0.7))
    place(y, modes(0.6, [140, 410, 890, 1630], [0.09, 0.05, 0.03, 0.02], [1, 0.4, 0.25, 0.15], 0.02, 40), 0.0, 1.0)
    place(y, hit(0.06, 300, 5000, 0.01, 41), 0.0, 0.8)
    return finish(room(y, 0.18, 0.5), -16)


def tick():
    """Pirinç kadran bir diş döner: kısa metal tık."""
    y = modes(0.12, [2900, 5100, 7300], [0.02, 0.012, 0.008], [1, 0.6, 0.3], 0.0, 50)
    y = add(y, 0.8 * hit(0.01, 2000, 10000, 0.0015, 51))
    y2 = np.zeros(int(SR * 0.2))
    place(y2, y, 0.0, 1.0)
    place(y2, 0.4 * modes(0.08, [2100, 4300], [0.015, 0.01], [1, 0.5], 0.0, 52), 0.035, 1.0)
    return finish(room(y2, 0.05, 0.2), -21)


def unlock():
    """Kilit açılır: anahtar döner, mandal iki kez tıklar, dil geri çekilir."""
    y = np.zeros(int(SR * 0.9))
    place(y, grains(0.25, 400, 0.003, 1500, 7000, seed=60), 0.0, 0.35)                     # anahtar sürtünmesi
    for k, (at, f) in enumerate([(0.22, 1900), (0.38, 1600), (0.55, 1200)]):
        click = modes(0.2, [f, f * 2.3, f * 3.9], [0.05, 0.03, 0.02], [1, 0.5, 0.3], 0.02, 61 + k)
        click = add(click, hit(0.02, 1000, 8000, 0.003, 70 + k))
        place(y, click, at, 0.9 if k < 2 else 1.0)
    place(y, knock(80, 120, 0.05), 0.56, 0.5)                                             # dil çekilir
    return finish(room(y, 0.14), -18)


def chest():
    """Ahşap sandık ya da kutu açılır: menteşe gıcırtısı ve kapağın geriye vurması."""
    dur = 0.75
    t = t_axis(dur)
    f = 420 + 160 * np.sin(np.pi * t / dur) + 30 * np.sin(2 * np.pi * 11 * t)
    phase = 2 * np.pi * np.cumsum(f) / SR
    stick = (rng.random(len(t)) < 0.35).astype(float)                                     # sürtünme takılmaları
    creak = (np.sign(np.sin(phase)) * 0.5 + np.sin(phase * 2) * 0.5) * band(stick, 50, 900)
    creak = band(creak, 300, 3500) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.6
    y = np.zeros(int(SR * 1.1))
    place(y, creak, 0.0, 0.5)
    place(y, knock(90, 150, 0.08), 0.72, 1.0)
    return finish(room(y, 0.15), -18)


def door():
    """Ağır ahşap kapı: mandal, uzun gıcırtı, kanadın açılırken çektiği hava."""
    dur = 1.4
    t = t_axis(dur)
    f = 180 + 120 * np.sin(np.pi * t / dur * 0.9) + 15 * np.sin(2 * np.pi * 7 * t)
    phase = 2 * np.pi * np.cumsum(f) / SR
    stick = (rng.random(len(t)) < 0.25).astype(float)
    creak = (np.sin(phase) + 0.4 * np.sin(phase * 2.01) + 0.2 * np.sin(phase * 3.02)) * band(stick, 30, 600)
    creak = band(creak, 150, 2500) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.5
    air = band(rng.normal(size=len(t)), 80, 600) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    y = np.zeros(int(SR * 1.9))
    latch = add(modes(0.25, [1300, 2900, 4400], [0.04, 0.025, 0.015], [1, 0.5, 0.3], 0.0, 95), hit(0.02, 800, 7000, 0.004, 96))
    place(y, latch, 0.0, 0.8)
    place(y, creak, 0.12, 0.55)
    place(y, air, 0.12, 0.25)
    return finish(room(y, 0.25, 0.7), -18)


def flame():
    """Kandil yanar: çakmaktaşı kıvılcımı, alevin tutuşma sesi, birkaç çıtırtı."""
    y = np.zeros(int(SR * 1.2))
    for k, at in enumerate([0.0, 0.12]):
        place(y, add(hit(0.03, 2500, 12000, 0.004, 100 + k), 0.4 * modes(0.06, [5200, 7900], [0.01, 0.006], [1, 0.6], 0.0, 110 + k)), at, 0.8)
    t = t_axis(0.9)
    whoof = band(rng.normal(size=len(t)), 120, 1800) * (1 - np.exp(-t / 0.05)) * np.exp(-t / 0.35)
    place(y, whoof, 0.22, 0.9)
    place(y, grains(0.8, 25, 0.002, 1500, 8000, seed=120), 0.3, 0.5)
    return finish(room(y, 0.08), -19)


SOUNDS = {
    'scroll': scroll, 'paper': paper, 'page': page, 'coins': coins, 'clunk': clunk, 'stone': stone,
    'tick': tick, 'unlock': unlock, 'chest': chest, 'door': door, 'flame': flame,
}

if __name__ == '__main__':
    for name, fn in SOUNDS.items():
        save(name, fn())
