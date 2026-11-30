#!/usr/bin/env python3
"""Детерминированно монтирует локальный showreel из voyage.mp4 и timeline.json."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path


def run(*args: str) -> str:
	return subprocess.check_output(args, text=True)


def sha256(path: Path) -> str:
	digest = hashlib.sha256()
	with path.open("rb") as stream:
		for chunk in iter(lambda: stream.read(1024 * 1024), b""):
			digest.update(chunk)
	return digest.hexdigest()


def probe(path: Path) -> dict:
	return json.loads(run("ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)))


def main() -> None:
	parser = argparse.ArgumentParser(description="Собрать бесшумный ARTYX showreel 960×540 из записи voyage.")
	parser.add_argument("voyage", type=Path, help="Каталог с voyage.mp4 и timeline.json")
	parser.add_argument("output", type=Path, help="Каталог результата, например review/CR-10/reel-tools/candidate")
	args = parser.parse_args()

	root = args.voyage.resolve()
	output = args.output.resolve()
	timeline_path = root / "timeline.json"
	source = root / "voyage.mp4"
	if not timeline_path.is_file() or not source.is_file():
		parser.error("В каталоге voyage должны находиться timeline.json и voyage.mp4")

	timeline = json.loads(timeline_path.read_text(encoding="utf-8"))
	if timeline.get("errors"):
		raise SystemExit("Запись содержит ошибки браузера: " + "; ".join(timeline["errors"]))
	marks = {mark["label"]: mark for mark in timeline.get("timeline", [])}
	required = ("loader-turn", "whale", "terminal", "terminal-returned", "repeat-6", "rift", "rift-returned")
	missing = [label for label in required if label not in marks]
	if missing:
		raise SystemExit("В timeline отсутствуют обязательные метки: " + ", ".join(missing))
	if "049" not in marks["terminal"].get("depth", "") or "115" not in marks["rift"].get("depth", ""):
		raise SystemExit("Контрольная глубина должна быть 049 м у терминала и 115 м у разлома")
	viewport = timeline.get("viewport", {})
	if not isinstance(viewport.get("width"), int) or not isinstance(viewport.get("height"), int):
		raise SystemExit("В timeline отсутствует корректный viewport")

	source_info = probe(source)
	duration = float(source_info["format"]["duration"])
	video_stream = next((stream for stream in source_info["streams"] if stream.get("codec_type") == "video"), None)
	if video_stream is None:
		raise SystemExit("В voyage.mp4 не найден видеопоток")
	marks_seconds = {label: float(mark["seconds"]) for label, mark in marks.items()}
	# Начало сохраняет короткий запас перед разворотом загрузчика, финал — всплытие из разлома.
	clips = [
		{"label": "loader-turn → terminal-returned", "start": max(0.0, marks_seconds["loader-turn"] - 0.65), "end": min(duration, marks_seconds["terminal-returned"] + 0.55)},
		{"label": "repeat-6 → rift-returned", "start": max(0.0, marks_seconds["repeat-6"] - 0.35), "end": min(duration, marks_seconds["rift-returned"] + 0.45)},
	]
	if not (clips[0]["start"] < marks_seconds["whale"] < marks_seconds["terminal"] < clips[0]["end"] < clips[1]["start"] < marks_seconds["rift"] < clips[1]["end"]):
		raise SystemExit("Метки не образуют ожидаемую хронологию showreel")

	output.mkdir(parents=True, exist_ok=True)
	parts = [
		f"[0:v]trim=start={clip['start']:.3f}:end={clip['end']:.3f},setpts=PTS-STARTPTS[clip{index}]"
		for index, clip in enumerate(clips)
	]
	filter_graph = ";".join(parts + [
		"[clip0][clip1]concat=n=2:v=1:a=0[joined]",
		"[joined]scale=960:540:force_original_aspect_ratio=decrease:flags=lanczos,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1[out]",
	])
	reel = output / "artyx-showreel.mp4"
	poster = output / "artyx-showreel-poster.jpg"
	subprocess.run([
		"ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
		"-filter_complex", filter_graph, "-map", "[out]", "-an", "-c:v", "libx264",
		"-preset", "medium", "-crf", "21", "-maxrate", "2400k", "-bufsize", "4800k",
		"-pix_fmt", "yuv420p", "-movflags", "+faststart", str(reel),
	], check=True)
	# Постер берётся с крупного плана кита; seek стоит до входного файла для точного декодирования.
	subprocess.run([
		"ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{marks_seconds['whale']:.3f}",
		"-i", str(source), "-frames:v", "1", "-vf",
		"scale=960:540:force_original_aspect_ratio=decrease:flags=lanczos,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1",
		"-q:v", "2", str(poster),
	], check=True)

	encoded = probe(reel)
	encoded_video = [stream for stream in encoded["streams"] if stream.get("codec_type") == "video"]
	if len(encoded["streams"]) != 1 or len(encoded_video) != 1:
		raise SystemExit("Результат должен содержать только один видеопоток, без звука")
	stream = encoded_video[0]
	if stream.get("codec_name") != "h264" or (stream.get("width"), stream.get("height")) != (960, 540):
		raise SystemExit("Showreel должен быть H.264 ровно 960×540")
	expected_duration = sum(clip["end"] - clip["start"] for clip in clips)
	actual_duration = float(encoded["format"]["duration"])
	if abs(actual_duration - expected_duration) > 0.15:
		raise SystemExit(f"Длительность не совпала: ожидается {expected_duration:.3f} с, получено {actual_duration:.3f} с")

	manifest = {
		"formatVersion": 1,
		"source": {
			"video": str(source),
			"videoSha256": sha256(source),
			"timeline": str(timeline_path),
			"timelineSha256": sha256(timeline_path),
			"head": timeline.get("head"),
			"baseline": timeline.get("baseline"),
			"buildId": timeline.get("buildId"),
			"captureScriptSha256": timeline.get("scriptSha256"),
			"viewport": viewport,
		},
		"edit": {
			"segments": clips,
			"landmarks": {
				label: {"seconds": marks_seconds[label], "depth": marks[label].get("depth")}
				for label in required
			},
			"durationSeconds": actual_duration,
			"posterSourceLabel": "whale",
			"posterSourceSeconds": marks_seconds["whale"],
		},
		"encoding": {"codec": "h264", "width": 960, "height": 540, "audio": False, "fastStart": True, "pixelFormat": "yuv420p"},
		"tool": {"script": str(Path(__file__).resolve()), "scriptSha256": sha256(Path(__file__).resolve())},
		"outputs": {
			path.name: {"bytes": path.stat().st_size, "sha256": sha256(path)}
			for path in (reel, poster)
		},
	}
	manifest_path = output / "edit-manifest.json"
	manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
	print(f"Создано: {reel}")
	print(f"Постер: {poster}")
	print(f"Манифест: {manifest_path}")
	print(f"Длительность: {actual_duration:.3f} с ({actual_duration / 60:.2f} мин)")


if __name__ == "__main__":
	main()
