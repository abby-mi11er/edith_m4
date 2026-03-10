#!/usr/bin/env python3
"""
Training Data Cleaner

Scans all edith_*_train.jsonl files and removes:
  1. Entries with < 3 messages (missing assistant response)
  2. Entries with assistant response < 50 characters
  3. Duplicate entries (by user message content)
  4. Entries with empty or whitespace-only content

Outputs a cleaned version and a report of what was removed.

Usage:
    python3 scripts/clean_training_data.py              # Dry run (report only)
    python3 scripts/clean_training_data.py --apply       # Apply fixes in-place
    python3 scripts/clean_training_data.py --master-only # Clean only master file
"""
import json
import sys
import argparse
import shutil
from pathlib import Path
from datetime import datetime
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent


def analyze_entry(entry: dict) -> tuple[str, str]:
    """Returns (status, reason). status = 'ok' | 'remove'."""
    msgs = entry.get("messages", [])

    if len(msgs) < 3:
        return "remove", f"only {len(msgs)} messages (need system+user+assistant)"

    system_msg = msgs[0].get("content", "").strip()
    user_msg = msgs[1].get("content", "").strip()
    asst_msg = msgs[2].get("content", "").strip()

    if not user_msg:
        return "remove", "empty user message"
    if not asst_msg:
        return "remove", "empty assistant message"
    if len(asst_msg) < 50:
        return "remove", f"assistant response too short ({len(asst_msg)} chars)"
    if asst_msg.lower().startswith("not found in"):
        return "remove", "assistant says 'not found' (negative example)"
    if asst_msg.lower().startswith("[error"):
        return "remove", "assistant response is an error message"

    return "ok", ""


def clean_file(filepath: Path, seen_users: set, dry_run: bool = True) -> dict:
    """Clean a single JSONL file. Returns stats."""
    stats = {
        "file": filepath.name,
        "total": 0,
        "kept": 0,
        "removed": defaultdict(int),
        "duplicates": 0,
    }

    if not filepath.exists():
        return stats

    entries = []
    kept = []

    with open(filepath) as f:
        for line_num, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                stats["removed"]["invalid JSON"] += 1
                stats["total"] += 1
                continue

            stats["total"] += 1
            status, reason = analyze_entry(entry)

            if status == "remove":
                stats["removed"][reason] += 1
                continue

            # Check for duplicates by user message content
            user_key = entry["messages"][1]["content"].strip()[:200]
            if user_key in seen_users:
                stats["duplicates"] += 1
                stats["removed"]["duplicate"] += 1
                continue
            seen_users.add(user_key)

            kept.append(entry)

    stats["kept"] = len(kept)

    if not dry_run and kept and stats["removed"]:
        # Back up original
        backup = filepath.with_suffix(f".bak.{datetime.now().strftime('%Y%m%d_%H%M%S')}")
        shutil.copy2(filepath, backup)

        # Write cleaned version
        with open(filepath, "w") as f:
            for entry in kept:
                f.write(json.dumps(entry) + "\n")

    return stats


def main():
    parser = argparse.ArgumentParser(description="Clean Winnie training data")
    parser.add_argument("--apply", action="store_true",
                        help="Apply fixes in-place (creates .bak backups)")
    parser.add_argument("--master-only", action="store_true",
                        help="Only clean edith_master_train.jsonl")
    args = parser.parse_args()

    dry_run = not args.apply

    print("╔══════════════════════════════════════════════════╗")
    print("║    🧹 Training Data Cleaner                     ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  Mode: {'DRY RUN (report only)' if dry_run else '⚠️  APPLY (modifying files)'}")
    print()

    if args.master_only:
        files = [ROOT / "edith_master_train.jsonl"]
    else:
        files = sorted(ROOT.glob("edith_*_train.jsonl"))
        # Exclude master — we'll rebuild it after cleaning sources
        files = [f for f in files if "master" not in f.name]

    seen_users = set()
    all_stats = []

    for filepath in files:
        stats = clean_file(filepath, seen_users, dry_run=dry_run)
        all_stats.append(stats)

    # Print report
    total_entries = sum(s["total"] for s in all_stats)
    total_kept = sum(s["kept"] for s in all_stats)
    total_removed = total_entries - total_kept

    print(f"  {'FILE':<45s} {'TOTAL':>6s} {'KEPT':>6s} {'REMOVED':>8s}")
    print(f"  {'─' * 45} {'─' * 6} {'─' * 6} {'─' * 8}")

    for stats in all_stats:
        removed = stats["total"] - stats["kept"]
        marker = "  ✓" if removed == 0 else f"  ⚠️ -{removed}"
        print(f"  {stats['file']:<45s} {stats['total']:>6d} {stats['kept']:>6d} {marker:>8s}")

    print(f"  {'─' * 45} {'─' * 6} {'─' * 6} {'─' * 8}")
    print(f"  {'TOTAL':<45s} {total_entries:>6d} {total_kept:>6d} {total_removed:>8d}")

    # Detailed removal reasons
    if total_removed > 0:
        all_reasons = defaultdict(int)
        for stats in all_stats:
            for reason, count in stats["removed"].items():
                all_reasons[reason] += count

        print(f"\n  Removal reasons:")
        for reason, count in sorted(all_reasons.items(), key=lambda x: -x[1]):
            print(f"    {count:>4d}  {reason}")

    print()
    if dry_run:
        print(f"  This was a dry run. Run with --apply to fix {total_removed} issues.")
    else:
        print(f"  ✅ Cleaned {total_removed} entries. Backups saved as .bak files.")
        print(f"     Now run: python3 scripts/build_master_training.py")


if __name__ == "__main__":
    main()
