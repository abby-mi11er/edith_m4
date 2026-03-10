#!/usr/bin/env python3
"""
Cost Tracker — Aggregate API costs across all Winnie pipelines.

Scans log files for token usage and computes estimated costs.
Supports OpenAI and Gemini pricing.

Usage:
    python3 scripts/cost_tracker.py             # Show cost summary
    python3 scripts/cost_tracker.py --detailed   # Show per-file breakdown
    python3 scripts/cost_tracker.py --since 7    # Last 7 days only
"""
import json
import sys
import argparse
from pathlib import Path
from datetime import datetime, timedelta
from collections import defaultdict

ROOT = Path(__file__).resolve().parent.parent

# ---------------------------------------------------------------------------
# Pricing (per 1M tokens) — update as prices change
# ---------------------------------------------------------------------------
PRICING = {
    "gpt-4o-mini": {"input": 0.15, "output": 0.60},
    "gpt-4o": {"input": 2.50, "output": 10.00},
    "ft:gpt-4o-mini": {"input": 0.30, "output": 1.20},  # Fine-tuned
    "gemini-2.0-flash": {"input": 0.075, "output": 0.30},
    "gemini-1.5-flash": {"input": 0.075, "output": 0.30},
}


def estimate_cost(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    """Estimate cost in USD for a single API call."""
    # Match pricing by prefix (e.g. ft:gpt-4o-mini* matches ft:gpt-4o-mini)
    pricing = None
    for key in PRICING:
        if model.startswith(key):
            pricing = PRICING[key]
            break
    if not pricing:
        return 0.0
    
    input_cost = (prompt_tokens / 1_000_000) * pricing["input"]
    output_cost = (completion_tokens / 1_000_000) * pricing["output"]
    return input_cost + output_cost


def scan_eval_logs(since: datetime = None) -> list:
    """Scan eval/ directory for benchmark results with token usage."""
    entries = []
    
    # Eval benchmark results
    for f in (ROOT / "eval").rglob("*.json"):
        try:
            data = json.loads(f.read_text())
            if isinstance(data, dict):
                data = [data]
            for item in data:
                if isinstance(item, dict) and "prompt_tokens" in item:
                    ts = item.get("timestamp", f.stat().st_mtime)
                    entries.append({
                        "source": f.relative_to(ROOT),
                        "model": item.get("model_id", item.get("model", "unknown")),
                        "prompt_tokens": item.get("prompt_tokens", 0),
                        "completion_tokens": item.get("completion_tokens", 0),
                        "timestamp": ts,
                    })
        except (json.JSONDecodeError, KeyError):
            continue
    
    # Sharpen/dual_brain results
    for f in (ROOT / "eval" / "dual_brain").rglob("*.json") if (ROOT / "eval" / "dual_brain").exists() else []:
        try:
            data = json.loads(f.read_text())
            for key in ["agreements", "disagreements"]:
                for item in data.get(key, []):
                    entries.append({
                        "source": f.relative_to(ROOT),
                        "model": "dual_brain",
                        "prompt_tokens": item.get("prompt_tokens", 500),  # Estimate
                        "completion_tokens": item.get("completion_tokens", 300),
                        "timestamp": data.get("timestamp", ""),
                    })
        except (json.JSONDecodeError, KeyError):
            continue
    
    return entries


def scan_training_costs() -> dict:
    """Estimate fine-tuning costs from training data size."""
    costs = {}
    for f in ROOT.glob("edith_*_train.jsonl"):
        if not f.exists():
            continue
        with open(f) as fh:
            lines = sum(1 for _ in fh)
        # Estimate: ~500 tokens per training example, 3 epochs
        est_tokens = lines * 500 * 3
        cost = (est_tokens / 1_000_000) * 3.00  # $3/1M training tokens for ft:gpt-4o-mini
        costs[f.name] = {
            "examples": lines,
            "est_tokens": est_tokens,
            "est_cost": round(cost, 2),
        }
    return costs


def main():
    parser = argparse.ArgumentParser(description="Track Winnie API costs")
    parser.add_argument("--detailed", action="store_true", help="Show per-file breakdown")
    parser.add_argument("--since", type=int, default=0, help="Only show costs from last N days")
    args = parser.parse_args()

    since = None
    if args.since > 0:
        since = datetime.now() - timedelta(days=args.since)

    print("╔══════════════════════════════════════════════════╗")
    print("║    💰 Winnie Cost Tracker                       ║")
    print("╚══════════════════════════════════════════════════╝")
    print()

    # Inference costs
    entries = scan_eval_logs(since)
    model_costs = defaultdict(lambda: {"calls": 0, "prompt_tokens": 0, "completion_tokens": 0, "cost": 0.0})

    for entry in entries:
        model = entry["model"]
        cost = estimate_cost(model, entry["prompt_tokens"], entry["completion_tokens"])
        model_costs[model]["calls"] += 1
        model_costs[model]["prompt_tokens"] += entry["prompt_tokens"]
        model_costs[model]["completion_tokens"] += entry["completion_tokens"]
        model_costs[model]["cost"] += cost

    if model_costs:
        print("  📡 Inference Costs (from eval logs)")
        print(f"  {'Model':<45s} {'Calls':>6s} {'Tokens':>10s} {'Cost':>8s}")
        print(f"  {'─'*45} {'─'*6} {'─'*10} {'─'*8}")
        
        total_inference = 0
        for model, data in sorted(model_costs.items(), key=lambda x: -x[1]["cost"]):
            total_tokens = data["prompt_tokens"] + data["completion_tokens"]
            print(f"  {model:<45s} {data['calls']:>6d} {total_tokens:>10,d} ${data['cost']:>7.2f}")
            total_inference += data["cost"]
        
        print(f"  {'─'*45} {'─'*6} {'─'*10} {'─'*8}")
        print(f"  {'TOTAL':<45s} {sum(d['calls'] for d in model_costs.values()):>6d} "
              f"{sum(d['prompt_tokens']+d['completion_tokens'] for d in model_costs.values()):>10,d} "
              f"${total_inference:>7.2f}")
    else:
        print("  📡 No inference cost data found in eval/ logs.")

    # Training costs
    training_costs = scan_training_costs()
    if training_costs:
        print(f"\n  🎓 Training Costs (estimated)")
        print(f"  {'File':<45s} {'Examples':>8s} {'Est. Cost':>10s}")
        print(f"  {'─'*45} {'─'*8} {'─'*10}")
        
        total_training = 0
        for fname, data in sorted(training_costs.items()):
            print(f"  {fname:<45s} {data['examples']:>8d} ${data['est_cost']:>9.2f}")
            total_training += data["est_cost"]
        
        print(f"  {'─'*45} {'─'*8} {'─'*10}")
        print(f"  {'TOTAL':<45s} {sum(d['examples'] for d in training_costs.values()):>8d} ${total_training:>9.2f}")

    print()


if __name__ == "__main__":
    main()
