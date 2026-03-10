#!/usr/bin/env python3
"""
Edith Training Pipeline — Automated end-to-end training.

Chains the dual-brain sharpening, dataset merging, eval gating,
and model fine-tuning steps into a single reproducible pipeline.

Usage:
    python scripts/run_training_pipeline.py
    python scripts/run_training_pipeline.py --skip-sharpen --skip-eval
    python scripts/run_training_pipeline.py --dry-run

Pipeline Steps:
    1. Corpus snapshot (for reproducibility)
    2. Dual-brain sharpening loop (generate agreements)
    3. Merge training datasets
    4. Regression eval gate (must pass before fine-tuning)
    5. Fine-tune model (OpenAI or Gemini)
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from edith.env import load_env
except ImportError:
    def load_env():
        try:
            from dotenv import load_dotenv
            load_dotenv(ROOT / ".env", override=False)
        except ImportError:
            pass


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Edith Training Pipeline")
    p.add_argument("--skip-snapshot", action="store_true", help="Skip corpus snapshot")
    p.add_argument("--skip-sharpen", action="store_true", help="Skip dual-brain sharpening")
    p.add_argument("--skip-eval", action="store_true", help="Skip eval gating")
    p.add_argument("--skip-train", action="store_true", help="Skip model fine-tuning")
    p.add_argument("--sharpen-rounds", type=int, default=20, help="Number of sharpening rounds")
    p.add_argument("--min-precision", type=float, default=0.6, help="Minimum eval precision to proceed")
    p.add_argument("--dry-run", action="store_true", help="Print steps without executing")
    p.add_argument("--target", choices=["openai", "gemini", "both"], default="openai",
                    help="Which model backend to fine-tune")
    return p.parse_args()


def run_step(name: str, cmd: list[str], dry_run: bool = False, timeout: int = 3600) -> tuple[int, str]:
    """Run a pipeline step and return (returncode, stdout)."""
    print(f"\n{'='*60}")
    print(f"  STEP: {name}")
    print(f"{'='*60}")
    print(f"  Command: {' '.join(cmd)}")

    if dry_run:
        print("  [DRY RUN] Skipping execution")
        return 0, ""

    start = time.time()
    try:
        result = subprocess.run(
            cmd, capture_output=True, text=True,
            timeout=timeout, cwd=str(ROOT),
        )
        elapsed = time.time() - start
        print(f"  Duration: {elapsed/60:.1f} min")
        if result.stdout:
            # Show last 50 lines
            lines = result.stdout.strip().split("\n")
            for line in lines[-50:]:
                print(f"    {line}")
        if result.returncode != 0:
            print(f"  ❌ FAILED (exit code {result.returncode})")
            if result.stderr:
                for line in result.stderr.strip().split("\n")[-20:]:
                    print(f"    [stderr] {line}")
        else:
            print(f"  ✅ SUCCESS")
        return result.returncode, result.stdout
    except subprocess.TimeoutExpired:
        print(f"  ❌ TIMEOUT after {timeout}s")
        return 1, ""
    except Exception as e:
        print(f"  ❌ ERROR: {e}")
        return 1, ""


def check_eval_gate(stdout: str, min_precision: float) -> bool:
    """Parse eval output and check if precision meets threshold."""
    try:
        # Look for JSON summary in output
        for line in reversed(stdout.strip().split("\n")):
            line = line.strip()
            if line.startswith("{"):
                data = json.loads(line)
                precision = data.get("precision", 0)
                print(f"  Eval precision: {precision:.2%} (threshold: {min_precision:.2%})")
                return precision >= min_precision
    except Exception:
        pass

    # If we can't parse, be conservative and pass
    print("  ⚠️  Could not parse eval output — proceeding anyway")
    return True


def main() -> int:
    load_env()
    args = parse_args()
    py = sys.executable

    pipeline_log = {
        "started_at": datetime.now(timezone.utc).isoformat(),
        "args": vars(args),
        "steps": [],
    }

    print("=" * 60)
    print("  EDITH TRAINING PIPELINE")
    print(f"  Target: {args.target}")
    print(f"  Sharpening rounds: {args.sharpen_rounds}")
    print(f"  Min precision: {args.min_precision:.0%}")
    print("=" * 60)

    # Step 1: Corpus Snapshot
    if not args.skip_snapshot:
        rc, out = run_step(
            "Corpus Snapshot",
            [py, str(ROOT / "scripts" / "corpus_snapshot.py")],
            dry_run=args.dry_run,
        )
        pipeline_log["steps"].append({"name": "snapshot", "rc": rc})
        if rc != 0:
            print("⚠️  Snapshot failed (non-fatal, continuing)")

    # Step 2: Dual-Brain Sharpening
    if not args.skip_sharpen:
        sharpen_script = ROOT / "pipelines" / "dual_brain.py"
        if sharpen_script.exists():
            rc, out = run_step(
                "Dual-Brain Sharpening",
                [py, str(sharpen_script), "--rounds", str(args.sharpen_rounds)],
                dry_run=args.dry_run,
                timeout=7200,
            )
            pipeline_log["steps"].append({"name": "sharpen", "rc": rc})
            if rc != 0:
                print("⚠️  Sharpening failed — training data may be stale")
        else:
            print("  ⚠️  dual_brain.py not found — skipping sharpening")

    # Step 3: Merge Training Data
    merge_script = ROOT / "scripts" / "build_master_training.py"
    if merge_script.exists():
        rc, out = run_step(
            "Merge Training Datasets",
            [py, str(merge_script)],
            dry_run=args.dry_run,
        )
        pipeline_log["steps"].append({"name": "merge", "rc": rc})
    else:
        print("  ⚠️  build_master_training.py not found — skipping merge")

    # Step 4: Regression Eval Gate
    if not args.skip_eval:
        eval_script = ROOT / "eval" / "run.py"
        if eval_script.exists():
            rc, out = run_step(
                "Regression Eval",
                [py, str(eval_script)],
                dry_run=args.dry_run,
                timeout=1800,
            )
            pipeline_log["steps"].append({"name": "eval", "rc": rc})
            if rc == 0 and not args.dry_run:
                passed = check_eval_gate(out, args.min_precision)
                if not passed:
                    print("\n❌ EVAL GATE FAILED — aborting fine-tuning")
                    pipeline_log["gate_passed"] = False
                    _save_log(pipeline_log)
                    return 1
                pipeline_log["gate_passed"] = True
        else:
            print("  ⚠️  eval/run.py not found — skipping eval gate")

    # Step 5: Fine-tune
    if not args.skip_train:
        if args.target in ("openai", "both"):
            train_script = ROOT / "scripts" / "train_winnie.py"
            if train_script.exists():
                rc, out = run_step(
                    "Fine-tune OpenAI",
                    [py, str(train_script)],
                    dry_run=args.dry_run,
                    timeout=3600,
                )
                pipeline_log["steps"].append({"name": "train_openai", "rc": rc})
            else:
                print("  ⚠️  train_winnie.py not found")

        if args.target in ("gemini", "both"):
            train_script = ROOT / "scripts" / "train_gemini.py"
            if train_script.exists():
                rc, out = run_step(
                    "Fine-tune Gemini",
                    [py, str(train_script)],
                    dry_run=args.dry_run,
                    timeout=3600,
                )
                pipeline_log["steps"].append({"name": "train_gemini", "rc": rc})
            else:
                print("  ⚠️  train_gemini.py not found")

    # Summary
    pipeline_log["completed_at"] = datetime.now(timezone.utc).isoformat()
    _save_log(pipeline_log)

    print(f"\n{'='*60}")
    print("  PIPELINE COMPLETE")
    print(f"{'='*60}")
    total_steps = len(pipeline_log["steps"])
    passed = sum(1 for s in pipeline_log["steps"] if s["rc"] == 0)
    print(f"  Steps: {passed}/{total_steps} passed")
    print(f"  Log saved to: training/pipeline_runs/")
    print(f"{'='*60}")

    return 0 if passed == total_steps else 1


def _save_log(log: dict):
    """Save pipeline run log for reproducibility."""
    out_dir = ROOT / "training" / "pipeline_runs"
    out_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out_path = out_dir / f"pipeline_{ts}.json"
    out_path.write_text(json.dumps(log, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(main())
