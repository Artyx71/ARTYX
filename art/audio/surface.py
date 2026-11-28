"""Синтезирует стереоприбой из глубокого наката, срыва гребня и спада пены."""
from array import array
import math
from pathlib import Path
import random
import subprocess

RATE = 32000
DURATION = 32
BLOCK = 160
# Накаты разной силы перекрываются; задержка на канале перемещает гребень в стереополе.
BREAKERS = [(0.9, .74, .19), (5.25, 1.0, -.23), (11.4, .61, .16),
            (14.6, .9, .28), (20.8, .77, -.16), (25.65, .96, -.27), (30.0, .53, .17)]


def envelopes(t, side):
    body, foam = .11, .015
    for crest, strength, delay in BREAKERS:
        distance = (t - crest - side * delay + DURATION / 2) % DURATION - DURATION / 2
        width = 1.50 if distance < 0 else .85
        body += strength * math.exp(-.5 * (distance / width) ** 2)
        burst = distance - .38
        foam += strength * math.exp(-.5 * (burst / (.32 if burst < 0 else 1.42)) ** 2)
    return body, foam


def render():
    rng = random.Random(7119)
    audio = array('f')
    rumble = [0., 0.]
    wash = [0., 0.]
    spray = [0., 0.]
    for block in range(RATE * DURATION // BLOCK):
        t = block * BLOCK / RATE
        gains = [envelopes(t, side) for side in (-1, 1)]
        next_gains = [envelopes(t + BLOCK / RATE, side) for side in (-1, 1)]
        for i in range(BLOCK):
            common = rng.uniform(-1, 1)
            for ch in (0, 1):
                white = .38 * common + .62 * rng.uniform(-1, 1)
                body, foam = (a + (b-a)*i/BLOCK for a,b in zip(gains[ch], next_gains[ch]))
                rumble[ch] += .024 * (white-rumble[ch])
                wash[ch] += (.08+.10*body) * (white-wash[ch])
                spray[ch] += (.22+.29*foam) * (white-spray[ch])
                audio.append(body * (3.5*rumble[ch] + wash[ch]) + foam*(spray[ch]-wash[ch])*1.2)
    # Скрещиваем хвост и начало перед обрезкой; граница петли продолжает ту же волну.
    blend = int(.20 * RATE) * 2
    for i in range(blend):
        a = (i//2) / (blend//2)
        audio[i] = (1-a)*audio[len(audio)-blend+i] + a*audio[i]
    del audio[-blend:]
    scale = 29200/max(abs(x) for x in audio)
    return array('h', (round(scale*x) for x in audio))


if __name__ == '__main__':
    path = Path(__file__).resolve().parents[2] / 'public/audio/surface-swell.ogg'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-f','s16le',
                    '-ar',str(RATE),'-ac','2','-i','-','-c:a','libvorbis','-q:a','5',str(path)],
                   input=render().tobytes(),check=True)
