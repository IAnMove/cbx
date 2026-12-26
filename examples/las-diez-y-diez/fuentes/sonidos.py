# Requiere numpy y ffmpeg.
"""Lluvia, tictac, tema de jazz lento y efectos de «Las diez y diez»."""
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
import numpy as np  # noqa: E402
from sonido import FS, eje, guarda, midi, nota, pon, rng, ruido  # noqa: E402

A = AQUI.parent / "assets/audio"
y = ruido(12, 400, 9000) * .35 + ruido(12, 40, 300) * .3
for _ in range(420):
    pon(y, nota(rng.uniform(900, 3200), .05, .001, 90), rng.uniform(0, 12), rng.uniform(.05, .3))
guarda(A / "lluvia.mp3", y, .6)
y = np.zeros(8 * FS)
for k in range(16):
    pon(y, ruido(.03, 1500, 6000) * np.exp(-eje(.03) * 160), k * .5, .6 if k % 2 else .9)
    pon(y, nota(2100 if k % 2 else 1700, .06, .001, 80), k * .5, .5)
for d, v in ((.17, .25), (.31, .18)):
    for k in range(20):
        pon(y, nota(2900, .03, .001, 120), k * .4 + d, v)
guarda(A / "tictac.mp3", y, .5)
# Contrabajo caminando y vibráfono en re menor, 66 pulsos por minuto
b = 60 / 66
y = np.zeros(int(32 * b * FS))
bajo = [38, 41, 45, 48, 43, 46, 50, 49, 45, 49, 52, 43, 38, 45, 41, 40] * 2
for i, n in enumerate(bajo):
    pon(y, nota(midi(n), b * 1.1, .012, 2.6, (1, .55, .18, .06)), i * b, .8)
for comp, acorde in enumerate([(65, 69, 72, 76), (65, 70, 74, 77), (64, 67, 73, 77), (65, 69, 72, 74)] * 2):
    for j, n in enumerate(acorde):
        pon(y, nota(midi(n), 3, .004, 1.5, (1, 0, .1, .22)), comp * 4 * b + b * (1.66 + .02 * j), .15)
for t, n in [(2, 81), (3, 79), (3.66, 77), (7, 74), (10, 82), (11, 81), (11.66, 77), (14, 76), (18, 81), (19.66, 84), (21, 82), (23, 79), (26, 77), (27.66, 76), (29, 74)]:
    pon(y, nota(midi(n), 2.4, .004, 1.8, (1, 0, .1, .25)), t * b, .26)
for k in range(32):
    pon(y, ruido(.22, 3500, 12000) * np.exp(-eje(.22) * 16), k * b + (.66 * b if k % 2 else 0), .09)
guarda(A / "tema.mp3", y, .75, "80k")
guarda(A / "pista.mp3", np.concatenate([nota(midi(n), .16 if n < 86 else .9, .003, 5) for n in (74, 81, 86)]), .5)
guarda(A / "clic.mp3", np.concatenate([nota(2600, .05, .001, 70), nota(1500, .12, .001, 40)]), .6)
guarda(A / "papel.mp3", ruido(.4, 1500, 9000) * np.sin(np.pi * eje(.4) / .4) ** 2 * (1 + .6 * np.sin(eje(.4) * 90)), .4)
y = np.zeros(FS)
for t in (0, .12, .24):
    pon(y, nota(1900, .05, .001, 80), t, .5)
pon(y, nota(130, .5, .001, 9, (1, .6, .5, .4, .3)), .4)
guarda(A.parent / "widgets/dial/caja.mp3", y, .8)
