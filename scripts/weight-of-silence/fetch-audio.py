"""Получает разрешённые записи и готовит локальную пробу звуковой партитуры."""
import argparse
from array import array
from datetime import datetime, timezone
import hashlib
import html
import json
import math
from pathlib import Path
import random
import re
import subprocess
from urllib.parse import quote
from urllib.request import Request, urlopen
import wave


TRACKS = (
    ("MU-01", "USUAN1100424", "long-note-three"),
    ("MU-02", "USUAN1100813", "gloom-horizon"),
    ("MU-05", "USUAN1100235", "evening-fall-piano"),
)
LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/"
USER_AGENT = "ARTYX-source-check/1.0"
RATE = 24000
SOURCE_HASHES = {
    "long-note-three.mp3": "e75aba4b754228c059e1f442e5d7c74d89fce876ce84cc0ea51dbfab4f2a9e27",
    "gloom-horizon.mp3": "8d5bb444cd6c4beca20855636b8a708c77e12b49dd13010ff0569de8aa01ecbb",
    "evening-fall-piano.mp3": "5195c266275c694f9186dceb23e667c45ed74767d97f6615df01021fed3f048e",
}


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as response:
        return response.read(), response.url, response.status, response.headers.get("Content-Type")


def save_source(directory, name, url):
    path = directory / "sources" / name
    expected_hash = SOURCE_HASHES.get(name)
    if path.is_file() and expected_hash:
        data = path.read_bytes()
        request = Request(url, headers={"User-Agent": USER_AGENT}, method="HEAD")
        with urlopen(request, timeout=60) as response:
            final_url, status, content_type = response.url, response.status, response.headers.get("Content-Type")
        acquisition = "SHA-256 проверен по локальному оригиналу, HEAD исходного URL повторён"
    else:
        data, final_url, status, content_type = fetch(url)
        acquisition = "Получен оригинал через опубликованную загрузку автора"
    if not content_type or not any(kind in content_type for kind in ("audio", "octet-stream")):
        raise ValueError(f"Вместо аудиофайла получен {content_type}: {url}, переход {final_url}")
    digest = hashlib.sha256(data).hexdigest()
    if expected_hash and digest != expected_hash:
        raise ValueError(f"SHA-256 исходника изменился: {name}")
    path.write_bytes(data)
    return {
        "file": str(path),
        "downloadUrl": url,
        "resolvedUrl": final_url,
        "httpStatus": status,
        "contentType": content_type,
        "acquisition": acquisition,
        "bytes": len(data),
        "sha256": digest,
    }


def inspect(path):
    output = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
        text=True,
    )
    return json.loads(output)


def levels(path):
    result = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
         "ebur128=peak=true", "-f", "null", "-"],
        text=True, capture_output=True, check=True,
    )
    summary = result.stderr.rsplit("Summary:", 1)[-1].split("[out#", 1)[0].strip()
    return {
        "integratedLufs": float(re.search(r"I:\s+(-?[0-9.]+) LUFS", summary).group(1)),
        "loudnessRangeLu": float(re.search(r"LRA:\s+(-?[0-9.]+) LU", summary).group(1)),
        "truePeakDbfs": float(re.search(r"Peak:\s+(-?[0-9.]+) dBFS", summary).group(1)),
        "ebuR128Summary": summary,
    }


def write_wave(path, samples):
    with wave.open(str(path), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(samples.tobytes())


def synthesize(directory, kind, duration):
    rng = random.Random(7108)
    samples = array("h")
    pink = 0.0
    phase = 0.0
    chords = ((50, 57, 60, 64), (46, 53, 57, 60), (53, 60, 65, 69), (48, 55, 62, 67))
    melody = (74, 69, 72, 76, 77, 72, 69, 67)
    for index in range(round(duration * RATE)):
        t = index / RATE
        edge = min(1.0, t / .5, (duration - t) / .5)
        phase += math.tau * (83 + 1.4 * math.sin(t * .17)) / RATE
        if kind == "nostalgic-electronic":
            value = 0.0
            for chord_index, notes in enumerate(chords):
                position = (t / 12 - chord_index) % 4
                weight = .5 + .5 * math.cos(math.pi * min(position, 4-position)) if min(position, 4-position) < 1 else 0
                for note in notes:
                    hz = 440 * 2 ** ((note - 69) / 12)
                    value += .009 * weight * (
                        math.sin(math.tau * hz * t + .055 * math.sin(t * .17))
                        + .31 * math.sin(math.tau * (hz * 1.0017) * t)
                        + .12 * math.sin(math.tau * hz * 2 * t)
                    )
            note_index = int(t / 3)
            note_time = t % 3
            note = melody[note_index % len(melody)]
            hz = 440 * 2 ** ((note - 69) / 12)
            note_envelope = (1-math.exp(-note_time * 7)) * math.exp(-note_time * 1.5)
            value += .011 * note_envelope * (
                math.sin(math.tau * hz * t) + .17 * math.sin(math.tau * hz * 2 * t)
            )
            value *= min(1.0, t / 4, (duration - t) / 4)
        elif kind == "water-bed":
            pink = pink * .975 + rng.uniform(-1, 1) * .025
            value = (pink * .27 + math.sin(phase) * .012) * edge
        elif kind == "cave-drips":
            value = 0.0
            for start in (1.3, 5.9, 10.4):
                dt = t - start
                if 0 <= dt < 1.25:
                    value += .045 * math.exp(-dt * 11) * math.sin(math.tau * (1250 * dt - 130 * dt * dt))
                    value += .013 * math.exp(-dt * 3.8) * math.sin(math.tau * 716 * dt)
        elif kind == "unknown":
            envelope = math.sin(math.pi * t / duration) ** 2
            value = envelope * (.035 * math.sin(phase * 1.43 + 2.3 * math.sin(t * .7))
                                + .018 * math.sin(phase * .73 + math.sin(t * .31)))
        elif kind == "dissolve":
            pink = pink * .7 + rng.uniform(-1, 1) * .3
            envelope = math.sin(math.pi * t / duration) ** 2
            value = envelope * (.014 * pink + .018 * math.sin(phase * 4.12))
        else:
            value = .028 * math.exp(-t * 95) * math.sin(math.tau * 720 * t)
        right = value * (.96 + .025 * math.sin(t * .37))
        samples.append(round(max(-.95, min(.95, value)) * 32767))
        samples.append(round(max(-.95, min(.95, right)) * 32767))
    path = directory / "sources" / f"artyx-{kind}.wav"
    write_wave(path, samples)
    return {
        "id": "ORIGINAL-" + kind.upper(),
        "title": "Still Water" if kind == "nostalgic-electronic" else f"ARTYX {kind}",
        "author": "ARTYX",
        "license": "Собственный синтез для ARTYX, условия кода проекта сохранены",
        "sourceRecipe": "scripts/weight-of-silence/fetch-audio.py",
        "seed": 7108,
        "file": str(path),
        "bytes": path.stat().st_size,
        "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "status": "CANDIDATE",
        "listeningStatus": "Требуется художественное прослушивание",
    }


def encode_preview(directory, sources):
    music = {source["id"]: source for source in sources}
    definitions = [
        ("MU-01", 0, 0, 48, 0.34, 4, 8),
        ("MU-02", 40, 38, 48, 0.24, 8, 12),
        ("MU-01", 75, 88, 79, 0.19, 8, 9),
        ("MU-05", 0, 176, 47, 0.27, 4, 10),
        ("ORIGINAL-NOSTALGIC-ELECTRONIC", 0, 210, 60, 0.9, 12, 4),
    ]
    command = ["ffmpeg", "-hide_banner", "-y"]
    chains = []
    cue_rows = []
    for index, (source_id, offset, start, duration, gain, attack, release) in enumerate(definitions):
        command.extend(["-i", music[source_id]["file"]])
        chain = (
            f"[{index}:a]atrim=start={offset}:duration={duration},asetpts=PTS-STARTPTS,"
            f"aresample={RATE},aformat=sample_fmts=fltp:channel_layouts=stereo,"
            f"volume={gain},afade=t=in:st=0:d={attack}:curve=qsin,"
            f"afade=t=out:st={duration-release}:d={release}:curve=qsin,"
            f"adelay={start*1000}|{start*1000}[a{index}]"
        )
        chains.append(chain)
        cue_rows.append({
            "sourceId": source_id, "sourceOffsetSeconds": offset, "startSeconds": start,
            "durationSeconds": duration, "linearGain": gain, "fadeInSeconds": attack,
            "fadeOutSeconds": release, "curve": "qsin",
        })
    inputs = "".join(f"[a{index}]" for index in range(len(definitions)))
    chains.append(inputs + f"amix=inputs={len(definitions)}:normalize=0:dropout_transition=0,apad=whole_dur=270,atrim=duration=270[out]")
    command.extend(["-filter_complex", ";".join(chains), "-map", "[out]", "-map_metadata", "-1",
                    "-c:a", "libvorbis", "-q:a", "5",
                    str(directory / "preview" / "audition-sequence.ogg")])
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    return {
        "file": str(directory / "preview" / "audition-sequence.ogg"),
        "durationSeconds": 270,
        "silenceSeconds": [167, 176],
        "cues": cue_rows,
        "command": command,
        "status": "Техническая проба для прослушивания, привязка cue к runtime предстоит",
    }


def audition_page(directory, sources):
    cards = []
    for source in sources:
        source_id = source["id"]
        offset = 40 if source_id == "MU-02" else 0
        duration = min(18, float(source["probe"]["format"]["duration"]) - offset)
        name = source_id.lower() + ".ogg"
        file = directory / "preview" / name
        gain = .34 if source_id == "MU-01" else .24 if source_id == "MU-02" else .27 if source_id == "MU-05" else .9
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(offset),
            "-i", source["file"], "-map", "0:a:0", "-vn", "-map_metadata", "-1", "-t", str(duration), "-af",
            f"volume={gain},afade=t=in:st=0:d=0.2,afade=t=out:st={max(0,duration-.3)}:d=0.3",
            "-ar", str(RATE), "-c:a", "libvorbis", "-q:a", "4", str(file),
        ]
        subprocess.run(command, check=True)
        source["audition"] = {
            "file": str(file), "sourceOffsetSeconds": offset, "durationSeconds": duration,
            "linearGain": gain, "sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
            "probe": inspect(file),
        }
        source_link = source.get("sourceUrl")
        author = html.escape(source["author"])
        license_name = html.escape(source["license"])
        license_link = html.escape(source.get("licenseUrl", ""))
        detail = f"{author} · {license_name}"
        if source_link:
            detail += f' · <a href="{html.escape(source_link)}">Страница автора</a>'
        if license_link:
            detail += f' · <a href="{license_link}">Условия лицензии</a>'
        cards.append(
            f'<section><h2>{html.escape(source["title"])}</h2><p>{detail}</p>'
            f'<p>{html.escape(source_id)} · от {offset} с · {duration:g} с</p>'
            f'<audio controls preload="metadata" src="preview/{name}"></audio></section>'
        )
    markup = (
        '<!doctype html><html lang="ru"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<title>ARTYX — локальная аудиопроба WS-02</title>'
        '<style>body{max-width:900px;margin:40px auto;padding:0 20px;background:#0b1018;color:#dae3ed;'
        'font:17px/1.5 system-ui}h1{font-size:30px}h2{font-size:21px}section{margin:28px 0;padding-top:20px;'
        'border-top:1px solid #354354}audio{width:100%}a{color:#aac9df}p{margin:8px 0}</style>'
        '<h1>The Weight of Silence — аудиопроба</h1>'
        '<p>Техническая последовательность для художественного прослушивания. '
        'Выбор музыки ещё ожидает оценки на слух.</p>'
        '<p>Полная проба длится 4 минуты 30 секунд. Тишина второй ватерлинии приходится на 2:47–2:56. '
        'Электронный фрагмент входит с 3:30. Короткие фрагменты ниже имеют плавное начало и конец.</p>'
        '<audio controls preload="metadata" src="preview/audition-sequence.ogg"></audio>'
        '<p><a href="manifest.json">Источники, хэши и измерения</a></p>'
        + "".join(cards) + '</html>'
    )
    (directory / "index.html").write_text(markup)


def main():
    parser = argparse.ArgumentParser(description="Подготовка проверяемых источников звука ARTYX")
    parser.add_argument("--directory", type=Path, default=Path("review/WS-02/audio"))
    args = parser.parse_args()
    directory = args.directory
    for folder in ("sources", "metadata", "preview"):
        (directory / folder).mkdir(parents=True, exist_ok=True)

    template_url = "https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100424"
    template, _, _, _ = fetch(template_url)
    (directory / "metadata" / "incompetech-index.html").write_bytes(template)
    if b"By Attribution 4.0 License" not in template:
        raise ValueError("Шаблон страницы автора не подтвердил лицензию CC BY 4.0")
    catalog, _, _, _ = fetch("https://incompetech.com/music/royalty-free/pieces.json")
    pieces = json.loads(catalog)
    sources = []
    selected = []
    for source_id, isrc, slug in TRACKS:
        piece = next(piece for piece in pieces if piece["isrc"] == isrc)
        selected.append(piece)
        url = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/" + quote(piece["filename"])
        entry = save_source(directory, slug + ".mp3", url)
        title = piece["title"]
        entry.update(
            id=source_id, title=title, author="Kevin MacLeod", license="CC BY 4.0",
            licenseUrl=LICENSE_URL,
            sourceUrl="https://incompetech.com/music/royalty-free/index.html?isrc=" + isrc,
            attribution=f'"{title}" Kevin MacLeod (incompetech.com), CC BY 4.0, {LICENSE_URL}',
            status="CANDIDATE", listeningStatus="Требуется художественное прослушивание",
        )
        sources.append(entry)
    (directory / "metadata" / "incompetech-selected.json").write_text(json.dumps(selected, ensure_ascii=False, indent=2) + "\n")

    fma_url = "https://freemusicarchive.org/music/Dilating_Times/single/at-sea-1/"
    page, _, _, _ = fetch(fma_url)
    (directory / "metadata" / "fma-at-sea.html").write_bytes(page)
    data_match = re.search(rb"data-track-info='([^']+)'", page)
    if data_match is None:
        raise ValueError("На странице FMA отсутствуют опубликованные сведения файла")
    data = json.loads(html.unescape(data_match.group(1).decode()))
    if b"https://creativecommons.org/licenses/by/4.0" not in page or data["title"] != "At Sea":
        raise ValueError("Страница FMA не подтвердила название и CC BY 4.0")
    overlay_url = "https://freemusicarchive.org/track/at-sea-1/downloadOverlay/"
    overlay, _, _, _ = fetch(overlay_url)
    (directory / "metadata" / "fma-at-sea-download.html").write_bytes(overlay)
    if b"Personal and commercial use allowed" not in overlay:
        raise ValueError("Разрешённая загрузка FMA не подтвердила коммерческое использование")
    delivery, delivery_url, delivery_status, delivery_type = fetch(data["downloadUrl"])
    (directory / "metadata" / "fma-at-sea-delivery.html").write_bytes(delivery)
    blocked = [{
        "id": "MU-07", "title": "At Sea", "author": "Tommaso Croce",
        "license": "CC BY 4.0", "licenseUrl": LICENSE_URL, "sourceUrl": fma_url,
        "downloadUrl": data["downloadUrl"], "resolvedUrl": delivery_url,
        "httpStatus": delivery_status, "contentType": delivery_type,
        "status": "DOWNLOAD_BLOCKED",
        "reason": "Опубликованная загрузка перенаправляет на форму входа. Прямой CDN не использован.",
    }]
    if "/login" not in delivery_url:
        raise ValueError("Поведение загрузки FMA изменилось, требуется повторная проверка условий")
    for source_id, slug, url in (
        ("SFX-01", "freesound-underwater", "https://freesound.org/people/Tim_Verberne/sounds/482167/"),
        ("SFX-04", "freesound-drips", "https://freesound.org/people/banasz/sounds/583804/"),
    ):
        page, _, _, _ = fetch(url)
        (directory / "metadata" / f"{slug}.html").write_bytes(page)
        if b"Login to download" not in page or b"publicdomain/zero/1.0" not in page:
            raise ValueError(f"Условия Freesound изменились: {url}")
        blocked.append({
            "id": source_id, "sourceUrl": url, "license": "CC0 1.0",
            "licenseUrl": "https://creativecommons.org/publicdomain/zero/1.0/",
            "status": "DOWNLOAD_BLOCKED",
            "reason": "Страница подтверждает CC0 и требует вход для загрузки оригинала.",
        })

    for kind, duration in (
        ("nostalgic-electronic", 96), ("water-bed", 45), ("cave-drips", 12),
        ("unknown", 9), ("dissolve", 2.5), ("ui-click", .12),
    ):
        sources.append(synthesize(directory, kind, duration))

    for entry in sources:
        entry["fetchedAt"] = datetime.now(timezone.utc).isoformat()
        entry["probe"] = inspect(entry["file"])
        entry["levels"] = levels(entry["file"])
    preview = encode_preview(directory, sources)
    preview["probe"] = inspect(preview["file"])
    preview["levels"] = levels(preview["file"])
    preview["sha256"] = hashlib.sha256(Path(preview["file"]).read_bytes()).hexdigest()
    audition_page(directory, sources)
    manifest = {
        "schemaVersion": 1, "sources": sources, "blocked": blocked, "preview": preview,
        "listening": {
            "status": "NOT_AUDITIONED",
            "reason": "Доступны декодирование и измерения. Перцептивное прослушивание этим инструментарием не подтверждено.",
        },
    }
    (directory / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    print(f"Подготовлено источников: {len(sources)}, проба: {preview['file']}")


if __name__ == "__main__":
    main()
