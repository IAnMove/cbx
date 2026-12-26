# Requiere numpy y ffmpeg.
"""Zumbido del ascensor y latido de «Planta −7»."""
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
import numpy as np  # noqa: E402
from sonido import FS, eje, guarda, nota, pon, ruido  # noqa: E402

A = AQUI.parent / "assets/audio"
t = eje(12)
y = .5 * np.sin(2 * np.pi * 50 * t) + .3 * np.sin(2 * np.pi * 100 * t + np.sin(2 * np.pi * t / 6)) + .22 * np.sin(2 * np.pi * 75 * t) * (1 + np.sin(2 * np.pi * t / 4))
y = y + ruido(12, 60, 500) * .35
for s, f in ((3.2, 420), (7.9, 310), (10.4, 505)):
    pon(y, nota(f, 2.2, .5, 1.6, (1, .5, .6, .3)) * (1 + .4 * np.sin(eje(2.2) * 37)), s, .12)
guarda(A / "zumbido.mp3", y, .6)
y = np.zeros(4 * FS)
for k in range(4):
    pon(y, nota(52, .3, .01, 14, (1, .3)), k, 1)
    pon(y, nota(46, .3, .01, 14, (1, .3)), k + .26, .7)
guarda(A / "latido.mp3", y, .7)
