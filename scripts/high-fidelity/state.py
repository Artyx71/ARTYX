#!/usr/bin/env python3
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import tomllib
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[2]
JOURNAL = ROOT / ".orchestration"
EDITIONS = {
    "feat/high-fidelity": (JOURNAL, "HF", 14),
    "feat/cinematic-edition": (JOURNAL / "cinematic", "CR", 11),
    "feat/the-weight-of-silence": (JOURNAL / "weight-of-silence", "WS", 15),
}
STATUSES = {"pending", "in_progress", "review", "accepted", "failed", "blocked", "skipped"}
SHA = re.compile(r"[a-f0-9]{40}")


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load(path):
    return json.loads(path.read_text())


def atomic_write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = None
    try:
        with tempfile.NamedTemporaryFile("w", dir=path.parent, delete=False) as handle:
            temp = Path(handle.name)
            json.dump(value, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp, path)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)


def safe_path(value):
    path = PurePosixPath(value)
    return bool(path.parts) and not path.is_absolute() and ".." not in path.parts and "\\" not in value


def valid_commit(sha):
    if not isinstance(sha, str) or not SHA.fullmatch(sha):
        return False
    return subprocess.run(
        ["git", "merge-base", "--is-ancestor", sha, "HEAD"], cwd=ROOT, stderr=subprocess.DEVNULL
    ).returncode == 0


def validate(state, task_file, branch, phases):
    require(state["schemaVersion"] == task_file["schemaVersion"] == 1, "Версия журнала")
    require(state["project"] == "ARTYX" and state["branch"] == branch, "Проект и ветка")
    require(state["status"] in {"bootstrap", "ready", "running", "blocked", "complete"}, "Статус проекта")
    require(valid_commit(state["baselineCommit"]), "Baseline отсутствует в истории HEAD")
    phase = state["currentPhase"]
    accepted = state["acceptedPhases"]
    require(phase in phases and accepted == phases[:len(accepted)], "Последовательность фаз")
    expected_phase = phases[min(len(accepted), len(phases) - 1)]
    require(phase == expected_phase, "Текущая фаза не совпадает с первым незавершённым этапом")
    require((state["status"] == "complete") == (accepted == phases), "Статус завершения выпуска")
    require(valid_commit(state["lastAcceptedCommit"]) if accepted else state["lastAcceptedCommit"] is None,
            "SHA последней принятой фазы")
    require(isinstance(state["activeAgents"], list) and len(state["activeAgents"]) <= 2, "Лимит агентов")
    require(isinstance(state["blockers"], list) and state["nextAction"].strip(), "Блокеры и следующий шаг")

    roles = {
        tomllib.loads(path.read_text())["name"]
        for path in (ROOT / ".codex/agents").glob("hf-*.toml")
    }
    tasks = task_file["tasks"]
    indexed = {task["id"]: task for task in tasks}
    require(len(indexed) == len(tasks), "Дубли task ID")
    require({task["phase"] for task in tasks} == set(phases), "Каждая фаза должна иметь задачи")
    if state["currentTask"] is not None:
        current = indexed.get(state["currentTask"])
        require(current is not None and current["phase"] == phase, "Текущее поручение")
        require(current["status"] in {"in_progress", "review", "blocked", "failed"}, "Статус текущего поручения")
    for task in tasks:
        task_id = task["id"]
        task_phase = task["phase"]
        require(re.fullmatch(re.escape(task_phase) + r"-[0-9]{3}", task_id), f"{task_id}: формат ID")
        require(task["status"] in STATUSES and task["role"] in roles, f"{task_id}: статус или роль")
        require(isinstance(task["required"], bool), f"{task_id}: обязательность")
        require(type(task["attempts"]) is int and type(task["maxAttempts"]) is int and
                0 <= task["attempts"] <= task["maxAttempts"] <= 4, f"{task_id}: предел попыток")
        for key in ("objective", "stopCondition"):
            require(isinstance(task[key], str) and task[key].strip(), f"{task_id}: поле {key}")
        for key in ("prohibitedModifications", "acceptance", "requiredEvidence", "requiredSkills"):
            require(isinstance(task[key], list) and task[key] and
                    all(isinstance(item, str) and item.strip() for item in task[key]), f"{task_id}: поле {key}")
        for key in ("allowedPaths", "relevantFiles", "evidence"):
            require(isinstance(task[key], list) and all(safe_path(path) for path in task[key]), f"{task_id}: пути {key}")
        for skill in task["requiredSkills"]:
            require(re.fullmatch(r"artyx-[a-z-]+", skill) and
                    (ROOT / ".agents/skills" / skill / "SKILL.md").is_file(), f"{task_id}: отсутствует Skill {skill}")
        if task["status"] == "accepted":
            require(task["attempts"] > 0 and task["evidence"] and valid_commit(task["resultingCommit"]),
                    f"{task_id}: принятая задача без SHA, попытки или доказательств")
        if task["status"] == "skipped":
            require(not task["required"] and task.get("skipReason"), f"{task_id}: обязательная задача или пропуск без причины")
        if task_phase in accepted:
            require(task["status"] in {"accepted", "skipped"}, f"{task_id}: незакрытая задача принятой фазы")
        dependencies = task["dependencies"]
        require(isinstance(dependencies, list) and len(set(dependencies)) == len(dependencies), f"{task_id}: зависимости")
        for dependency in dependencies:
            item = indexed.get(dependency)
            require(item is not None and item["phase"] <= task_phase, f"{task_id}: зависимость {dependency}")
            if task["status"] in {"in_progress", "review", "accepted"}:
                require(item["status"] in {"accepted", "skipped"}, f"{task_id}: не закрыта зависимость {dependency}")
        if task["status"] in {"in_progress", "review", "accepted"} and task_phase != phase:
            require(task_phase in accepted, f"{task_id}: фаза ещё не открыта")

    visited = set()
    visiting = set()

    def visit(task_id):
        require(task_id not in visiting, f"Цикл зависимостей у {task_id}")
        if task_id in visited:
            return
        visiting.add(task_id)
        for dependency in indexed[task_id]["dependencies"]:
            visit(dependency)
        visiting.remove(task_id)
        visited.add(task_id)

    for task_id in indexed:
        visit(task_id)


def checkpoint(name, state, task_file, journal):
    require(re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]{0,79}", name), "Недопустимое имя checkpoint")
    output = journal / "checkpoints" / (name + ".json")
    require(not output.exists(), f"Checkpoint уже существует: {name}")
    tasks = task_file["tasks"]
    atomic_write(output, {
        "schemaVersion": 1,
        "createdAt": datetime.now(timezone.utc).isoformat(timespec="microseconds"),
        "head": git("rev-parse", "HEAD"),
        "state": state,
        "tasks": [
            {key: task[key] for key in ("id", "status", "attempts", "evidence", "resultingCommit")}
            for task in tasks
        ],
        "decisions": str((journal / "DECISIONS.md").relative_to(ROOT)),
        "knownIssues": str((journal / "BLOCKERS.md").relative_to(ROOT)),
    })
    print(output.relative_to(ROOT))


def checkpoint_order(path):
    created = datetime.fromisoformat(load(path)["createdAt"])
    return created, path.stat().st_mtime_ns, path.name


def main():
    parser = argparse.ArgumentParser(description="Проверка и сохранение состояния ARTYX")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("status")
    commands.add_parser("validate")
    commands.add_parser("checkpoint").add_argument("name")
    commands.add_parser("write").add_argument("file", choices=["STATE", "TASKS"])
    args = parser.parse_args()
    branch = git("branch", "--show-current")
    edition_branch = branch if branch in EDITIONS else "feat/high-fidelity"
    journal, prefix, count = EDITIONS[edition_branch]
    phases = [f"{prefix}-{number:02}" for number in range(count)]
    state = load(journal / "STATE.json")
    tasks = load(journal / "TASKS.json")
    if args.command != "validate":
        require(branch == state["branch"], f"Ожидаемая ветка {state['branch']}, текущая: {branch or 'detached HEAD'}")

    if args.command == "write":
        updated = json.load(sys.stdin)
        new_state, new_tasks = (updated, tasks) if args.file == "STATE" else (state, updated)
        validate(new_state, new_tasks, edition_branch, phases)
        atomic_write(journal / (args.file + ".json"), updated)
        return
    validate(state, tasks, edition_branch, phases)
    if args.command == "validate":
        print(f"Журнал ARTYX проверен, задач: {len(tasks['tasks'])}")
        return
    if args.command == "checkpoint":
        checkpoint(args.name, state, tasks, journal)
        return
    ready = {task["id"] for task in tasks["tasks"] if task["status"] in {"accepted", "skipped"}}
    candidates = sorted(
        (task for task in tasks["tasks"] if task["phase"] == state["currentPhase"]
         and task["status"] == "pending" and set(task["dependencies"]) <= ready),
        key=lambda task: (task["priority"], task["id"]),
    )
    print(f"ARTYX {state['status']} · {state['currentPhase']} · {branch} · {git('rev-parse', '--short', 'HEAD')}")
    print(f"Текущая задача: {state['currentTask'] or '—'}")
    print(f"Следующая готовая задача: {candidates[0]['id'] if candidates else '—'}")
    print(state["nextAction"])
    latest = max((journal / "checkpoints").glob("*.json"), key=checkpoint_order, default=None)
    if latest:
        print(f"Последний checkpoint: {latest.relative_to(ROOT)}")
    dirty = git("status", "--porcelain")
    print(f"Git: {len(dirty.splitlines())} записей в рабочем дереве")


if __name__ == "__main__":
    try:
        main()
    except (OSError, subprocess.CalledProcessError, KeyError, TypeError, ValueError) as error:
        sys.exit(f"Ошибка журнала ARTYX: {error}")
