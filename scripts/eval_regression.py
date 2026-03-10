#!/usr/bin/env python3
"""
§4.0: Regression Testing for Fine-Tuned Models

After each fine-tune job, verify that previously-correct answers haven't degraded.
Compares new model outputs against a goldset of known-good Q&A pairs.

Usage:
    python scripts/eval_regression.py --model NEW_MODEL_ID [--baseline BASELINE_MODEL_ID]
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path
from datetime import datetime

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent))

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except ImportError:
    pass


def load_goldset(path: Path) -> list[dict]:
    """Load the professor goldset (known-good Q&A pairs)."""
    if not path.exists():
        print(f"❌ Goldset not found: {path}")
        return []
    
    with open(path) as f:
        data = json.load(f)
    
    pairs = data if isinstance(data, list) else data.get("pairs", [])
    print(f"📋 Loaded {len(pairs)} goldset pairs")
    return pairs


def call_model(question: str, model: str, api_key: str, base_url: str = "https://api.openai.com/v1") -> str:
    """Call a model and get its answer."""
    import requests
    
    resp = requests.post(
        f"{base_url}/chat/completions",
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        json={
            "model": model,
            "messages": [{"role": "user", "content": question}],
            "temperature": 0.1,
            "max_tokens": 2000,
        },
        timeout=60,
    )
    
    if resp.status_code != 200:
        return f"[ERROR: {resp.status_code}]"
    
    data = resp.json()
    return data["choices"][0]["message"]["content"]


def evaluate_pair(question: str, expected: str, actual: str) -> dict:
    """Evaluate a single Q&A pair for regression."""
    # Simple metrics
    expected_lower = expected.lower()
    actual_lower = actual.lower()
    
    # Key fact extraction (simple heuristic)
    expected_words = set(expected_lower.split())
    actual_words = set(actual_lower.split())
    
    # Word overlap (recall of expected content)
    if expected_words:
        recall = len(expected_words & actual_words) / len(expected_words)
    else:
        recall = 0.0
    
    # Check for error responses
    is_error = actual.startswith("[ERROR")
    
    # Length ratio
    length_ratio = len(actual) / max(len(expected), 1)
    
    # Pass/fail thresholds
    passed = recall > 0.3 and not is_error and length_ratio > 0.2
    
    return {
        "passed": passed,
        "recall": round(recall, 3),
        "length_ratio": round(length_ratio, 2),
        "is_error": is_error,
        "actual_length": len(actual),
        "expected_length": len(expected),
    }


def run_regression(
    model: str,
    goldset_path: Path,
    api_key: str,
    base_url: str = "https://api.openai.com/v1",
    baseline_model: str = "",
    max_pairs: int = 50,
) -> dict:
    """Run regression test suite against a model."""
    pairs = load_goldset(goldset_path)
    if not pairs:
        return {"error": "No goldset pairs found"}
    
    pairs = pairs[:max_pairs]
    
    results = []
    passed = 0
    failed = 0
    errors = 0
    
    print(f"\n🧪 Running regression on {model} ({len(pairs)} pairs)...\n")
    
    for i, pair in enumerate(pairs):
        question = pair.get("question", pair.get("user", ""))
        expected = pair.get("answer", pair.get("assistant", ""))
        
        if not question or not expected:
            continue
        
        try:
            actual = call_model(question, model, api_key, base_url)
            time.sleep(0.5)  # Rate limiting
        except Exception as e:
            actual = f"[ERROR: {e}]"
        
        eval_result = evaluate_pair(question, expected, actual)
        
        status = "✅" if eval_result["passed"] else "❌"
        print(f"  [{i+1}/{len(pairs)}] {status} recall={eval_result['recall']:.0%} — {question[:60]}...")
        
        results.append({
            "question": question[:200],
            "expected_preview": expected[:100],
            "actual_preview": actual[:100],
            **eval_result,
        })
        
        if eval_result["is_error"]:
            errors += 1
        elif eval_result["passed"]:
            passed += 1
        else:
            failed += 1
    
    # Baseline comparison
    baseline_results = None
    if baseline_model:
        print(f"\n📊 Running baseline comparison on {baseline_model}...")
        baseline_passed = 0
        for i, pair in enumerate(pairs[:max_pairs]):
            question = pair.get("question", pair.get("user", ""))
            expected = pair.get("answer", pair.get("assistant", ""))
            if not question or not expected:
                continue
            try:
                baseline_actual = call_model(question, baseline_model, api_key, base_url)
                time.sleep(0.5)
            except Exception:
                baseline_actual = "[ERROR]"
            baseline_eval = evaluate_pair(question, expected, baseline_actual)
            if baseline_eval["passed"]:
                baseline_passed += 1
        baseline_results = {
            "model": baseline_model,
            "passed": baseline_passed,
            "total": len(pairs),
            "pass_rate": round(baseline_passed / max(len(pairs), 1), 3),
        }

    total = passed + failed + errors
    report = {
        "model": model,
        "timestamp": datetime.utcnow().isoformat(),
        "total": total,
        "passed": passed,
        "failed": failed,
        "errors": errors,
        "pass_rate": round(passed / max(total, 1), 3),
        "avg_recall": round(sum(r["recall"] for r in results) / max(len(results), 1), 3),
        "results": results,
        "baseline": baseline_results,
        "verdict": "PASS" if passed / max(total, 1) > 0.8 else "FAIL",
    }
    
    # Summary
    print(f"\n{'='*60}")
    print(f"  📊 REGRESSION REPORT: {model}")
    print(f"  Pass rate: {report['pass_rate']:.0%} ({passed}/{total})")
    print(f"  Avg recall: {report['avg_recall']:.0%}")
    print(f"  Verdict: {'✅ PASS' if report['verdict'] == 'PASS' else '❌ FAIL'}")
    if baseline_results:
        print(f"  Baseline ({baseline_model}): {baseline_results['pass_rate']:.0%}")
        delta = report['pass_rate'] - baseline_results['pass_rate']
        print(f"  Delta: {'+' if delta >= 0 else ''}{delta:.1%}")
    print(f"{'='*60}\n")
    
    return report


def main():
    parser = argparse.ArgumentParser(description="Regression test fine-tuned models")
    parser.add_argument("--model", required=True, help="Model ID to test")
    parser.add_argument("--baseline", default="", help="Baseline model for comparison")
    parser.add_argument("--goldset", default="", help="Path to goldset JSON")
    parser.add_argument("--max-pairs", type=int, default=50, help="Max pairs to test")
    parser.add_argument("--output", default="", help="Output report JSON path")
    args = parser.parse_args()
    
    api_key = os.environ.get("OPENAI_API_KEY", "")
    base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1")
    
    if not api_key:
        print("❌ OPENAI_API_KEY not set")
        sys.exit(1)
    
    root = Path(__file__).parent.parent
    goldset_path = Path(args.goldset) if args.goldset else root / "data" / "professor_goldset.json"
    
    report = run_regression(
        model=args.model,
        goldset_path=goldset_path,
        api_key=api_key,
        base_url=base_url,
        baseline_model=args.baseline,
        max_pairs=args.max_pairs,
    )
    
    # Save report
    output_path = Path(args.output) if args.output else root / "reports" / f"regression_{args.model.replace(':', '_')}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with open(output_path, "w") as f:
        json.dump(report, f, indent=2)
    print(f"📝 Report saved: {output_path}")
    
    sys.exit(0 if report["verdict"] == "PASS" else 1)


if __name__ == "__main__":
    main()
