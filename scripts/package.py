#!/usr/bin/env python3
"""Build the distributable Mod zip from boot.json's file lists."""

from __future__ import annotations

import argparse
import json
import posixpath
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
FILE_LIST_KEYS = (
    "styleFileList",
    "scriptFileList",
    "tweeFileList",
    "imgFileList",
    "additionFile",
)
VERSION_RE = re.compile(r"^[0-9A-Za-z][0-9A-Za-z.+-]*$")
FIXED_ZIP_TIME = (2020, 1, 1, 0, 0, 0)


def fail(message: str) -> None:
    print(f"error: {message}", file=sys.stderr)
    raise SystemExit(1)


def collect_files(boot: dict) -> list[str]:
    files = ["boot.json"]
    for key in FILE_LIST_KEYS:
        entries = boot.get(key, [])
        if not isinstance(entries, list):
            fail(f"boot.json field {key!r} must be a list")
        for entry in entries:
            if not isinstance(entry, str) or not entry.strip():
                fail(f"boot.json field {key!r} contains an invalid path: {entry!r}")
            raw = entry.replace("\\", "/")
            if raw.startswith("/") or re.match(r"^[A-Za-z]:", raw):
                fail(f"absolute path is not allowed in boot.json: {entry!r}")
            rel = posixpath.normpath(raw)
            if rel in (".", "..") or rel.startswith("../"):
                fail(f"path escapes the repository: {entry!r}")
            target = (ROOT / rel).resolve()
            try:
                target.relative_to(ROOT)
            except ValueError:
                fail(f"path escapes the repository: {entry!r}")
            if not target.is_file():
                fail(f"file listed in boot.json ({key}) does not exist: {entry!r}")
            if rel not in files:
                files.append(rel)
    return files


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--expect-version",
        help="fail unless boot.json version matches this value (leading 'v' allowed)",
    )
    args = parser.parse_args()

    boot_path = ROOT / "boot.json"
    if not boot_path.is_file():
        fail(f"missing {boot_path}")
    try:
        boot = json.loads(boot_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail(f"boot.json is not valid JSON: {exc}")

    version = str(boot.get("version", "")).strip()
    if not VERSION_RE.match(version):
        fail(f"invalid or missing boot.json version: {version!r}")
    if args.expect_version is not None:
        expected = args.expect_version.strip().lstrip("v")
        if version != expected:
            fail(
                f"version mismatch: boot.json has {version!r}, "
                f"expected {expected!r}"
            )

    files = collect_files(boot)
    output = DIST / f"CoT-PregnancyCheat-v{version}.zip"
    output.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for rel in files:
            info = zipfile.ZipInfo(rel, date_time=FIXED_ZIP_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, (ROOT / rel).read_bytes())

    with zipfile.ZipFile(output) as archive:
        bad = archive.testzip()
        if bad is not None:
            fail(f"corrupt entry in generated zip: {bad}")
        names = archive.namelist()
        if names != files:
            fail(f"unexpected zip contents: {names!r}")

    print(f"Built {output.relative_to(ROOT)} ({output.stat().st_size} bytes)")
    for rel in files:
        print(f"  + {rel}")


if __name__ == "__main__":
    main()
