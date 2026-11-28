"""Создаёт три синхронных петли авторской партитуры."""
import math
import pathlib
import subprocess
from array import array

rate = 22050
length = 18
out = pathlib.Path(__file__).resolve().parents[2] / 'public/audio'
out.mkdir(parents=True, exist_ok=True)
for layer in ('drone', 'metal', 'pulse'):
    samples = array('h')
    for i in range(rate * length):
        t = i / rate
        phase = math.tau * t / length
        if layer == 'drone':
            signal = sum(math.sin(phase * k + .32 * math.sin(phase)) / (j+1) for j,k in enumerate((660,991,1320,1982)))
        elif layer == 'metal':
            signal = sum(math.sin(phase*k+1.4*math.sin(phase*(j+1))) / (1+j) for j,k in enumerate((1980,2803,3961,5630))) * (.52+.42*math.cos(phase))
        else:
            beat = sum(math.exp(-((t-start)/.34)**2) for start in (1.9,7.1,8.2,15.4))
            signal = beat * (math.sin(phase*882)+.6*math.sin(phase*1764))
        samples.append(int(signal*8800))
    subprocess.run(['ffmpeg','-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','1','-i','-','-c:a','libvorbis','-q:a','4',str(out/(layer+'.ogg'))],input=samples.tobytes(),check=True)
