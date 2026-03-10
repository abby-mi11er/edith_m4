#!/usr/bin/env python3
"""
§5.7 Training Cost Tracker — Track token counts, API costs, and time per fine-tune run.

Analyzes training data files and estimates fine-tuning costs for OpenAI and Gemini.

Usage:
    python scripts/training_cost_tracker.py                        # Analyze all training files
    python scripts/training_cost_tracker.py edith_master_train.jsonl
    python scripts/training_cost_tracker.py --log                  # Append to cost ledger
"""
import json
import sys
from pathlib import Path
from datetime import datetime
from collections import Counter


# Approximate pricing (as of 2026-02)
PRICING = {
    "openai": {
        "model": "gpt-4o-mini",
        "train_per_1M_tokens": 3.00,   # $3/M training tokens
        "default_epochs": 3,
    },
    "gemini": {
        "model": "gemini-2.0-flash-001",
        "train_per_1M_tokens": 0.00,   # Currently free for tuning
        "default_epochs": 3,
    },
}


def estimate_tokens(text: str) -> int:
    """Rough token estimate (chars / 4)."""
    return len(text) // 4


def analyze_file(path: Path) -> dict:
    """Analyze a training data file."""
    entries = []
    total_input_tokens = 0
    total_output_tokens = 0
    tier_counts = Counter()

    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue

            entries.append(entry)
            tier = entry.get("quality_tier", "unknown")
            tier_counts[tier] += 1

            msgs = entry.get("messages", [])
            for m in msgs:
                content = m.get("content", "")
                tokens = estimate_tokens(content)
                if m.get("role") in ("system", "user"):
                    total_input_tokens += tokens
                elif m.get("role") == "assistant":
                    total_output_tokens += tokens

    total_tokens = total_input_tokens + total_output_tokens

    return {
        "file": str(path.name),
        "examples": len(entries),
        "input_tokens": total_input_tokens,
        "output_tokens": total_output_tokens,
        "total_tokens": total_tokens,
        "avg_tokens_per_example": total_tokens // max(len(entries), 1),
        "tier_breakdown": dict(tier_counts),
        "file_size_mb": round(path.stat().st_size / (1024 * 1024), 2),
    }


def estimate_costs(analysis: dict) -> dict:
    """Estimate fine-tuning costs for each platform."""
    total_tokens = analysis["total_tokens"]
    costs = {}

    for platform, pricing in PRICING.items():
        epochs = pricing["default_epochs"]
        training_tokens = total_tokens * epochs
        cost = (training_tokens / 1_000_000) * pricing["train_per_1M_tokens"]
        costs[platform] = {
            "model": pricing["model"],
            "epochs": epochs,
            "training_tokens": training_tokens,
            "estimated_cost_usd": round(cost, 2),
        }

    return costs


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Training cost tracker")
    parser.add_argument("files", nargs="*", help="Training files to analyze")
    parser.add_argument("--log", action="store_true",
                        help="Append analysis to cost ledger")
    args = parser.parse_args()

    root = Path(__file__).parent.parent

    # Default files if none specified
    if not args.files:
        args.files = [
            "edith_master_train.jsonl",
            "edith_sharpened_train.jsonl",
            "edith_combined_train.jsonl",
        ]

    print(f"{'='*60}")
    print(f"  Training Cost Tracker")
    print(f"{'='*60}\n")

    all_analyses = []

    for fname in args.files:
        fpath = root / fname
        if not fpath.exists():
            continue

        analysis = analyze_file(fpath)
        costs = estimate_costs(analysis)
        all_analyses.append({"analysis": analysis, "costs": costs})

        print(f"  📄 {analysis['file']}")
        print(f"     Examples:        {analysis['examples']:,}")
        print(f"     Total tokens:    {analysis['total_tokens']:,}")
        print(f"     Avg tokens/ex:   {analysis['avg_tokens_per_example']:,}")
        print(f"     File size:       {analysis['file_size_mb']} MB")
        print(f"     Tiers:")
        for tier, count in sorted(analysis["tier_breakdown"].items()):
            print(f"       {tier}: {count}")
        print()

        print(f"     💰 Cost Estimates:")
        for platform, cost in costs.items():
            print(f"       {platform}: ${cost['estimated_cost_usd']:.2f} "
                  f"({cost['model']}, {cost['epochs']} epochs, "
                  f"{cost['training_tokens']:,} training tokens)")
        print()

    # Summary
    if len(all_analyses) > 1:
        total_examples = sum(a["analysis"]["examples"] for a in all_analyses)
        total_tokens = sum(a["analysis"]["total_tokens"] for a in all_analyses)
        print(f"  {'─'*40}")
        print(f"  Total: {total_examples:,} examples, {total_tokens:,} tokens")

    # Log to ledger
    if args.log and all_analyses:
        ledger_path = root / "eval" / "training_cost_ledger.jsonl"
        ledger_path.parent.mkdir(parents=True, exist_ok=True)
        with open(ledger_path, "a") as f:
            entry = {
                "timestamp": datetime.now().isoformat(),
                "files": [a["analysis"] for a in all_analyses],
                "costs": [a["costs"] for a in all_analyses],
            }
            f.write(json.dumps(entry) + "\n")
        print(f"\n  📝 Logged to {ledger_path}")


if __name__ == "__main__":
    main()
