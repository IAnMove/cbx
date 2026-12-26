"""Motivo de cuatro notas de caja de música y una ola suave, sin muestras externas."""
import math
import random
import struct
import wave
from pathlib import Path

rate = 32000
notes = [(0.035, 523.25), (0.32, 783.99), (0.67, 659.25), (1.22, 392)]
rng = random.Random(217)
noise = 0.0
sound = bytearray()
for n in range(rate * 4):
    t = n / rate
    noise = noise * 0.89 + 0.11 * rng.uniform(-1, 1)
    sample = noise * 0.21 * math.sin(math.pi * t / 4) ** 2
    for start, freq in notes:
        u = t - start
        if u < 0:
            continue
        phase = math.tau * freq * u
        env = (1 - math.exp(-u * 170)) * math.exp(-u * 2.45)
        tone = math.sin(phase) + 0.25 * math.sin(phase * 2.003) * math.exp(-u * 3)
        tone += 0.14 * math.sin(phase * 4.12) * math.exp(-u * 9)
        sample += 0.33 * env * tone
    sample *= min(1.0, (4 - t) * 4)
    sound.extend(struct.pack('<h', int(sample * 32767)))
with wave.open(str(Path(__file__).resolve().parents[1] / 'assets/audio/senal.wav'), 'wb') as out:
    out.setparams((1, 2, rate, 0, 'NONE', 'NONE'))
    out.writeframes(sound)
