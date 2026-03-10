#!/usr/bin/env python3
"""
Training Evaluation Harness — Auto-evaluate Winnie against professor_goldset.json.

Runs each gold-standard question through the chat endpoint, compares the answer
against expected key points, and produces a precision/recall report.

Usage:
    python scripts/eval_training.py                  # Run eval
    python scripts/eval_training.py --model MODEL    # Eval a specific model
    python scripts/eval_training.py --output results.jsonl  # Save results
"""

import json
import os
import sys
import time
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env", override=False)
except ImportError:
    pass


def load_goldset(path: Path = None) -> list:
    """Load professor goldset Q&A pairs."""
    if path is None:
        path = ROOT / "eval" / "professor_goldset.json"
    if not path.exists():
        print(f"ERROR: Goldset not found at {path}")
        sys.exit(1)
    with open(path) as f:
        return json.load(f)


def query_winnie(question: str, model: str = "", port: int = 8001) -> dict:
    """Send a question to the chat endpoint and return the response."""
    import requests
    body = {
        "messages": [{"role": "user", "content": question}],
        "mode": "grounded",
        "source_policy": "files_only",
        "temperature": 0.1,
    }
    if model:
        body["model"] = model
    try:
        resp = requests.post(
            f"http://127.0.0.1:{port}/chat",
            json=body, timeout=120,
        )
        if resp.ok:
            return resp.json()
        return {"error": f"HTTP {resp.status_code}", "content": ""}
    except Exception as e:
        return {"error": str(e), "content": ""}


def score_answer(answer: str, expected_points: list[str]) -> dict:
    """Score an answer against expected key points (simple keyword matching)."""
    answer_lower = answer.lower()
    hits = []
    misses = []
    for point in expected_points:
        # Check if any key terms from the expected point appear in the answer
        terms = [t.strip().lower() for t in point.split(",") if len(t.strip()) > 2]
        if not terms:
            terms = [point.lower()]
        found = any(term in answer_lower for term in terms)
        if found:
            hits.append(point)
        else:
            misses.append(point)
    precision = len(hits) / max(len(expected_points), 1)
    return {
        "precision": round(precision, 3),
        "hits": hits,
        "misses": misses,
        "hit_count": len(hits),
        "total_expected": len(expected_points),
    }


def run_eval(goldset: list, model: str = "", port: int = 8001) -> dict:
    """Run evaluation against the goldset."""
    results = []
    total_precision = 0
    total_coverage = 0

    for i, item in enumerate(goldset):
        question = item.get("question", item.get("q", ""))
        expected = item.get("expected_points", item.get("key_points", []))
        if not question:
            continue

        print(f"  [{i+1}/{len(goldset)}] {question[:60]}...", end=" ", flush=True)
        t0 = time.time()
        response = query_winnie(question, model=model, port=port)
        elapsed = round(time.time() - t0, 1)

        answer = response.get("content", "")
        if not answer:
            print(f"FAILED ({response.get('error', 'no content')})")
            results.append({
                "question": question, "error": response.get("error"),
                "elapsed": elapsed, "precision": 0,
            })
            continue

        score = score_answer(answer, expected)
        total_precision += score["precision"]
        total_coverage += response.get("citation_coverage", 0)

        status = "✅" if score["precision"] >= 0.6 else "⚠️" if score["precision"] >= 0.3 else "❌"
        print(f"{status} precision={score['precision']:.0%} ({elapsed}s)")

        results.append({
            "question": question,
            "answer_length": len(answer),
            "precision": score["precision"],
            "hits": score["hit_count"],
            "misses_count": len(score["misses"]),
            "misses": score["misses"],
            "citation_coverage": response.get("citation_coverage", 0),
            "model": response.get("used_model", ""),
            "elapsed": elapsed,
        })

    n = max(len(results), 1)
    summary = {
        "timestamp": datetime.utcnow().isoformat(),
        "model": model or "default",
        "total_questions": len(results),
        "avg_precision": round(total_precision / n, 3),
        "avg_coverage": round(total_coverage / n, 3),
        "pass_rate": round(sum(1 for r in results if r.get("precision", 0) >= 0.6) / n, 3),
        "results": results,
    }
    return summary


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Winnie Training Evaluation Harness")
    parser.add_argument("--model", default="", help="Model to evaluate")
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--goldset", default="", help="Path to goldset JSON")
    parser.add_argument("--output", default="", help="Output JSONL path")
    args = parser.parse_args()

    goldset_path = Path(args.goldset) if args.goldset else None
    goldset = load_goldset(goldset_path)
    print(f"Loaded {len(goldset)} gold-standard questions")
    print(f"Model: {args.model or 'default chain'}")
    print(f"Port: {args.port}")
    print()

    summary = run_eval(goldset, model=args.model, port=args.port)

    print(f"\n{'='*50}")
    print(f"RESULTS: {summary['total_questions']} questions")
    print(f"  Avg Precision:  {summary['avg_precision']:.0%}")
    print(f"  Avg Coverage:   {summary['avg_coverage']:.0%}")
    print(f"  Pass Rate (≥60%): {summary['pass_rate']:.0%}")
    print(f"{'='*50}")

    # Save results
    out_path = Path(args.output) if args.output else ROOT / "eval" / "results.jsonl"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "a") as f:
        f.write(json.dumps(summary) + "\n")
    print(f"\nResults appended to {out_path}")


if __name__ == "__main__":
    main()
