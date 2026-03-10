#!/usr/bin/env python3
"""
Setup utility for creating an Edith "Physical Soul" on a Thunderbolt SSD.
==========================================================================
Creates a full portable clone of the Edith project on a target volume,
including .venv and node_modules (arm64 binary-compatible between M2/M4).

Uses rsync for incremental sync — safe to re-run after the first setup.

Usage:
    # First time — full clone:
    python3 setup_flash_drive.py --target "${EDITH_DATA_ROOT:-.}"

    # Incremental sync (only copies changed files):
    python3 setup_flash_drive.py --target "${EDITH_DATA_ROOT:-.}"

    # Dry run — see what would be copied:
    python3 setup_flash_drive.py --target "${EDITH_DATA_ROOT:-.}" --dry-run
"""

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path


# ---------------------------------------------------------------------------
# Marker file — the "digital key" that identifies a genuine Edith Drive
# ---------------------------------------------------------------------------
MARKER_FILENAME = ".edith_drive_marker"
MARKER_CONTENT = "edith-archival-corpus-v2"

# Files/dirs excluded from sync (regenerated on each machine)
RSYNC_EXCLUDES = [
    ".git/",
    "__pycache__/",
    ".DS_Store",
    "*.pyc",
    ".pytest_cache/",
    "*.log",
    ".edith_watch.pid",
    ".edith_watch.log",
    ".edith_session_token",
    # Build artifacts (regenerated)
    "electron/dist/",
    "electron/out/",
    "renderer/dist/",
    # Caches (huge, regenerated)
    ".electron-builder-cache/",
    ".npm-cache/",
    # Legacy cruft
    "_legacy/",
]


def parse_args():
    parser = argparse.ArgumentParser(
        description="Create or update a portable Edith installation on a Thunderbolt SSD.",
    )
    parser.add_argument(
        "--target", required=True,
        help="Path to drive root (e.g. ${EDITH_DATA_ROOT:-.})",
    )
    parser.add_argument(
        "--dry-run", action="store_true",
        help="Show what would be synced without copying anything.",
    )
    parser.add_argument(
        "--no-venv", action="store_true",
        help="Skip .venv sync (use if venv is broken and you want a fresh one).",
    )
    parser.add_argument(
        "--no-node-modules", action="store_true",
        help="Skip node_modules sync.",
    )
    return parser.parse_args()


def check_thunderbolt(target: Path) -> str:
    """Try to detect if the target volume is connected via Thunderbolt."""
    try:
        result = subprocess.run(
            ["diskutil", "info", str(target)],
            capture_output=True, text=True, timeout=5,
        )
        output = result.stdout.lower()
        if "thunderbolt" in output:
            return "Thunderbolt"
        if "usb" in output:
            return "USB"
        # Check system_profiler for more detail
        result2 = subprocess.run(
            ["system_profiler", "SPThunderboltDataType", "-json"],
            capture_output=True, text=True, timeout=10,
        )
        if target.name.lower() in result2.stdout.lower():
            return "Thunderbolt"
    except Exception:
        pass
    return "Unknown"


def write_marker(drive_root: Path) -> None:
    """Create or verify the .edith_drive_marker file."""
    marker = drive_root / MARKER_FILENAME
    if marker.exists():
        content = marker.read_text().strip()
        if content == MARKER_CONTENT:
            print(f"  ✓ Drive marker verified: {marker}")
            return
        print(f"  ⚠ Marker content mismatch — overwriting")
    marker.write_text(MARKER_CONTENT + "\n")
    print(f"  ✓ Drive marker created: {marker}")


def write_portable_env(source_root: Path, drive_root: Path, project_dir: Path) -> None:
    """Generate a .env.portable that uses drive-relative paths."""
    env_src = source_root / ".env"
    if not env_src.exists():
        print("  ⚠ No .env found in source — skipping portable env")
        return

    lines = env_src.read_text().splitlines()
    portable_lines = []

    # Path keys that should point to the drive
    path_keys = {
        "EDITH_DATA_ROOT": str(drive_root / "EdithData"),
        "EDITH_CHROMA_DIR": str(drive_root / "EdithData" / "chroma"),
        "EDITH_VAULT_EXPORT_DIR": str(drive_root / "EdithData" / "exports"),
        "EDITH_APP_DATA_DIR": str(drive_root / "EdithData" / "state"),
    }

    for line in lines:
        stripped = line.strip()
        if stripped.startswith("#") or "=" not in stripped:
            portable_lines.append(line)
            continue

        key = stripped.split("=", 1)[0].strip()
        if key in path_keys:
            portable_lines.append(f'{key}="{path_keys[key]}"')
        else:
            portable_lines.append(line)

    env_portable = project_dir / ".env.portable"
    env_portable.write_text("\n".join(portable_lines) + "\n")
    print(f"  ✓ Portable env written: {env_portable}")

    # Also create the EdithData directories
    for p in path_keys.values():
        Path(p).mkdir(parents=True, exist_ok=True)


def rsync_project(source_root: Path, project_dir: Path, args) -> bool:
    """Use rsync to incrementally sync the project."""
    excludes = list(RSYNC_EXCLUDES)
    if args.no_venv:
        excludes.append(".venv/")
    if args.no_node_modules:
        excludes.extend(["node_modules/", "*/node_modules/"])

    cmd = [
        "rsync", "-a", "--delete",
        "--progress",
    ]

    if args.dry_run:
        cmd.append("--dry-run")
        cmd.append("-v")  # Verbose in dry-run mode

    for ex in excludes:
        cmd.extend(["--exclude", ex])

    # Source must end with / to sync contents, not the directory itself
    cmd.append(str(source_root) + "/")
    cmd.append(str(project_dir) + "/")

    print(f"\n{'DRY RUN — ' if args.dry_run else ''}Syncing project...")
    print(f"  From: {source_root}")
    print(f"  To:   {project_dir}")
    print()

    result = subprocess.run(cmd)
    return result.returncode == 0


def write_launch_script(project_dir: Path, drive_root: Path) -> None:
    """Create the portable launch script for any Mac."""
    script = project_dir / "start_edith.command"
    script.write_text(f'''#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"

echo "╔══════════════════════════════════════╗"
echo "║    E.D.I.T.H. — Physical Soul       ║"
echo "║    Starting from Thunderbolt SSD     ║"
echo "╚══════════════════════════════════════╝"
echo ""

DRIVE_ROOT="{drive_root}"

# Re-home venv for this machine (fixes Python paths when switching M2/M4)
if [ -f "scripts/rehome_venv.sh" ]; then
    bash scripts/rehome_venv.sh .venv
fi

# Use portable env (drive-relative paths)
if [ -f ".env.portable" ]; then
    cp .env.portable .env.active
    export EDITH_DOTENV_PATH="$(pwd)/.env.active"
fi

# Set drive-relative data paths
export EDITH_DATA_ROOT="$DRIVE_ROOT/EdithData"
export EDITH_CHROMA_DIR="$DRIVE_ROOT/EdithData/chroma"
export EDITH_APP_DATA_DIR="$DRIVE_ROOT/EdithData/state"
export HF_HOME="$DRIVE_ROOT/EdithData/cache/huggingface"
export TRANSFORMERS_CACHE="$DRIVE_ROOT/EdithData/cache/transformers"
mkdir -p "$EDITH_DATA_ROOT" "$EDITH_CHROMA_DIR" "$EDITH_APP_DATA_DIR" "$HF_HOME" "$TRANSFORMERS_CACHE"

# Activate venv
if [ -d ".venv" ]; then
    source .venv/bin/activate
else
    echo "⚠ No .venv found — creating one..."
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
fi

# Detect compute profile
CHIP=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "Unknown")
echo "Hardware: $CHIP"
echo "Data Root: $EDITH_DATA_ROOT"
echo ""

# Start FastAPI backend + Renderer
echo "Starting Edith backend..."
uvicorn server.main:app --host 127.0.0.1 --port 8001 &
BACKEND_PID=$!

echo "Starting renderer dev server..."
cd renderer && npm run dev &
RENDERER_PID=$!
cd ..

# Wait and monitor
echo ""
echo "Edith is running:"
echo "  Backend: http://127.0.0.1:8001"
echo "  Frontend: http://127.0.0.1:5173"
echo ""
echo "Press Ctrl+C to stop."

trap 'echo "Shutting down..."; kill $BACKEND_PID $RENDERER_PID 2>/dev/null; exit 0' INT TERM
wait
''', encoding="utf-8")
    os.chmod(script, 0o755)
    print(f"  ✓ Launch script: {script}")


def main():
    args = parse_args()
    target_root = Path(args.target).resolve()

    if not target_root.exists():
        print(f"✗ Target path does not exist: {target_root}")
        return 1

    source_root = Path(__file__).resolve().parent

    # Check connection type
    conn_type = check_thunderbolt(target_root)
    print(f"\n{'═' * 50}")
    print(f"  E.D.I.T.H. Physical Soul Setup")
    print(f"{'═' * 50}")
    print(f"  Source:     {source_root}")
    print(f"  Target:     {target_root}")
    print(f"  Connection: {conn_type}")
    if conn_type == "USB":
        print(f"  ⚠ USB detected — Thunderbolt recommended for full performance")
    print()

    # 1. Drive marker
    print("Step 1: Drive marker")
    write_marker(target_root)

    # 2. Project sync
    project_dir = target_root / "edith_safe_chat"
    project_dir.mkdir(exist_ok=True)

    print("\nStep 2: Project sync")
    if not rsync_project(source_root, project_dir, args):
        print("✗ rsync failed")
        return 1

    if args.dry_run:
        print("\n✓ Dry run complete — no files were modified.")
        return 0

    # 3. Portable env
    print("\nStep 3: Portable environment")
    write_portable_env(source_root, target_root, project_dir)

    # 4. Launch script
    print("\nStep 4: Launch script")
    write_launch_script(project_dir, target_root)

    # 5. Copy Chroma data if it exists locally but not on drive
    drive_chroma = target_root / "EdithData" / "chroma"
    drive_chroma.mkdir(parents=True, exist_ok=True)
    local_chroma = source_root / "chroma"
    if local_chroma.exists() and (local_chroma / "chroma.sqlite3").exists():
        dest_db = drive_chroma / "chroma.sqlite3"
        if not dest_db.exists():
            print("\nStep 5: Seeding ChromaDB from local index")
            shutil.copy2(local_chroma / "chroma.sqlite3", dest_db)
            print(f"  ✓ Chroma index seeded: {dest_db}")
        else:
            print(f"\nStep 5: ChromaDB already on drive ({dest_db})")
    else:
        print(f"\nStep 5: No local ChromaDB to seed")

    # Summary
    print(f"\n{'═' * 50}")
    print(f"  ✓ Physical Soul Setup Complete!")
    print(f"{'═' * 50}")
    print(f"  Drive:   {target_root}")
    print(f"  Project: {project_dir}")
    print(f"  Marker:  {target_root / MARKER_FILENAME}")
    print()
    print(f"  To use on any Mac (M2/M4):")
    print(f"    1. Plug in the Thunderbolt drive")
    print(f"    2. Double-click: {project_dir / 'start_edith.command'}")
    print(f"    3. Or LaunchAgent auto-starts on mount")
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
