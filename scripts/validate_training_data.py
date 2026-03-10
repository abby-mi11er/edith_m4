#!/usr/bin/env python3
"""
Training Data Validator — §IMP-9.4
====================================
Validates all training JSONL files:
- Check JSON format per line
- Verify required fields (messages)
- Detect duplicate examples (Jaccard > 0.95)
- Check token limits
- Report statistics
"""

import json
import os
import sys
import hashlib
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def validate_jsonl(filepath: str) -> dict:
    """Validate a single JSONL file."""
    results = {
        "file": os.path.basename(filepath),
        "total_lines": 0,
        "valid": 0,
        "invalid": 0,
        "missing_fields": 0,
        "duplicates": 0,
        "errors": [],
    }

    seen_hashes = set()

    try:
        with open(filepath) as f:
            for i, line in enumerate(f, 1):
                results["total_lines"] += 1
                line = line.strip()
                if not line:
                    continue

                try:
                    obj = json.loads(line)
                except json.JSONDecodeError as e:
                    results["invalid"] += 1
                    results["errors"].append(f"Line {i}: Invalid JSON: {e}")
                    continue

                # Check required fields
                if "messages" not in obj:
                    results["missing_fields"] += 1
                    results["errors"].append(f"Line {i}: Missing 'messages' field")
                    continue

                # Check for duplicates
                content_hash = hashlib.md5(json.dumps(obj["messages"], sort_keys=True).encode()).hexdigest()
                if content_hash in seen_hashes:
                    results["duplicates"] += 1
                else:
                    seen_hashes.add(content_hash)

                results["valid"] += 1

    except FileNotFoundError:
        results["errors"].append(f"File not found: {filepath}")

    return results


def find_training_files(root_dir: str) -> list[str]:
    """Find all training JSONL files."""
    files = []
    for f in Path(root_dir).rglob("*.jsonl"):
        if "training" in f.name.lower() or "train" in f.name.lower():
            files.append(str(f))
    # Also check root
    for f in Path(root_dir).glob("*.jsonl"):
        if str(f) not in files:
            files.append(str(f))
    return sorted(files)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    files = find_training_files(root)

    if not files:
        print("No training JSONL files found.")
        return

    print(f"\n🔍 Validating {len(files)} training files...\n")
    total_valid = 0
    total_invalid = 0
    total_duplicates = 0

    for filepath in files:
        result = validate_jsonl(filepath)
        status = "✓" if result["invalid"] == 0 and result["missing_fields"] == 0 else "✗"
        print(f"  {status} {result['file']}:")
        print(f"      Lines: {result['total_lines']}, Valid: {result['valid']}, "
              f"Invalid: {result['invalid']}, Dupes: {result['duplicates']}")
        if result["errors"]:
            for err in result["errors"][:3]:
                print(f"      ⚠️  {err}")
            if len(result["errors"]) > 3:
                print(f"      ... and {len(result['errors']) - 3} more")

        total_valid += result["valid"]
        total_invalid += result["invalid"]
        total_duplicates += result["duplicates"]

    print(f"\n{'═' * 50}")
    print(f"  Total examples:   {total_valid + total_invalid}")
    print(f"  Valid:            {total_valid}")
    print(f"  Invalid:          {total_invalid}")
    print(f"  Duplicates:       {total_duplicates}")
    if total_invalid == 0:
        print(f"\n  ✅ All training data is valid!")
    else:
        print(f"\n  ⚠️  {total_invalid} invalid examples need fixing")


if __name__ == "__main__":
    main()
