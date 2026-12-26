"""Efectos de sonido sintetizados para las viñetas de los cómics.

python3 scripts/taller/efectos.py    (requiere numpy y ffmpeg)
"""
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from sonido import FS, eje, guarda, midi, nota, pon, ruido
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2] / "examples"


def silencio(s):
    return np.zeros(int(s * FS))


def suma(s, *piezas):
    """Mezcla (sonido, segundo, volumen) sin dar la vuelta al final."""
    y = silencio(s)
    for x, t, v in piezas:
        i = int(t * FS)
        x = x[:max(0, len(y) - i)]
        y[i:i + len(x)] += x * v
    fin = int(.03 * FS)
    y[-fin:] *= np.linspace(1, 0, fin)
    return y


def barrido(s, f0, f1, arm=(1, .3, .1), curva=1):
    """Tono que se desliza de f0 a f1."""
    t = eje(s)
    f = f0 * (f1 / f0) ** ((t / s) ** curva)
    fase = 2 * np.pi * np.cumsum(f) / FS
    return sum(a * np.sin(fase * (i + 1)) for i, a in enumerate(arm))


def soplo(s, pico=.5, bajo=300, alto=5000):
    t = eje(s) / s
    return ruido(s, bajo, alto) * np.where(t < pico, (t / pico) ** 2, ((1 - t) / (1 - pico)) ** 1.5)


def golpe(f=70, s=.5, crujido=.5):
    t = eje(s)
    return barrido(s, f * 2.6, f, (1, .4)) * np.exp(-t * 11) + ruido(s, 200, 7000) * np.exp(-t * 34) * crujido


def madera(f):
    t = eje(.12)
    return (np.sin(2 * np.pi * f * t) + .6 * np.sin(2 * np.pi * f * 2.7 * t)) * np.exp(-t * 55) + ruido(.12, 1500, 9000) * np.exp(-t * 160) * .5


def campana(f, s=1.2, caida=4):
    return nota(f, s, .002, caida, (1, 0, .4, .1, .25)) + nota(f * 2.76, s, .002, caida * 1.8, (.35,))


def metal(notas, s=.6, caida=2.4):
    t = eje(s)
    y = sum(np.sin(2 * np.pi * midi(n) * (k + 1) * t + .4 * np.sin(2 * np.pi * 5.5 * t)) / (k + 1) ** 1.1 for n in notas for k in range(7))
    return y * np.minimum(1, t / .03) * np.exp(-t * caida)


def maullido():
    s = .75
    t = eje(s) / s
    f = 520 + 330 * np.sin(np.pi * t ** .8)
    fase = 2 * np.pi * np.cumsum(f) / FS
    voz = sum(np.sin(fase * k) * np.exp(-((k * f - 900 - 900 * np.sin(np.pi * t)) / 750) ** 2) for k in range(1, 9))
    return voz * np.sin(np.pi * t) ** .6


def timbre():
    y = silencio(1.1)
    for k in range(26):
        y = suma(1.1, (y, 0, 1), (campana(1850 if k % 2 else 2250, .16, 14), k * .04, .5))
    return y


def sorbo():
    s = 1.3
    t = eje(s) / s
    return ruido(s, 500, 4200) * (.5 + .5 * np.sin(2 * np.pi * 21 * t * s)) * np.sin(np.pi * t) ** .5 + barrido(s, 260, 760, (.35, .2)) * np.sin(np.pi * t)


def trueno(s=2.4):
    t = eje(s)
    return ruido(s, 25, 260) * np.exp(-t * 1.5) * (1 + .5 * np.sin(t * 19)) + ruido(s, 300, 9000) * np.exp(-t * 13) * .7


def grillos():
    y = silencio(3)
    pip = np.sin(2 * np.pi * 4300 * eje(.03)) * np.sin(np.pi * eje(.03) / .03)
    return suma(3, *[(pip, a + k * .045, .5) for a in (.1, .9, 1.75, 2.5) for k in range(5)])


def gotas():
    return suma(1.1, *[(barrido(.09, f, f * 1.9, (1,)) * np.exp(-eje(.09) * 28), i * .11, .6) for i, f in enumerate((620, 880, 700, 990, 760, 1100, 840, 1240))])


def arpegio(notas, paso=.09, s=1.6):
    return suma(s, *[(campana(midi(n), s - i * paso, 4), i * paso, .4) for i, n in enumerate(notas)])


SONIDOS = {
    "ramen-relampago": {
        "clac": lambda: suma(.35, (madera(1250), 0, 1), (madera(1650), .035, .8)),
        "dragon": lambda: suma(1.4, (soplo(1.3, .65, 90, 2600), 0, 1), (barrido(1.2, 90, 210, (1, .7, .5, .4)) * np.sin(np.pi * eje(1.2) / 1.2), .1, .35)),
        "boing": lambda: barrido(.8, 150, 210, (1, .5, .3)) * (1 + .6 * np.sin(2 * np.pi * 17 * eje(.8))) * np.exp(-eje(.8) * 4.5),
        "trueno": trueno,
        "caida": lambda: barrido(1.1, 1500, 340, (1, .12), 1.3) * np.sin(np.pi * eje(1.1) / 1.1) ** .4,
        "miau": maullido,
        "sorbo": sorbo,
        "grillos": grillos,
    },
    "capitana-cometa": {
        "timbre": timbre,
        "zum": lambda: suma(1, (soplo(.95, .4, 250, 6500), 0, 1), (barrido(.9, 240, 900, (.5, .2)) * np.sin(np.pi * eje(.9) / .9), 0, .4)),
        "paf": lambda: suma(.7, (golpe(62, .6, .9), 0, 1), (ruido(.18, 900, 7000) * np.exp(-eje(.18) * 26), .01, .7)),
        "fanfarria": lambda: suma(1.5, (metal((60, 64, 67), .2), 0, .5), (metal((60, 64, 67), .2), .2, .5), (metal((65, 69, 72, 77), 1.1), .4, .6)),
        "domingo": lambda: suma(2.6, (metal((36, 42, 43), 2.5, .9), 0, .6), (golpe(45, 1, .1), 0, 1), (golpe(45, 1, .1), 1.1, .7)),
    },
    "gato-y-cactus": {
        "ay": lambda: suma(.5, (nota(midi(88), .4, .001, 12), 0, .7), (barrido(.25, 900, 1500, (1, .3)) * np.exp(-eje(.25) * 9), .03, .5)),
        "gotas": gotas,
        "mustio": lambda: suma(1.4, *[(barrido(.34, midi(n) * 1.03, midi(n) * .97, (1, .5, .35, .2)) * np.sin(np.pi * eje(.34) / .34) ** .5, i * .32, .5) for i, n in enumerate((60, 59, 58, 57))]),
        "sillon": lambda: suma(.7, (golpe(85, .4, .1), 0, 1), (soplo(.5, .15, 200, 1600), .05, .35)),
        "estrellas": lambda: arpegio((88, 93, 97, 100, 105), .07),
        "flor": lambda: arpegio((72, 76, 79, 84), .1),
    },
    "planta-menos-siete": {
        "boton": lambda: suma(1.4, (madera(420), 0, .9), (golpe(48, 1.2, .1), .08, .8)),
        "puertas": lambda: suma(2.4, (soplo(1.7, .7, 120, 1500), 0, .7), (barrido(1.7, 410, 330, (1, .6, .5, .4)) * np.sin(np.pi * eje(1.7) / 1.7) ** 2, .1, .16), (golpe(40, 1, .3), 1.55, 1)),
        "llegada": lambda: suma(2, (campana(midi(76), 1.7, 2.2), 0, .6), (campana(midi(72), 1.4, 2.2), .42, .6)),
        "susto": lambda: suma(2.2, (metal((49, 50, 55, 56), 2, 1.3), 0, .5), (golpe(38, 1.2, .2), 0, 1)),
    },
    "las-diez-y-diez": {
        "campanilla": lambda: suma(1.2, *[(campana(2100 + 180 * (k % 2), .5, 9), k * .1, .5 / (1 + k * .3)) for k in range(6)]),
        "trueno": trueno,
        "mesa": lambda: suma(.8, (golpe(75, .7, .8), 0, 1), (madera(300), .01, .5)),
        "campanadas": lambda: suma(3.2, (campana(midi(60), 2.8, 1.4), 0, .6), (campana(midi(64), 2.4, 1.4), .7, .5)),
    },
}


def main():
    trabajos = [(RAIZ / comic / "assets/audio" / f"{n}.mp3", f()) for comic, s in SONIDOS.items() for n, f in s.items()]
    with ThreadPoolExecutor(4) as cola:
        list(cola.map(lambda x: guarda(x[0], x[1], .7), trabajos))
    print(len(trabajos), "efectos")


if __name__ == "__main__":
    main()
