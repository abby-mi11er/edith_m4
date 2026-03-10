#!/usr/bin/env python3
"""
Full EDITH audit — DEPRECATED.

This script has been superseded by trial_500.py which provides:
  - 500+ automated trials across 16 categories
  - Per-category timing and pass/fail tracking
  - JSON response schema validation
  - HTML dashboard report
  - Historical tracking via audit_history.jsonl

Usage:
    python scripts/trial_500.py [--skip-slow] [--full]
    make audit          # quick run (skips Gemini tests)
    make audit-full     # full run with Gemini endpoints
"""
import os, sys

if __name__ == "__main__":
    print("⚠️  _audit_full.py is deprecated. Use trial_500.py instead.")
    print("    python scripts/trial_500.py --skip-slow")
    print("    make audit")
    # Forward to trial_500.py
    trial = os.path.join(os.path.dirname(__file__), "trial_500.py")
    os.execv(sys.executable, [sys.executable, trial, "--skip-slow"] + sys.argv[1:])
