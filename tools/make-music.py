#!/usr/bin/env python3
"""Şadırvanın müziği: bu betikle sıfırdan üretilir (hiçbir kayıt ya da örnek kullanılmaz), bu yüzden telif sorunu yoktur.
Re Hicaz dizisinde, yavaş bir parça: alçak bir dem (drone), ud benzeri tel tınıları, ney benzeri üflemeli bir ezgi
ve yumuşak bir bendir. Sonu başına eklenir; oyunda kesintisiz döner (döngü).
Kullanım: python3 tools/make-music.py   →  assets_src/audio/sadirvan.wav  (sonra: node tools/build-assets.mjs)"""
from pathlib import Path
import numpy as np

SR = 32000
BPM = 66
BEAT = 60 / BPM
BARS = 18                    # 4/4; yaklaşık 65 saniye
LEN = BARS * 4 * BEAT
TAIL = 6.0                   # yankı kuyruğu (başa sarılır)
OUT = Path(__file__).resolve().parents[1] / "assets_src" / "audio" / "sadirvan.wav"
rng = np.random.default_rng(8)

N = int((LEN + TAIL) * SR)
mix = {k: np.zeros(N) for k in ("dem", "ud", "ney", "def")}

D3 = 146.83
# Re Hicaz: Re, Mi bemol, Fa diyez, Sol, La, Si bemol, Do, Re (eşit aralıklı yaklaşık)
SCALE = [0, 1, 4, 5, 7, 8, 10, 12]
def f(step, octave=0):
    o, k = divmod(step, 7)
    return D3 * 2 ** ((SCALE[k] + 12 * (o + octave)) / 12)

def add(track, t0, sig):
    i = max(0, int(t0 * SR))
    j = min(N, i + len(sig))
    mix[track][i:j] += sig[: j - i]

def env(n, a, r):
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    e[:na] = np.linspace(0, 1, na)
    e[n - nr:] *= np.linspace(1, 0, nr)
    return e

# ── dem: Re ve La, çok yavaş nefes alan bir taban
t = np.arange(N) / SR
swell = 0.75 + 0.25 * np.sin(2 * np.pi * t / (8 * BEAT))
dem = sum(a * np.sin(2 * np.pi * fr * t + ph) for fr, a, ph in [(D3 / 2, 1.0, 0), (D3 / 2 * 1.5, 0.45, 1.3), (D3, 0.25, 0.5), (D3 * 1.003 / 2, 0.5, 2.0)])
mix["dem"] += dem * swell

# ── ud: Karplus-Strong tel
def pluck(freq, dur=2.2, bright=0.5):
    n = int(dur * SR)
    p = int(SR / freq)
    buf = rng.uniform(-1, 1, p)
    buf = np.convolve(buf, [bright, 1 - bright], "same")
    out = np.empty(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.996 * 0.5 * (buf[i % p] + buf[(i + 1) % p])
    return out * env(n, 0.002, 0.3)

# ud kalıbı: her ölçüde dem notası ve küçük bir dizi geçişi
UD = [[0, None, 4, 2], [0, None, 3, 4], [0, None, 4, 5], [4, 3, 2, 1]]
for bar in range(BARS):
    pat = UD[bar % 4]
    for k, st in enumerate(pat):
        if st is None:
            continue
        tt = (bar * 4 + k) * BEAT + rng.uniform(-0.01, 0.01)
        add("ud", tt, pluck(f(st), 2.0, 0.4) * (1.0 if k == 0 else 0.6))
        if k == 0:
            add("ud", tt + BEAT * 0.5, pluck(f(st) * 2, 1.2, 0.5) * 0.35)

# ── ney: üflemeli ezgi (temel ve iki üst ses, titreşim ve nefes sesi)
def ney(freq, dur):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.0 * tt) * np.clip(tt / 0.6, 0, 1)
    ph = 2 * np.pi * np.cumsum(freq * vib) / SR
    tone = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    breath = np.convolve(rng.normal(0, 1, n), np.ones(12) / 12, "same") * 0.18
    return (tone + breath * (0.6 + 0.4 * np.sin(ph))) * env(n, 0.18, 0.35)

# (adım, vuruş uzunluğu); None: sus. Ölçü 3'ten başlar; iki cümle ve dönüş.
PHRASE = [
    (None, 8),
    (4, 2), (5, 1), (4, 1), (2, 3), (1, 1), (0, 4), (None, 4),
    (2, 1), (4, 1), (5, 2), (7, 3), (5, 1), (4, 2), (5, 1), (4, 1), (2, 4), (None, 4),
    (4, 2), (5, 1), (6, 1), (7, 2), (5, 2), (4, 1), (2, 1), (1, 2), (0, 6), (None, 6),
]
tt = 2 * 4 * BEAT
for st, beats in PHRASE:
    d = beats * BEAT
    if st is not None:
        add("ney", tt, ney(f(st, 1), d * 0.97))
    tt += d

# ── bendir: ölçü başında tok, üçüncü vuruşta hafif
def drum(low=True):
    n = int(0.6 * SR)
    tt = np.arange(n) / SR
    fr = (70 if low else 140) * (1 + 0.6 * np.exp(-tt * 30))
    body = np.sin(2 * np.pi * np.cumsum(fr) / SR) * np.exp(-tt * (7 if low else 12))
    skin = rng.normal(0, 1, n) * np.exp(-tt * 60) * 0.15
    return body + skin
for bar in range(2, BARS):
    add("def", bar * 4 * BEAT, drum(True))
    add("def", (bar * 4 + 2.5) * BEAT, drum(False) * 0.35)
    add("def", (bar * 4 + 3) * BEAT, drum(False) * 0.25)

# ── karışım, yankı ve döngü
levels = {"dem": 0.07, "ud": 0.30, "ney": 0.26, "def": 0.22}
dry = sum(mix[k] * v for k, v in levels.items())
ir_n = int(2.8 * SR)
ir = rng.normal(0, 1, ir_n) * np.exp(-np.arange(ir_n) / SR * 2.4)
ir = np.convolve(ir, np.ones(24) / 24, "same")
ir /= np.abs(ir).sum() ** 0.5 * 9
wet = np.fft.irfft(np.fft.rfft(dry, N + ir_n) * np.fft.rfft(ir, N + ir_n))[:N]
out = dry * 0.75 + wet * 0.55
# 55 Hz altını ve 6 kHz üstünü kes (telefon hoparlöründe uğultu ve cızırtı olmasın)
spec = np.fft.rfft(out)
fr = np.fft.rfftfreq(len(out), 1 / SR)
spec *= 1 / np.sqrt(1 + (55 / np.maximum(fr, 1e-3)) ** 8) / np.sqrt(1 + (fr / 6000) ** 4)
out = np.fft.irfft(spec, len(out))
L = int(LEN * SR)
loop = out[:L].copy()
loop[: N - L] += out[L:]                       # kuyruk başa: kesintisiz döngü
loop *= 0.5 / np.max(np.abs(loop))             # tepe −6 dB
pcm = (np.clip(loop, -1, 1) * 32767).astype("<i2")

import wave
with wave.open(str(OUT), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"{OUT.name}: {len(pcm) / SR:.1f} sn")
