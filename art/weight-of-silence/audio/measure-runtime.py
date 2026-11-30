"""Измеряет PCM-запись браузерного аудиографа и сохраняет WAV для прослушивания."""
from array import array
import hashlib
import json
from math import log10, sqrt
from pathlib import Path
import subprocess
import wave

out = Path('review/WS-11')
source = json.loads((out / 'runtime-pcm.json').read_text())
report = json.loads((out / 'runtime-smoke.json').read_text())
silence_time = next(row['audioTime'] for row in report['rows'] if row['label'] == 'тишина у ватерлинии')
quiet = []
channels = [array('f'), array('f')]
for block in source['chunks']:
    for index, values in enumerate(block['channels']):
        channels[index].extend(values)
        if silence_time - .65 <= block['time'] <= silence_time - .25:
            quiet.extend(values)
assert quiet and max(abs(value) for value in quiet) == 0
interleaved = array('h')
peak = 0
squares = 0
for left, right in zip(*channels):
    for value in (left, right):
        peak = max(peak, abs(value))
        squares += value * value
        interleaved.append(round(max(-1, min(1, value)) * 32767))
wave_path = out / 'runtime-sequence.wav'
with wave.open(str(wave_path), 'wb') as stream:
    stream.setnchannels(2)
    stream.setsampwidth(2)
    stream.setframerate(source['sampleRate'])
    stream.writeframes(interleaved.tobytes())
result = {
    'sampleRate': source['sampleRate'], 'frames': len(channels[0]),
    'duration': len(channels[0]) / source['sampleRate'],
    'peak': peak, 'peakDbfs': 20 * log10(peak),
    'rmsDbfs': 20 * log10(sqrt(squares / len(interleaved))),
    'silentComponents': len(quiet), 'silencePeak': 0,
    'silenceAudioContextSeconds': [silence_time - .65, silence_time - .25],
    'wavSha256': hashlib.sha256(wave_path.read_bytes()).hexdigest(),
}
(out / 'runtime-measurements.json').write_text(json.dumps(result, indent=2) + '\n')
meter = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(wave_path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                       capture_output=True, text=True, check=True)
(out / 'runtime-levels.log').write_text(meter.stderr)
(out / 'runtime-pcm.json').unlink()
print(json.dumps(result))
