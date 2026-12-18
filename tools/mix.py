"""Offline stereo effects mix. Usage: python tools/mix.py /path/to/wyzowl/sfx-kit
Needs numpy, soundfile, scipy and an FFmpeg build with libmp3lame.
No reference audio is used. Every transient is timed from src/score.json.
"""

import json
import sys
import subprocess
import os
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy import signal
import soundfile as sf

BASE = Path(__file__).resolve().parent.parent
KIT = Path(sys.argv[1])
FILES = {s["id"]: s for s in json.loads((KIT / "sounds.json").read_text())["sounds"]}
SCORE = json.loads((BASE / "src/score.json").read_text())
RATE = 48000
TOTAL = round(RATE * SCORE["duration"])
BUS = np.zeros((TOTAL, 2))
rng = np.random.default_rng(61655)
used = set()


def filt(x, hz, kind="lowpass", order=2):
    return signal.sosfilt(signal.butter(order, hz, btype=kind, output="sos", fs=RATE), x, axis=0)


def time(n):
    return np.arange(round(RATE * n)) / RATE


def envelope(t, decay, attack=0.0008):
    return np.exp(-t / decay) * (1 - np.exp(-t / attack))


def add(x, start, db, pan=0):
    if x.ndim == 1:
        x = x[:, None]
    i = round(RATE * start)
    l, r = max(0, i), min(TOTAL, i + len(x))
    if l >= r:
        return
    gains = np.sqrt([1 - pan, 1 + pan]) * 10 ** (db / 20)
    BUS[l:r] += x[l - i : r - i] * gains


@lru_cache(None)
def read(name):
    meta = FILES[name]
    assert "tuning" not in meta, "Only non-musical effects are used here"
    x, sr = sf.read(KIT / meta["file"], always_2d=True)
    assert sr == RATE
    used.add(name)
    return x, meta["sync"]["at"]


def cue(name, at, db=0, speed=1, pan=0, length=0, high=0, low=0, sweep=0):
    x, sync = read(name)
    if speed != 1:
        # A band-limited resample preserves the attacks on the glass, iron and stone.
        x = signal.resample_poly(x, 100, round(speed * 100), axis=0)
    if high:
        x = filt(x, high, "highpass")
    if low:
        x = filt(x, low)
    if length and length < len(x) / RATE:
        x = x[: round(length * RATE)].copy()
        n = min(round(len(x) * 0.36), round(0.24 * RATE))
        x[-n:] *= np.cos(np.linspace(0, np.pi * 0.5, n))[:, None] ** 2
    if sweep:
        pos = np.clip(pan + np.linspace(-sweep, sweep, len(x)), -0.96, 0.96)
        x = x * np.sqrt(np.stack((1 - pos, 1 + pos), axis=1))
        pan = 0
    add(x, at - sync / speed, db, pan)


def air(seconds, band, rng=rng):
    t = time(seconds)
    x = filt(rng.normal(size=len(t)), band, "bandpass")
    return x / np.std(x)


def shear(at, length, db, direction=1, rise=False):
    # A moving band of contact noise, with irregular streaks from the metal grain.
    gen = np.random.default_rng(round((at + 1) * RATE))
    t = time(length)
    s = t / length
    phase = s**0.74 if rise else (1 - s) ** 1.5
    strain = np.sin(np.pi * s) ** 0.52 if rise else envelope(t, length * 0.44, 0.005)
    grain = np.abs(filt(gen.normal(size=len(t)), 121)) * 7.5
    edge = np.zeros_like(s)
    for i, hz in enumerate([1210, 1790, 2410, 3380, 4670, 6420, 8790, 9980]):
        band = air(length, [hz * 0.91, hz * 1.11], gen)
        edge += band * np.exp(-(((phase - i / 7) * 5) ** 2))
    edge = edge * strain * (0.42 + grain) * (0.449 if rise else 0.577)
    bias = direction * (s - 0.5) * 1.51
    add(edge[:, None] * np.sqrt(np.stack((1 - bias, 1 + bias), axis=1)), at, db)


def scrape(at, weight, pan, tail=0.12, base=1.0):
    # A short steel edge, irregular partials and particles flaking off the contact point.
    t = time(tail * 5)
    attack = 0.23 * air(tail * 5, [1500, 13500]) * envelope(t, 0.023)
    attack += 0.14 * air(tail * 5, [430, 2900]) * envelope(t, 0.059)
    for hz in [1567, 2134, 2907, 3761, 5788, 8419, 10288]:
        freq = hz * base * rng.uniform(0.953, 1.05)
        phase = freq * (t - 0.006 * np.exp(-t * 99))
        attack += (
            0.032
            * (4300 / (hz + 2100)) ** 0.59
            * np.sin(2 * np.pi * phase + rng.uniform(-2, 2))
            * envelope(t, tail * rng.uniform(0.28, 1.24))
        )
    add(attack * weight, at, -3.7, pan)
    for _ in range(12):
        delay = rng.exponential(0.045)
        tt = time(0.055)
        clicks = envelope(tt, 0.007) * air(0.055, [2300, rng.integers(5200, 12800)])
        add(clicks * weight, at + delay, rng.uniform(-36, -26), rng.uniform(-0.84, 0.84))


def bass(at, power):
    # Brief air pressure transient with a fast initial pitch fall.
    t = time(0.33)
    body = air(0.33, [97, 257]) * envelope(t, 0.041, 0.002)
    add(body * power, at + 0.006, -14)
    p = np.sin(2 * np.pi * (42 * t + 0.99 * (1 - np.exp(-74 * t))))
    add((0.47 * p + 0.15 * air(0.33, [67, 294])) * envelope(t, 0.065) * power, at + 0.002, -3.8)


def rubble(at, duration, power):
    t = time(duration)
    crush = air(duration, [70, 600]) + air(duration, [730, 4400]) * 0.38
    add(crush * envelope(t, 0.22, 0.012) * power, at, -13.5)
    for _ in range(64):
        f = rng.random() ** 1.52
        d = rng.uniform(0.032, 0.149)
        tt = time(d)
        x = air(d, [110, rng.uniform(500, 7200)]) * envelope(tt, d * 0.17)
        add(
            x * power * (1 - 0.76 * f),
            at + 0.008 + f * duration,
            rng.uniform(-30, -16),
            rng.uniform(-0.85, 0.85),
        )
    for j in range(10):
        cue(
            "impact-light-hard",
            at + 0.09 + rng.random() * 0.88 * duration,
            -10 - rng.random() * 12,
            rng.uniform(0.42, 1.53),
            rng.uniform(-0.8, 0.8),
        )


def electric(at, length, gain, rising=False):
    t = time(length)
    s = t / length
    contour = (0.16 + s**1.45) if rising else np.exp(-s * 3.2)
    # Broken arcs jump between conductors. Each leader gates a rush of fine sparks.
    leaders = (
        [0, 0.15, 0.34, 0.395, 0.566, 0.704, 0.755, 0.861, 0.923, 0.944, 0.967]
        if rising
        else [0, 0.08, 0.245, 0.49, 0.64, 0.91]
    )
    arcs = sum(np.exp(-np.abs(s - i) * rng.uniform(34, 97)) for i in leaders)
    bed = air(length, [3400, 14100]) * 0.59 + air(length, [430, 1060]) * 0.43
    contour = contour * (0.17 + np.minimum(1.1, arcs * 1.24))
    corona = filt(np.tanh(air(length, [64, 410]) * 5), [900, 6000], "bandpass")
    add((bed + corona * 1.3) * contour * np.minimum(1, (1 - s) * 55), at, gain - 19)
    if rising:
        add(air(length, [80, 304]) * s**2 * np.minimum(1, (1 - s) * 36), at, gain - 22)
        # Short, turbulent bursts as the ring tightens.
        g = np.random.default_rng(129)
        chopper = 0.57 + 0.42 * np.sin(
            np.cumsum((53 + s * 62 + filt(g.normal(size=len(t)), 20) * 671) * 2 * np.pi / RATE)
        )
        arch = np.minimum(1, (1 - s) * 20) * (s * 0.94 + 0.17)
        buzz = np.tanh(air(length, [113, 183], g) * 7) * chopper * 0.28
        add((buzz + air(length, [780, 4600], g) * 0.27) * arch, at, gain - 17)
        shear(at + 0.827, 1.271, -19, -1, True)
    for _ in range(round(length * 227)):
        p = rng.random()
        if rising and rng.random() > p + 0.13:
            continue
        d = rng.uniform(0.003, 0.031)
        tt = time(d)
        crack = air(d, [1330, rng.uniform(4600, 13600)]) * envelope(tt, d * 0.21, 0.00006)
        add(
            crack * contour[round((len(t) - 1) * p)],
            at + p * length,
            gain + rng.uniform(-36, -15),
            rng.uniform(-0.79, 0.79),
        )


# Opening sword flurry. Carve out space between strikes, alternate swing direction.
cue("foley-fabric-slide", 0, -3, 1.24, -0.4)
for i, h in enumerate(SCORE["hits"]):
    a, kind, w = h["time"], h["action"], h["weight"]
    if kind == "cut":
        side = h["side"]
        rate = [1.14, 0.92, 1.04, 1.25, 0.96, 0.78][i]
        cue("whoosh-fast-hard", a - 0.057, -2, rate, -0.1, sweep=side * 0.74)
        cue("swish-hard", a - 0.018, -1, rate * 0.91, sweep=side * 0.82)
        cue("impact-heavy-hard" if i != 3 else "impact-heavy-firm", a, -2.4, rate, 0.14)
        cue("impact-medium-firm", a + 0.017, -5, rate * 0.67, 0.11)
        cue("mechanical-switch-heavy", a + 0.002, -2.5, rate * 0.77, 0.2)
        cue("cinematic-metal-big", a + 0.014, -6.9, rate * 1.27, 0.19, 0.31 if i < 5 else 0.54, 680)
        scrape(a, w * 1.16, 0.19, 0.137 if i < 5 else 0.27, rate)
        bass(a, w * 0.93)
        shear(a - 0.025, 0.221 / rate, -17.1 if i != 3 else -19.7, side)
        if i == 5:
            cue("cinematic-slam-big", a, -2, 1.14, 0.06, 1.19)
            cue("foley-fabric-slide", a + 0.237, -4, 0.92, -0.34)
    elif kind == "thrust":
        cue("reverse-whoosh-medium-strong", a - 0.13, -1, 0.98, -0.32)
        cue("foley-glass-slide", a - 0.62, -3, 0.83, -0.26)
        cue("zip-in-hard", a - 0.03, -3, 0.82, sweep=0.7)
        cue("whoosh-medium-hard", a - 0.024, -1, 1.2, sweep=0.93)
        cue("impact-deep-hard", a, 0, 1.04, 0.18)
        cue("cinematic-metal-massive", a, -3.6, 1.23, 0.24, 0.98, 190)
        cue("boom-hit-medium", a + 0.013, -4, 1.17)
        bass(a, 1)
        scrape(a, 1.16, 0.27, 0.32, 1.08)
        rubble(a + 0.056, 0.39, 0.34)
        shear(a - 0.624, 0.517, -20.4, 1, True)
        shear(a - 0.04, 0.407, -18.8)
    elif kind == "wheel":
        if i == 7:
            cue("reverse-whoosh-medium-strong", a - 0.176, -2, 1.13, -0.31)
            cue("whoosh-medium-hard", a - 0.113, 1, 1.18, sweep=0.81)
            cue("impact-deep-hard", a, -2)
            shear(a - 0.43, 0.31, -24, -1, True)
        rate = [1.15, 1.24, 1.18, 0.95][i - 7]
        for j in range(2):
            cue("swish-hard", a - 0.058 + j * 0.147, -3, rate, 0.38, sweep=(-1) ** j * 0.28)
            scrape(a + j * 0.15, w * (0.79 if j == 0 else 0.46), 0.39, 0.102, rate)
            shear(a - 0.04 + j * 0.15, 0.163, -22.9, (-1) ** j)
        cue("cinematic-metal-big", a, -4.5, rate, 0.41, 0.43, 240)
        cue("impact-heavy-firm", a, -2, rate, 0.26)
        bass(a, 0.55)
        if i == 10:
            cue("whoosh-medium-hard", a + 0.194, -2, 0.93, 0.02, sweep=-0.86)
            cue("mechanical-latch-heavy", a + 0.367, 0, 0.68, -0.4)
            cue("mechanical-slider-heavy", a + 0.342, -1, 0.94, -0.4)
            scrape(a + 0.36, 0.64, -0.38, 0.21, 0.66)
            bass(a + 0.367, 0.51)
            cue("impact-medium-hard", a + 0.37, -4, 0.81, -0.43)
    elif kind == "sweep":
        cue("reverse-whoosh-medium-strong", a - 0.16, 1, 1.23, -0.32)
        cue("whoosh-slow-hard", a + 0.018, 0, 1.34, sweep=0.82)
        cue("swish-hard", a - 0.024, 0, 0.8, sweep=0.93)
        cue("cinematic-slam-big", a, -2, 0.98, 0.07, 1.18)
        cue("cinematic-metal-massive", a + 0.01, -1, 1.04, 0.38, 1.1, 360)
        cue("impact-heavy-hard", a, 1, 0.87, 0.16)
        bass(a, 1.08)
        shear(a - 0.417, 0.31, -19.6, 1, True)
        shear(a - 0.023, 0.519, -17)
        scrape(a, 1, 0.34, 0.27, 0.89)
        cue("whoosh-fast-hard", a + 0.189, -3, 0.86, sweep=-0.93)
    elif kind == "slam":
        cue("reverse-whoosh-long-strong", a - 0.096, 0, 1.18, -0.22)
        cue("foley-glass-slide", a - 0.77, -1, 0.91, -0.4)
        cue("cinematic-metal-big", a - 0.592, -4, 1.28, -0.36, 0.76, 1100)
        cue("whoosh-medium-hard", a - 0.048, 0.3, 0.78, sweep=0.74)
        cue("impact-deep-hard", a, 0, 0.93)
        cue("cinematic-thunder-massive", a + 0.009, -2, 1.09, 0, 1.79)
        cue("cinematic-slam-massive", a + 0.041, -3, 1.12, 0.04, 1.75, 95)
        cue("bass-rumble-medium", a + 0.053, -4, 0.93, 0, 1.69)
        cue("boom-hit-strong", a + 0.057, -5, 0.95)
        bass(a, 1.26)
        shear(a - 0.734, 0.578, -18.8, -1, True)
        scrape(a, 1, 0.08, 0.16, 0.73)
        rubble(a, 1.58, 1.1)
        for j in range(6):
            cue("impact-heavy-hard", a + 0.06 + j * 0.043, -3 - j * 0.8, 0.71 + j * 0.068, j * 0.112)
    elif kind == "dive":
        cue("whoosh-fast-hard", 10.195, 1, 0.62, sweep=-0.86)
        cue("digital-interference", 10.27, -5, 1.05, -0.45)
        cue("impact-medium-hard", 10.476, -1, 0.74, -0.5)
        electric(10.448, 0.42, -3)
        cue("reverse-whoosh-short-strong", a - 0.134, -1, 0.74, sweep=0.61)
        cue("whoosh-medium-hard", a - 0.05, -1, 1.28, sweep=0.82)
        cue("cinematic-thunder-big", a, 0, 1.25, 0, 2.35)
        cue("impact-deep-hard", a, 1)
        cue("cinematic-metal-big", a + 0.016, -3, 1.43, 0.15, 0.81, 190)
        bass(a, 1)
        scrape(a, 1, 0.17, 0.16, 1.14)
        electric(a, 0.937, 2.8)
        shear(a + 0.09, 0.83, -23.1)
        shear(a - 0.098, 0.41, -19, -1)
        electric(a + 0.59, 2.03, -1, True)
        cue("digital-interference", a + 0.086, -12, 0.84, 0.21, 0.57, 500)
        cue("digital-interference", a + 1.23, -14, 1.22, -0.22, 0.34, 620)
    elif kind == "nova":
        cue("reverse-whoosh-long-strong", a - 0.14, 2, 0.75)
        cue("bass-rumble-short", a - 1.18, -5, 1.21)
        cue("foley-glass-slide", a - 0.88, -1, 0.87, -0.16)
        cue("swish-hard", a - 0.124, 2, 0.67, sweep=0.75)
        cue("cinematic-thunder-massive", a + 0.004, 0, 0.88, 0.04)
        cue("impact-deep-hard", a, 1, 1.03)
        cue("cinematic-metal-massive", a + 0.013, -1, 0.87, 0.11, 1.38, 250)
        cue("boom-hit-strong", a + 0.039, -4, 1.07)
        cue("whoosh-slow-hard", a + 0.206, -3, 1.33, sweep=0.73)
        bass(a, 1.32)
        electric(a, 1.05, 1.4)
        rubble(a + 0.055, 1.09, 1.26)
        cue("bass-rumble-medium", a + 0.24, -4, 0.91)

# Early reflections, then a short diffuse stone room. Keep the first crack dry.
for ch in [0, 1]:
    t = time(0.63)
    ir = rng.normal(size=len(t)) * np.exp(-t * 9.9)
    ir[: round(0.023 * RATE)] = 0
    ir = filt(ir, 5400)
    ir = ir / np.linalg.norm(ir)
    echo = signal.fftconvolve(filt(BUS[:, ch], 340, "highpass"), ir)[:TOTAL]
    BUS[:, ch] += echo * 0.19
BUS[: round(RATE * 0.01)] *= np.linspace(0, 1, round(RATE * 0.01))[:, None]
BUS[-round(RATE * 0.32) :] *= np.linspace(1, 0, round(RATE * 0.32))[:, None] ** 2
BUS = filt(BUS, 28, "highpass")
# Contrast before the two heaviest attacks.
for h in SCORE["hits"]:
    if h["action"] not in ("slam", "dive", "nova", "thrust", "sweep"):
        continue
    i = round(h["time"] * RATE)
    k = round(RATE * (0.118 if h["weight"] > 2 else 0.07))
    BUS[i - k : i] *= (1 - 0.83 * np.sin(np.linspace(0, np.pi, k)) ** 1.12)[:, None]
BUS = 0.782 * np.tanh(BUS * 1.56)
out = BASE / "public/assets/strike.mp3"
subprocess.run(
    [
        os.getenv("FFMPEG", "ffmpeg"),
        "-v",
        "error",
        "-y",
        "-f",
        "f32le",
        "-ar",
        str(RATE),
        "-ac",
        "2",
        "-i",
        "-",
        "-codec:a",
        "libmp3lame",
        "-b:a",
        "224k",
        "-map_metadata",
        "-1",
        str(out),
    ],
    input=BUS.astype("<f4").tobytes(),
    check=True,
)
print("Mixed", len(used), "SFX Kit samples. Peak %.2f dBFS" % (20 * np.log10(np.abs(BUS).max())))
print(", ".join(sorted(used)))
