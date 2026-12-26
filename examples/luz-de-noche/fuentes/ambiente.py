"""Síntesis determinista de la costa, la sintonía y el tema del faro."""
from pathlib import Path
from math import sin, exp, tau, pi
import struct
import random
import wave

base = Path(__file__).resolve().parents[1] / 'assets/audio'
rng = random.Random(253)
rate = 22050
def write(name, duration, sample):
    data = bytearray()
    for n in range(round(duration * rate)):
        t = n / rate
        edge = min(1.0, t * 20, (duration - t) * 20)
        data.extend(struct.pack('<h', int(30000 * edge * max(-1, min(1,sample(t))))))
    with wave.open(str(base / (name + '.wav')), 'wb') as f:
        f.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
        f.writeframes(data)

slow = 0.0
fast = 0.0
def sea(t):
    global slow,fast
    sample = rng.uniform(-1,1)
    slow += .036*(sample-slow)
    fast += .28*(sample-fast)
    surf = (.5+.5*sin(t*tau/6 + sin(t*tau/12)))**2
    return (.5+.4*surf)*slow+(.08+.45*surf)*(fast-slow)+.045*sin(t*tau*73)
def dial(t):
    noise = rng.uniform(-1,1)
    tone = sin(t*tau*(430 + 570*min(t,.4))) + .35*sin(t*tau*975)
    return (.32*noise+.15*tone)*exp(-t*3) + .21*sin(t*tau*784)*exp(-125*(t-.5)**2)
def song(t):
    notes = [261.63,392,493.88,587.33,659.25,587.33,392,329.63,220,329.63,440,523.25,392,329.63,293.66,196]
    value = 0
    for i, freq in enumerate(notes):
        u = t-i
        if 0 <= u < 4:
            value += .31*(1-exp(-u*16))*exp(-u*1.35)*(sin(tau*freq*u)+.14*sin(2.003*tau*freq*u))
    return value
write('mar',12,sea)
write('sintonia',.85,dial)
write('nana',16,song)
