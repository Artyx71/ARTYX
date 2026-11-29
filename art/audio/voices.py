"""Нарезает лицензированные голоса без изменения высоты, нормирует пик и экспортирует Ogg."""
from array import array
import hashlib
import json
import math
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
SOURCES = ROOT / 'review/HF-08/audio-reference/originals'
EVIDENCE = ROOT / 'review/HF-08/audio'
CUES = [
    ('humpback-song', 'iceland-humpback.wav', 60.30, 7.10, 16000, 2,
     '778dcc23249fbaa499bf71aee3f8193d0da49f0694f9effdbded5957bd159185',
     'highpass=f=65,lowpass=f=6500,afade=t=in:d=0.08,afade=t=out:st=6.85:d=0.25'),
    ('gull-flight', 'herring-gull-flight.mp3', 6.08, 2.10, 24000, 3,
     'ae6efd68b13693c81b875720af6783eea5281a6606d27c67673d420424d59fea',
     'highpass=f=400,lowpass=f=9500,afade=t=in:d=0.025,afade=t=out:st=1.98:d=0.12'),
]


def pcm(arguments):
    data = subprocess.check_output(['ffmpeg', '-hide_banner', '-loglevel', 'error', *arguments,
                                    '-f', 'f32le', '-ac', '1', '-'])
    return array('f', data)


def levels(samples):
    return {'peak_dbfs': 20 * math.log10(max(abs(s) for s in samples)),
            'rms_dbfs': 10 * math.log10(sum(s*s for s in samples) / len(samples))}


def render():
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    report = []
    for name, original, start, duration, rate, quality, digest, filters in CUES:
        source = SOURCES / original
        assert hashlib.sha256(source.read_bytes()).hexdigest() == digest, original
        samples = pcm(['-ss', str(start), '-i', str(source), '-t', str(duration),
                       '-af', filters, '-ar', str(rate)])
        gain = 10 ** (-3 / 20) / max(abs(s) for s in samples)
        normalized = array('f', (s * gain for s in samples))
        target = ROOT / 'public/audio' / f'{name}.ogg'
        command = ['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le',
                   '-ar', str(rate), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', str(quality), str(target)]
        subprocess.run(command, input=normalized.tobytes(), check=True)
        decoded = pcm(['-i', str(target)])
        report.append({'file': str(target.relative_to(ROOT)), 'original': original,
                       'source_start_seconds': start, 'duration_seconds': duration,
                       'rate': rate, 'quality': quality, 'filters': filters,
                       'normalization_gain_db': 20 * math.log10(gain),
                       'bytes': target.stat().st_size,
                       'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
                       'filtered': levels(samples), 'normalized': levels(normalized),
                       'decoded': levels(decoded)})
    (EVIDENCE / 'voice-levels.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    render()
