"""Foley del desierto. Síntesis determinista con NumPy y ffmpeg."""
import numpy as np
from sonido import eje, guarda, ruido, nota, pon, FS
from efectos import barrido, golpe, soplo, madera, suma, silencio

def producir(dir):
    def escribir(nombre, y):
        guarda(dir / (nombre+".mp3"), y, pico=.76, k="96k")
    def ave(a,b,s):
        return barrido(s,a,b,(1,.19,.04),.7)*np.sin(np.pi*eje(s)/s)**1.5
    def hierro(f,s=.6):
        return sum(nota(f*k,s,.001,8+j,(1,))*v for j,(k,v) in enumerate([(1,.8),(1.54,.6),(2.71,.45),(4.13,.37)]))
    def roza(s,b=800):
        return ruido(s,b,9000)*np.exp(-eje(s)*23)
    def chorro(s,densidad):
        azar=np.random.default_rng(42)
        y=ruido(s,650,12000)*.27+ruido(s,90,600)*.09
        for t in azar.uniform(0,s,int(densidad*s)):
            f=azar.uniform(570,1800)
            pon(y,barrido(.05,f,f*1.6,(1,.06))*np.exp(-eje(.05)*120),t,azar.uniform(.01,.1))
        return y
    escribir("viento",ruido(9,65,340)*(.48+.19*np.sin(eje(9)*np.pi*2/9))+.095*ruido(9,480,950))
    escribir("brisa",ruido(11,70,600)*.55+.28*ruido(11,750,4500))
    escribir("lluvia",chorro(9,90))
    escribir("pasos",suma(2.4,*[(suma(.48,(golpe(61,.35,.3),0,.4),(soplo(.34,.09,340,5600),0,.87),
                           (hierro(1710,.27),.06,.07)), t,v) for t,v in [(0,.75),(.7,1),(1.37,.78),(1.99,.53)]]))
    escribir("aleteo",suma(.87,*[(soplo(.21,.21,520,7200),j*.13,1.-j*.18) for j in range(4)]))
    escribir("vacia",suma(.9,(madera(205),0,.8),(madera(240),.21,.48),(roza(.29),.23,.3),(madera(182),.47,.72)))
    escribir("cadena",suma(2,*[(hierro(f),t,v) for t,f,v in [(0,420,1),(.083,644,.64),(.61,418,.44),(.78,644,.32)]]))
    escribir("tambor",suma(1.1,*[(hierro(1200,.25),.054*i,.28) for i in range(5)],(roza(.4),.15,.42),(golpe(175,.31,.8),.4,.8)))
    escribir("martillo",suma(.4,(roza(.1),0,.9),(hierro(1550,.24),.03,.36),(golpe(315,.18,.81),.12,.84)))
    escribir("aviso",suma(1.5,(ave(2190,3300,.16),0,.7),(ave(2900,1760,.26),.17,1),(ave(2450,3150,.1),.48,.63)))
    escribir("gota",ave(465,1030,.13))
    crack=golpe(65,1.4,2.3)+ruido(1.4,120,5200)*np.exp(-eje(1.4)*7)*1.6
    escribir("estampido",suma(2.35,(crack,0,1),(crack,.22,.33),(crack,.47,.21),(crack,.79,.095)))
    escribir("oleada",suma(2.1,(chorro(2,125)*np.exp(-eje(2)*1.54),0,1),(soplo(1.65,.18,60,960),0,.4)))
    escribir("sorbitos",suma(1.7,*[(ave(f,f*1.62,.105),i*.25,.3) for i,f in enumerate([580,816,515,682])]))
    escribir("canto",suma(2.5,*[(ave(a,b,s),t,.42) for t,a,b,s in [(0,1890,3020,.23),(.22,3220,1890,.14),(.48,2050,3360,.35),(1.04,1600,3100,.184),(1.26,2970,2350,.43)]]))
