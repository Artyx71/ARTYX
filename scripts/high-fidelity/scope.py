#!/usr/bin/env python3
import argparse
import subprocess
import sys
from pathlib import PurePosixPath

from state import JOURNAL, ROOT, git, load

BOOTSTRAP = (
    ".gitignore", "AGENTS.md", ".agents/skills/artyx-", ".codex/agents/hf-",
    ".codex/config.toml", ".codex/hooks.json", ".orchestration/",
    "docs/high-fidelity/", "scripts/high-fidelity/", "scripts/capture.mjs",
)
LOCAL_ARTIFACTS = ("review/", "references/", ".orchestration/local/", ".orchestration/evidence/")


def permits(path, rules):
    return any(path.startswith(rule) if rule.endswith(("/", "-")) else path == rule for rule in rules)


def main():
    parser = argparse.ArgumentParser(description="Проверка staged diff перед локальным коммитом ARTYX")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--bootstrap", action="store_true")
    mode.add_argument("--task")
    mode.add_argument("--journal", action="store_true")
    args = parser.parse_args()
    if git("branch", "--show-current") != "feat/high-fidelity":
        sys.exit("Ожидается ветка feat/high-fidelity")
    if args.bootstrap:
        allowed = BOOTSTRAP
    elif args.journal:
        allowed = (".orchestration/",)
    else:
        task = next((item for item in load(JOURNAL / "TASKS.json")["tasks"] if item["id"] == args.task), None)
        if task is None:
            sys.exit(f"Неизвестная задача: {args.task}")
        allowed = task["allowedPaths"]

    result = subprocess.check_output(
        ["git", "diff", "--cached", "--name-only", "--no-renames", "-z"], cwd=ROOT
    )
    paths = result.decode().split("\0")[:-1]
    if not paths:
        sys.exit("Staged diff пуст")
    invalid = []
    for path in paths:
        names = PurePosixPath(path).parts
        secret = any(name == ".aws" or name.startswith(".env") and name != ".env.example" or
                     name.lower().endswith((".pem", ".key", ".p12", ".pfx")) for name in names)
        if secret or permits(path, LOCAL_ARTIFACTS) or not permits(path, allowed):
            invalid.append(path)
    if invalid:
        sys.exit("Staged пути вне утверждённой области или локальные данные:\n" + "\n".join(invalid))
    whitespace = subprocess.run(["git", "diff", "--cached", "--check"], cwd=ROOT)
    if whitespace.returncode:
        sys.exit(whitespace.returncode)
    print(f"Проверено staged путей: {len(paths)}")


if __name__ == "__main__":
    main()
