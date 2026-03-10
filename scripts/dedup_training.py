#!/usr/bin/env python3
"""
§5.3 Training Data Deduplication — Remove near-duplicate Q/A pairs.

Uses embedding similarity to find and remove training examples that are
too similar to each other, keeping the highest quality tier version.

Usage:
    python scripts/dedup_training.py                    # Analyze (dry run)
    python scripts/dedup_training.py --apply             # Remove duplicates
    python scripts/dedup_training.py --threshold 0.92    # Custom similarity threshold
"""
import json
import hashlib
import sys
from pathlib import Path
from collections import defaultdict

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except ImportError:
    pass

# Quality tier ordering (higher = keep this over lower)
TIER_PRIORITY = {
    "human_correction": 5,
    "feedback_positive": 4,
    "sharpened": 3,
    "sharpened_contrastive": 2,
    "sharpened_unverified": 1,
    "autolearn": 0,
}


def load_training_data(path: Path) -> list:
    """Load JSONL training data."""
    entries = []
    with open(path) as f:
        for i, line in enumerate(f):
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
                entry["_line_num"] = i
                entries.append(entry)
            except json.JSONDecodeError:
                continue
    return entries


def extract_question(entry: dict) -> str:
    """Extract the user question from a training entry."""
    msgs = entry.get("messages", [])
    for m in msgs:
        if m.get("role") == "user":
            return m.get("content", "").strip().lower()
    return ""


def exact_dedup(entries: list) -> tuple:
    """Remove exact duplicate questions (keeping highest quality tier)."""
    groups = defaultdict(list)
    for entry in entries:
        q = extract_question(entry)
        if q:
            groups[q].append(entry)

    kept = []
    removed = []
    for q, group in groups.items():
        if len(group) == 1:
            kept.append(group[0])
        else:
            # Sort by quality tier (descending), keep best
            group.sort(key=lambda e: TIER_PRIORITY.get(e.get("quality_tier", ""), 0), reverse=True)
            kept.append(group[0])
            removed.extend(group[1:])

    return kept, removed


def near_dedup(entries: list, threshold: float = 0.90) -> tuple:
    """Remove near-duplicate questions using word-set Jaccard similarity."""
    import re

    def tokenize(text: str) -> set:
        return {w for w in re.findall(r'\w+', text.lower()) if len(w) > 2}

    questions = [(extract_question(e), e) for e in entries]
    kept = []
    removed = []
    kept_tokens = []

    for q, entry in questions:
        q_tokens = tokenize(q)
        if not q_tokens:
            kept.append(entry)
            kept_tokens.append(q_tokens)
            continue

        is_dup = False
        for i, kt in enumerate(kept_tokens):
            if not kt:
                continue
            jaccard = len(q_tokens & kt) / max(len(q_tokens | kt), 1)
            if jaccard >= threshold:
                # Keep the higher quality one
                existing_tier = TIER_PRIORITY.get(kept[i].get("quality_tier", ""), 0)
                new_tier = TIER_PRIORITY.get(entry.get("quality_tier", ""), 0)
                if new_tier > existing_tier:
                    removed.append(kept[i])
                    kept[i] = entry
                    kept_tokens[i] = q_tokens
                else:
                    removed.append(entry)
                is_dup = True
                break

        if not is_dup:
            kept.append(entry)
            kept_tokens.append(q_tokens)

    return kept, removed


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Deduplicate training data")
    parser.add_argument("--input", default="edith_master_train.jsonl",
                        help="Input training file (default: edith_master_train.jsonl)")
    parser.add_argument("--threshold", type=float, default=0.90,
                        help="Jaccard similarity threshold for near-dedup (default: 0.90)")
    parser.add_argument("--apply", action="store_true",
                        help="Actually write deduped file (default: dry run)")
    args = parser.parse_args()

    input_path = Path(args.input)
    if not input_path.exists():
        print(f"File not found: {input_path}")
        sys.exit(1)

    entries = load_training_data(input_path)
    print(f"Loaded {len(entries)} training entries from {input_path}")

    # Phase 1: Exact dedup
    kept, exact_removed = exact_dedup(entries)
    print(f"\n  Exact duplicates:  {len(exact_removed)} removed")

    # Phase 2: Near dedup
    kept, near_removed = near_dedup(kept, threshold=args.threshold)
    print(f"  Near duplicates:   {len(near_removed)} removed (threshold={args.threshold})")

    total_removed = len(exact_removed) + len(near_removed)
    print(f"\n  Total:  {len(entries)} → {len(kept)} ({total_removed} removed, "
          f"{total_removed / max(len(entries), 1):.1%} reduction)")

    # Show tier breakdown
    from collections import Counter
    tier_counts = Counter(e.get("quality_tier", "unknown") for e in kept)
    print(f"\n  Tier breakdown (after dedup):")
    for tier, count in sorted(tier_counts.items(), key=lambda x: TIER_PRIORITY.get(x[0], -1), reverse=True):
        print(f"    {tier}: {count}")

    if args.apply:
        backup = input_path.with_suffix(".jsonl.bak")
        input_path.rename(backup)
        with open(input_path, "w") as f:
            for entry in kept:
                entry.pop("_line_num", None)
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        print(f"\n  ✅ Written to {input_path} (backup: {backup})")
    else:
        print(f"\n  Dry run — use --apply to write changes")


if __name__ == "__main__":
    main()
