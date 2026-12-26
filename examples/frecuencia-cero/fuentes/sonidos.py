"""Ambiente y señales de radio de Frecuencia cero. Requiere NumPy y FFmpeg."""

import sys
from pathlib import Path
import numpy as np

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[2] / "scripts/taller"))
from sonido import FS, eje, guarda, pon, ruido

SALIDA = AQUI.parent / "assets/audio"


def emitir(nombre, onda, pico=.73):
    guarda(SALIDA / f"{nombre}.mp3", onda, pico=pico, k="96k")


def pulso(hz, duracion):
    t = eje(duracion)
    borde = np.clip(np.minimum(t, duracion - t) / .008, 0, 1)
    return borde * (np.sin(2 * np.pi * hz * t) + .18 * np.sin(2 * np.pi * hz * 2 * t))


def golpes(tipo):
    # La misma llamada de la puerta, primero por radio y después en madera.
    y = np.zeros_like(eje(1.86))
    for inicio, duracion in [(0.08, .11), (.30, .11), (.75, .41)]:
        t = eje(.65)
        if tipo == "puerta":
            golpe = sum(np.sin(2*np.pi*f*t) * np.exp(-k*t)
                        for f, k in [(128, 28), (242, 19), (457, 38), (922, 95)])
            golpe += 3 * ruido(.65, 600, 4500) * np.exp(-165*t)
            pon(y, golpe, inicio, 1.35 if duracion > .2 else 1)
        else:
            pon(y, pulso(785 if tipo == "senal" else 610, duracion), inicio)
            pon(y, pulso(790, duracion), inicio+.17, .14)
    return y


def generar():
    # Bandas de aire entre los pilares y motor de seguimiento de la antena.
    t = eje(16)
    sal = ruido(16, 42, 245) * .8
    sal += ruido(16, 250, 1220) * (.44 + .34 * np.cos(2*np.pi*3*t/16))
    sal += ruido(16, 1300, 7200) * (.22 + .18 * np.sin(2*np.pi*2*t/16))
    sal += .09 * np.sin(2*np.pi*81*t + .42*np.cos(2*np.pi*t/16))
    emitir("salina", sal, .56)

    t = eje(12)
    fondo = ruido(12, 360, 3550) * (.39 + .17*np.sin(2*np.pi*7*t/12))
    fondo += .1*np.sin(2*np.pi*94*t) + .04*np.sin(2*np.pi*188*t)
    fondo += .028*np.sin(2*np.pi*895*t + 130*np.sin(2*np.pi*t/12))
    emitir("portadora", fondo, .38)

    emitir("puerta", golpes("puerta"))
    emitir("senal", golpes("senal") + .24*ruido(1.86, 300, 4100))
    emitir("respuesta", golpes("respuesta"))
    t = eje(.85)
    emitir("contacto", ruido(.85, 370, 5200) * np.exp(-9*t)
           + .31*np.sin(2*np.pi*(1130*t - 550*t*t))*np.exp(-5*t))
    t = eje(1.65)
    emitir("radar", np.sin(2*np.pi*(1040*t - 98*t*t))*np.exp(-4*t)
           + .33*np.sin(2*np.pi*520*t)*np.exp(-3*t))
    y = np.zeros_like(eje(.56))
    pon(y, pulso(608, .05), .02)
    pon(y, pulso(1216, .13), .13)
    emitir("rele", y)
    t = eje(3.2)
    paso = np.sin(np.pi*t/3.2)**2
    rugido = ruido(3.2, 35, 340) + .21 * ruido(3.2, 350, 4700)
    emitir("grieta", paso*(rugido + .18*np.sin(2*np.pi*(720*t - 99*t*t))))
    t = eje(1.8)
    emitir("corte", ruido(1.8, 460, 4200) * np.exp(-3*t)
           + .15*np.sin(2*np.pi*(487*t + 340*t*t))*np.exp(-2.4*t))
    t = eje(2.6)
    emitir("vuelo", np.sin(np.pi*t/2.6)**2 * (ruido(2.6, 50, 520)
           + .38 * ruido(2.6, 530, 4400) + .16*np.sin(2*np.pi*(92*t+97*t*t))))


if __name__ == "__main__":
    generar()
