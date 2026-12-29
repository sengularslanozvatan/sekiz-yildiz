#!/usr/bin/env python3
"""Şadırvanın müziği ("Gece Avlusu"): bu betikle sıfırdan üretilir (hiçbir kayıt ya da örnek kullanılmaz), telif sorunu yoktur.
La Kürdi dizisinde, davulsuz ve sakin bir parça: arp gibi yumuşak, dağıtılmış akorlar ve üstünde çift telli bir
lavta ezgisi. Arkada çok hafif bir dem var. Oyunda çok kısık çalar (bkz. src/core/sfx.js MUSIC_MAX). Sonu başına eklenir.
Kullanım: python3 tools/make-music.py   →  assets_src/audio/sadirvan.wav  (sonra mp3: ffmpeg ya da build-assets)"""
from pathlib import Path
import wave
import numpy as np

SR = 32000
BPM = 58
BEAT = 60 / BPM
BARS = 20                    # 3/4; yaklaşık 62 saniye
BPB = 3
LEN = BARS * BPB * BEAT
TAIL = 6.0
OUT = Path(__file__).resolve().parents[1] / "assets_src" / "audio" / "sadirvan.wav"
rng = np.random.default_rng(21)
N = int((LEN + TAIL) * SR)
mix = {k: np.zeros(N) for k in ("pad", "santur", "kanun", "damla")}

A3 = 220.0
# La Kürdi: La, Si bemol, Do, Re, Mi, Fa, Sol
SCALE = [0, 1, 3, 5, 7, 8, 10]
def f(step, octave=0):
    o, k = divmod(step, 7)
    return A3 * 2 ** ((SCALE[k] + 12 * (o + octave)) / 12)

def add(track, t0, sig):
    i = max(0, int(t0 * SR)); j = min(N, i + len(sig))
    mix[track][i:j] += sig[: j - i]

def env(n, a, r):
    e = np.ones(n); na, nr = max(1, int(a * SR)), max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na); e[n - nr:] *= np.linspace(1, 0, nr)
    return e

def pluck(freq, dur, bright=0.7, decay=0.997):
    """Karplus-Strong tel: kanun ve santur için."""
    n = int(dur * SR); p = max(2, int(SR / freq))
    buf = rng.uniform(-1, 1, p) * bright + np.convolve(rng.uniform(-1, 1, p), [0.5, 0.5], "same") * (1 - bright)
    out = np.empty(n)
    for i in range(n):
        k = i % p
        out[i] = buf[k]
        buf[k] = decay * 0.5 * (buf[k] + buf[(k + 1) % p])
    return out * env(n, 0.001, 0.15)

# ── dem: çok hafif, akorun kök sesi (arpın altında bir zemin)
CHORDS = [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1], [0, 2, 4], [5, 0, 2], [6, 1, 3], [4, 6, 1], [3, 5, 0], [4, 6, 1]]
for c, chord in enumerate(CHORDS):
    t0 = c * 2 * BPB * BEAT; d = 2 * BPB * BEAT + 1.5
    n = int(d * SR); tt = np.arange(n) / SR
    fr = f(chord[0], -1)
    add("pad", t0, (np.sin(2 * np.pi * fr * tt) + 0.4 * np.sin(4 * np.pi * fr * tt)) * env(n, 1.5, 1.6))

# ── arp: her ölçüde akorun notaları aşağıdan yukarı ve geri, sekizlik dağıtılmış (3/4'te altı nota)
for bar in range(BARS):
    chord = CHORDS[bar // 2]
    notes = [f(chord[0], -1), f(chord[1]), f(chord[2]), f(chord[0], 1), f(chord[2]), f(chord[1])]
    for k, fr in enumerate(notes):
        tt = bar * BPB * BEAT + k * BEAT / 2 + rng.uniform(0, 0.012)
        add("santur", tt, pluck(fr, 2.4, 0.35, 0.9985) * (0.9 if k == 0 else 0.6))

# ── lavta ezgisi: çift tel (iki tel hafif farklı akortlu), mızrapla çalınmış gibi; uzun notalarda bir kez tekrar
MELODY = [
    (None, 6),
    (4, 1), (5, 1), (4, 1), (2, 2), (1, 1), (0, 3), (None, 3),
    (2, 1), (4, 1), (7, 1), (6, 2), (5, 1), (4, 3), (None, 3),
    (5, 1), (6, 1), (7, 1), (8, 2), (7, 1), (6, 1), (5, 1), (4, 1), (2, 3), (None, 3),
    (4, 1), (2, 1), (1, 1), (0, 1), (1, 1), (2, 1), (0, 6), (None, 6),
]
def lavta(fr, dur):
    return (pluck(fr, dur, 0.6, 0.997) + pluck(fr * 1.004, dur, 0.6, 0.997) * 0.8) / 1.8
tt = 0.0
for st, beats in MELODY:
    d = beats * BEAT
    if st is not None:
        fr = f(st)
        add("kanun", tt, lavta(fr, min(2.4, d + 1.0)))
        if beats >= 3:
            add("kanun", tt + d * 0.5, lavta(fr, 1.6) * 0.55)
    tt += d

# ── karışım, yankı, süzgeç, döngü
levels = {"pad": 0.025, "santur": 0.28, "kanun": 0.45, "damla": 0.0}
dry = sum(mix[k] * v for k, v in levels.items())
ir_n = int(3.4 * SR)
ir = rng.normal(0, 1, ir_n) * np.exp(-np.arange(ir_n) / SR * 1.9)
ir /= np.sqrt(np.sum(ir ** 2)) * 2.2
wet = np.fft.irfft(np.fft.rfft(dry, N + ir_n) * np.fft.rfft(ir, N + ir_n))[:N]
out = dry * 0.7 + wet * 0.6
spec = np.fft.rfft(out); fr = np.fft.rfftfreq(len(out), 1 / SR)
spec *= 1 / np.sqrt(1 + (70 / np.maximum(fr, 1e-3)) ** 8) / np.sqrt(1 + (fr / 7000) ** 4)
out = np.fft.irfft(spec, len(out))
L = int(LEN * SR)
loop = out[:L].copy()
loop[: N - L] += out[L:]
loop *= 0.5 / np.max(np.abs(loop))
pcm = (np.clip(loop, -1, 1) * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(f"{OUT.name}: {len(pcm) / SR:.1f} sn")
