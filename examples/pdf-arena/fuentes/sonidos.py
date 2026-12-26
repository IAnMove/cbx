"""Sonidos mecánicos, papel, público y pequeños gestos hechos con NumPy."""
import numpy as np
from sonido import eje, guarda, ruido, nota, FS, pon
from efectos import soplo, madera, barrido, golpe, suma, silencio, campana

def producir(dir):
    def fx(k,y):
        guarda(dir/(k+".mp3"),y,.73,k="96k")
    def papel(s):
        return ruido(s,1700,9200)*(np.abs(ruido(s,5,85))**1.25)*np.sin(np.pi*eje(s)/s)
    def silbo(s,a,b):
        return barrido(s,a,b,(1,.15),.76)*np.sin(np.pi*eje(s)/s)**.75
    azar=np.random.default_rng(42)
    gente=ruido(7,220,780)*.18+ruido(7,830,4100)*.05
    for _ in range(72):
        f=azar.uniform(190,450)
        pon(gente,silbo(.87,f,f*azar.uniform(.84,1.3)),azar.uniform(0,7),.011)
    fx("grada",gente)
    fx("micro",suma(.6,(ruido(.09,580,4700),.02,.37),(silbo(.23,1280,2067),.08,.14),(madera(301),.02,.5)))
    fx("reloj",suma(1.02,*[(madera(1300-i%2*530),i*.155,.6) for i in range(6)]))
    fx("motor",suma(1.3,(silbo(.65,74,148),0,.86),(silbo(.83,88,225),.44,1),(soplo(1.19,.7,80,440),0,.7)))
    fx("salida",suma(1.74,(nota(990,.32,.001,4),0,.4),(silbo(1.7,125,512),.02,1),(soplo(1.35,.27,130,3200),.16,.85)))
    fx("torbellino",suma(1.57,(soplo(1.5,.5,250,3600),0,.4),*[(papel(.28),t,.7) for t in (0,.12,.19,.53,.62,.89,1.16)]))
    fx("freno",suma(1.28,(silbo(1,1410,520),0,.6),(silbo(.75,1727,674),.18,.36),(soplo(1.2,.25,210,3100),0,1.24),(golpe(98,.34),.81,.5)))
    fx("cruje",suma(.86,(papel(.38),0,1),(papel(.33),.47,.78),(silbo(.42,923,765),.18,.18)))
    fx("meta",suma(1.36,(campana(980,.94),0,.85),(campana(1240,.96),.25,.78),(papel(.33),.13,.37)))
    fx("telefono",suma(1.16,*[(campana(1670,.28,10),j*.063,.55) for j in [0,1,2,3,7,8,9,10]]))
    fx("pliegue",suma(.55,(papel(.23),0,1),(madera(710),.16,.5),(papel(.2),.2,.82)))
    fx("pasitos",suma(1.03,*[(madera(int(630+j%2*218)),.12*j,.8) for j in range(7)]))
    fx("salvo",suma(.78,(silbo(.19,1050,1580),0,.5),(silbo(.32,1080,1800),.22,.44)))
    fx("error",suma(.51,(nota(103,.38,.002,3,(1,.2,.3,.2,.27,.12)),0,.58),(madera(320),.01,.5)))
    fx("ovacion",suma(3.7,(gente[:len(eje(3.6))]*np.sin(np.pi*eje(3.6)/3.6)**.66,0,.91),
              (silbo(.63,1680,1950),.49,.044),(silbo(.53,1600,1250),1.2,.042),
              *[(ruido(.06,950,6300)*np.exp(-eje(.06)*55),azar.uniform(.24,3.43),azar.uniform(.024,.082)) for _ in range(170)]))
