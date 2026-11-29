"""Два независимых запуска, проверка байтов, сжатие и семантика. Без сети и Git."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--blender', default=str(Path.home()/'.local/share/artyx-tools/blender-4.5.3-linux-x64/blender'))
parser.add_argument('--modules', required=True, help='Каталог node_modules кеша CLI 4.5.0')
parser.add_argument('--staging', default='review/HF-02/staging')
parser.add_argument('--evidence', default='review/HF-02/asset')
args = parser.parse_args()
staging, evidence = Path(args.staging).resolve(), Path(args.evidence).resolve()
repeat = (evidence / 'repeat').resolve()
if staging == repeat:
    parser.error('Для двух сборок нужны разные каталоги staging и repeat')

expected = ['build-report.json']
for lod in range(3):
    expected.append(f'pilot-lod{lod}.glb')
    expected.extend(f'pilot-lod{lod}-{kind}.png' for kind in ('basecolor', 'normal', 'roughness'))

evidence.mkdir(parents=True,exist_ok=True)
cli = ['npm','exec','--offline','--package=@gltf-transform/cli@4.5.0','--','gltf-transform']
commands = []
def run(label, command):
    result = subprocess.run(command,capture_output=True,text=True)
    (evidence/f'{label}.log').write_text(result.stdout+result.stderr)
    commands.append({'command':command,'status':result.returncode,'log':str(evidence/f'{label}.log')})
    (evidence/'commands.json').write_text(json.dumps(commands,indent=2)+'\n')
    if result.returncode:
        raise SystemExit(f'Остановка: {label}, код {result.returncode}')


def output_signature(path):
    try:
        status = path.stat()
    except FileNotFoundError:
        return None
    return (status.st_dev, status.st_ino, status.st_mtime_ns)


for label, directory in [('build-a', staging), ('build-b', repeat)]:
    previous = {name: output_signature(directory / name) for name in expected}
    run(label, [
        args.blender, '--factory-startup', '-b', '--python-exit-code', '1',
        '-P', 'art/pipeline/build_pilot.py', '--', '--out', str(directory),
    ])
    for name in expected:
        current = output_signature(directory / name)
        if current is None or current == previous[name]:
            raise SystemExit(f'Остановка: {label} не записал заново результат {name}')

rows = []
for name in sorted(expected):
    file = staging / name
    other = repeat / name
    if not file.is_file() or not other.is_file():
        raise SystemExit(f'Отсутствует ожидаемый результат: {name}')
    first_hash = hashlib.sha256(file.read_bytes()).hexdigest()
    second_hash = hashlib.sha256(other.read_bytes()).hexdigest()
    rows.append({'file': name, 'sha256': first_hash, 'repeatSha256': second_hash, 'identical': first_hash == second_hash})
(evidence / 'reproducibility.json').write_text(json.dumps(rows, indent=2) + '\n')
if not all(row['identical'] for row in rows):
    raise SystemExit('Остановка: независимые сборки не совпали побайтово')
for lod in range(3):
    plain=staging/f'pilot-lod{lod}.glb'
    packed=staging/f'pilot-lod{lod}-meshopt.glb'
    run(f'lod{lod}-meshopt',cli+['meshopt',str(plain),str(packed)])
    for name,file in [('plain',plain),('meshopt',packed)]:
        for command in ('inspect','validate'):
            run(f'lod{lod}-{name}-{command}',cli+[command,str(file)])
run('semantics',['node','art/pipeline/verify_pilot.mjs',args.modules,str(staging),str(evidence/'semantic-report.json')])
print('PASS: сборка, байты, inspect/validate и семантика; браузерная приёмка отдельно')
