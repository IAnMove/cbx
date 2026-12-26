"""Paisaje sonoro de El mar de arriba. Síntesis sin muestras ni música."""
import numpy as np
from efectos import barrido, campana, golpe, soplo, suma
from sonido import FS, eje, guarda, pon, ruido

azar = np.random.default_rng(746)
TAU = np.pi * 2


def mar(s):
    """Trenes de espuma desfasados sobre el rumor grave de la resaca."""
    u = eje(s) / s
    rompiente = .5 + .5 * np.cos(TAU * 3 * u + .45 * np.cos(TAU * u))
    agua = ruido(s, 55, 390) * (.28 + .6 * rompiente)
    agua += ruido(s, 380, 1850) * (.15 + rompiente ** 2 * .7)
    agua += ruido(s, 1700, 9000) * (.32 + .3 * np.sin(TAU * 3 * u)) ** 2
    for i in [2.4, 8.3, 13.9]:
        pon(agua, gotas(2.7, 67), i, .08)
    return agua


def aire(s):
    u = eje(s) / s
    rafaga = .5 + .5 * np.sin(TAU * 3 * u) * np.sin(TAU * 2 * u)
    return ruido(s, 95, 460) * (.15 + rafaga) + ruido(s, 720, 4700) * rafaga ** 2 * .4


def voz(duracion, registro):
    """Cada ballena curva la voz en dos sílabas con armónicos y un eco corto."""
    u = eje(duracion) / duracion
    tono = registro * np.interp(u, [0, .13, .32, .39, .59, .87, 1],
                              [.87, 1.07, .98, .93, 1.24, .98, .88])
    tono *= 1 + .014 * np.sin(TAU * u * 9)
    fase = TAU * np.cumsum(tono) / FS
    timbre = np.sin(fase) + .28 * np.sin(2 * fase + u * 3) + .12 * np.sin(3 * fase + u)
    perfil = np.exp(-((u - .17) / .099) ** 2) + 1.25 * np.exp(-((u - .63) / .20) ** 2)
    canto = (timbre + .22 * ruido(duracion, 370, 1250)) * perfil * np.sin(np.pi * u) ** .25
    return suma(duracion + .44, (canto, 0, 1), (canto, .126, .18), (canto, .287, .10))


def gotas(s, cantidad):
    piezas = []
    for _ in range(cantidad):
        f = azar.uniform(390, 2400)
        gota = barrido(.08, f, f * 1.48, (1, .16)) * np.exp(-eje(.08) * 55)
        piezas.append((gota, azar.uniform(.01, s - .07), azar.uniform(.1, .5)))
    return suma(s, *piezas)


def sintetizar(ruta):
    def crear(nombre, senal, pico=.72):
        guarda(ruta / f"{nombre}.mp3", senal, pico, "96k")

    crear("oleaje", mar(16), .46)
    crear("corriente", aire(12), .40)
    crear("cuchara", suma(.98, (golpe(115, .18), 0, .36), (golpe(134, .15), .12, .26),
                           (campana(1420, .61, 8), .29, .37), (gotas(.73, 23), .22, .39)))
    crear("chapuzon", suma(1.15, (golpe(115, .43, .14), 0, .61),
                            (soplo(.77, .12, 340, 5800), 0, 1), (gotas(.95, 64), .11, .38)))
    criar = voz(1.02, 481)
    madre = voz(2.04, 147)
    crear("cria", suma(1.65, (criar, .02, .75), (gotas(.65, 17), .32, .67),
                       (soplo(.42, .16, 1700, 6400), .29, .5)), .54)
    crear("llamada", madre, .61)
    crear("cascada", suma(2, (soplo(1.83, .20, 70, 800), 0, .82),
                          (soplo(1.65, .29, 850, 7600), .05, .6), (gotas(1.67, 144), .12, .24)))
    crear("inspiracion", suma(1.78, (soplo(1.75, .88, 110, 620), 0, 1),
                              (soplo(1.49, .85, 480, 4200), .13, .63)))
    elevar = barrido(1.12, 235, 1130, (1, .17), curva=.83) * np.sin(np.pi * eje(1.12) / 1.12)
    crear("subida", suma(1.43, (soplo(1.38, .32, 230, 5500), 0, .82), (elevar, .03, .15)))
    crear("caracolas", suma(3.12, (madre, 0, .86), (criar, .82, .51),
                             (gotas(.57, 14), 1.87, .35), (soplo(2.4, .58, 850, 4600), .28, .40)), .63)
    crear("campana", suma(2.52, (campana(915, 1.63, 2.45), 0, .6),
                          (campana(915, 1.73, 2.2), .58, .48)))
    paso = suma(.39, (golpe(107, .22), 0, .4), (gotas(.35, 18), .015, .42))
    crear("charco", suma(.97, (paso, 0, 1), (paso, .41, .83)))
    crear("visita", suma(2.37, (voz(1.47, 166), .03, .6), (gotas(1.17, 132), .63, .51),
                         (soplo(1.51, .28, 380, 6600), .41, 1)))
