"""Síntesis de los sonidos de los cómics de ejemplo. Requiere numpy y ffmpeg."""
import subprocess
import wave
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

FS = 32000
rng = np.random.default_rng(10)


def eje(s):
    return np.arange(int(s * FS)) / FS


def ruido(s, bajo=0, alto=16000):
    """Ruido limitado en banda. Es periódico, así que el bucle no chasquea."""
    n = int(s * FS)
    X = np.fft.rfft(rng.normal(size=n))
    f = np.fft.rfftfreq(n, 1 / FS)
    X[(f < bajo) | (f > alto)] = 0
    y = np.fft.irfft(X, n)
    return y / np.abs(y).max()


def nota(f, s, ataque=.01, caida=4, arm=(1, .4, .2, .1)):
    t = eje(s)
    y = sum(a * np.sin(2 * np.pi * f * (i + 1) * t) for i, a in enumerate(arm))
    return y * np.minimum(1, t / ataque) * np.exp(-t * caida) * np.minimum(1, (s - t) / .02)


def pon(base, y, seg, vol=1.0):
    """Mezcla dando la vuelta al final: lo que sobra suena al principio del bucle."""
    i = int(seg * FS)
    idx = (i + np.arange(len(y))) % len(base)
    np.add.at(base, idx, y * vol)
    return base


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def guarda(ruta, y, pico=.8, k="64k"):
    y = y / max(1e-9, np.abs(y).max()) * pico
    Path(ruta).parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as d:
        w = f"{d}/a.wav"
        with wave.open(w, "wb") as f:
            f.setnchannels(1); f.setsampwidth(2); f.setframerate(FS)
            f.writeframes((y * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", w, "-b:a", k, str(ruta)], check=True)
