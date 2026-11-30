"""Экспортирует проверенные звуковые источники в локальные дорожки браузера."""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[3]
source_manifest = json.loads((ROOT / 'review/WS-02/audio/manifest.json').read_text())
sources = {item['id']: item for item in source_manifest['sources']}
outputs = [
    ('descent', 'MU-01', 0, 48, .34),
    ('guardian', 'MU-02', 40, 48, .24),
    ('void', 'MU-01', 75, 79, .19),
    ('piano', 'MU-05', 0, 47, .27),
    ('electronic', 'ORIGINAL-NOSTALGIC-ELECTRONIC', 0, 96, .90),
    ('water', 'ORIGINAL-WATER-BED', 0, 45, 1),
    ('drips', 'ORIGINAL-CAVE-DRIPS', 0, 12, 1),
    ('unknown', 'ORIGINAL-UNKNOWN', 0, 9, 1),
    ('dissolve', 'ORIGINAL-DISSOLVE', 0, 2.5, 1),
    ('click', 'ORIGINAL-UI-CLICK', 0, .12, 1),
]
folder = ROOT / 'public/audio/weight-of-silence'
folder.mkdir(parents=True, exist_ok=True)
evidence = ROOT / 'review/WS-11/exports'
evidence.mkdir(parents=True, exist_ok=True)
entries = []
for name, source_id, start, duration, volume in outputs:
    source = sources[source_id]
    path = ROOT / source['file']
    assert hashlib.sha256(path.read_bytes()).hexdigest() == source['sha256']
    target = folder / (name + '.ogg')
    command = ['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error', '-ss', str(start), '-i', str(path),
               '-t', str(duration), '-map', '0:a:0', '-vn', '-map_metadata', '-1', '-af', f'volume={volume}',
               '-ar', '24000', '-ac', '2', '-c:a', 'libvorbis', '-q:a', '4', str(target)]
    subprocess.run(command, check=True)
    probe = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(target)]))
    meter = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(target), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                           capture_output=True, text=True, check=True)
    (evidence / (name + '-levels.log')).write_text(meter.stderr)
    entries.append({'name': name, 'sourceId': source_id, 'title': source['title'], 'author': source['author'],
                    'license': source['license'], 'licenseUrl': source.get('licenseUrl'), 'sourceUrl': source.get('sourceUrl'),
                    'sourceSha256': source['sha256'], 'path': '/audio/weight-of-silence/' + name + '.ogg',
                    'sha256': hashlib.sha256(target.read_bytes()).hexdigest(), 'bytes': target.stat().st_size,
                    'duration': float(probe['format']['duration']), 'processing': {'startSeconds': start, 'durationSeconds': duration, 'gain': volume,
                    'codec': 'Vorbis q4', 'sampleRate': 24000, 'channels': 2, 'artwork': 'removed'}})
manifest = {'version': 1, 'generatedAt': datetime.now(timezone.utc).isoformat(), 'files': entries,
            'audition': 'review/WS-02/audio/owner-audition.json'}
(folder / 'sources.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'files':len(entries), 'bytes':sum(item['bytes'] for item in entries)}))
