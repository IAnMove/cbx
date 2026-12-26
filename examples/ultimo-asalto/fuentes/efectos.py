"""Efectos originales de la velada. Con numpy y ffmpeg. Sin grabaciones externas."""
import sys
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from sonido import FS, eje, guarda, pon, ruido  # noqa: E402

OUT = AQUI.parent / "assets/audio"
rng = np.random.default_rng(26)


def guardar(nombre, audio):
    guarda(OUT / (nombre + ".mp3"), audio, pico=.86, k="96k")


def gong():
    t = eje(2.45)
    # Vibraciones no armónicas de la placa, con batidos y un golpe de madera.
    y = sum(a * (np.sin(2 * np.pi * f * t) + .43 * np.sin(2 * np.pi * (f + 4.5) * t))
            * np.exp(-k * t) for f, a, k in
            [(518, .61, 2.2), (935, .94, 2.8), (1371, .52, 4), (1960, .34, 3.8),
             (2011, .32, 4.9), (2994, .26, 6), (3876, .16, 5.3)])
    y += 3.9 * ruido(2.45, 600, 5600) * np.exp(-210 * t)
    return y * np.minimum(1, t / .0008) * np.minimum(1, (2.45 - t) / .16)


def cuero(grave, seco):
    t = eje(.46)
    bajo = np.sin(2 * np.pi * (grave * t + 2.6 * (1 - np.exp(-70 * t)))) * np.exp(-24 * t)
    cuerpo = ruido(.46, 120, 450) * np.exp(-34 * t)
    palma = ruido(.46, 580, 2800) * np.exp(-58 * t)
    crujido = ruido(.46, 2400, 7700) * np.exp(-138 * t)
    y = (bajo + cuerpo * 3.6 + palma * 3.1 + crujido * seco) * np.minimum(1, t / .0009)
    return np.tanh(.67 * y) + np.roll(y, int(.041 * FS)) * .076 + np.roll(y, int(.083 * FS)) * .042


def pulso():
    t = eje(.38)
    p = (np.sin(2 * np.pi * 63 * t) + .41 * np.sin(2 * np.pi * 91 * t))
    p = (p + .7 * ruido(.38, 40, 190)) * np.minimum(1, t / .013) * np.exp(-21 * t)
    y = np.zeros_like(eje(3.55))
    for seg in [0, .65, 1.28, 1.99, 2.72]:
        pon(y, p, seg)
        pon(y, p, seg + .15, .55)
    return y


def palmas():
    t = eje(3.25)
    y = .4 * ruido(3.25, 285, 1570) + .15 * ruido(3.25, 1550, 7200)
    # Cada espectador conserva su cadencia, con pequeñas irregularidades.
    for _ in range(38):
        tempo = rng.uniform(.21, .5)
        seg, dur = rng.uniform(0, .37), rng.uniform(.048, .11)
        u = eje(dur)
        clap = (ruido(dur, 625, 2200) + .58 * ruido(dur, 2600, 6400)) * np.exp(-u * 5 / dur)
        while seg < 3.1:
            pon(y, clap, seg, rng.uniform(.12, .94))
            seg += tempo * rng.uniform(.89, 1.09)
    return y * np.minimum(1, t / .24) * np.minimum(1, (3.25 - t) / 1.27)


if __name__ == "__main__":
    guardar("campana", gong())
    guardar("cuero", cuero(128, 3.6))
    impacto = cuero(77, 2.6)
    guardar("golpe", impacto)
    guardar("latido", pulso())
    guardar("bloqueo", cuero(106, 4.9))
    guardar("aplausos", palmas())
    # El vídeo del teléfono devuelve el mismo golpe, diminuto y sin graves.
    f = np.fft.rfftfreq(len(impacto), 1 / FS)
    telefono = (f > 660) & (f < 3650)
    guardar("repeticion", np.fft.irfft(np.fft.rfft(impacto) * telefono))
