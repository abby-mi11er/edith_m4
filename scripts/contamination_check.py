#!/usr/bin/env python3
"""
§5.15 Contamination Detection — Ensure eval questions don't leak into training data.

Checks training data against eval sets to prevent data contamination,
which would make eval metrics unreliable.

Usage:
    python scripts/contamination_check.py                          # Check all
    python scripts/contamination_check.py --train edith_master_train.jsonl
    python scripts/contamination_check.py --eval eval/cases.jsonl eval/us_gov_goldset.json
"""
import json
import re
import sys
from pathlib import Path
from collections import defaultdict


def extract_questions(path: Path) -> list:
    """Extract all questions from a training or eval file."""
    questions = []
    try:
        # Try JSONL first
        with open(path) as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    entry = json.loads(line)
                except json.JSONDecodeError:
                    continue

                # Training format: {"messages": [...]}
                msgs = entry.get("messages", [])
                for m in msgs:
                    if m.get("role") == "user":
                        questions.append({
                            "text": m.get("content", "").strip(),
                            "source": str(path.name),
                        })

                # Eval format: {"question": ...} or {"query": ...} or {"input": ...}
                for field in ("question", "query", "input", "prompt"):
                    if field in entry and entry[field]:
                        questions.append({
                            "text": str(entry[field]).strip(),
                            "source": str(path.name),
                        })
                        break
    except Exception:
        pass

    # Try JSON array format
    if not questions:
        try:
            data = json.loads(path.read_text())
            if isinstance(data, list):
                for entry in data:
                    if isinstance(entry, dict):
                        q = entry.get("question") or entry.get("input") or entry.get("prompt") or ""
                        if q:
                            questions.append({"text": q.strip(), "source": str(path.name)})
        except Exception:
            pass

    return questions


def normalize(text: str) -> str:
    """Normalize text for comparison."""
    text = text.lower().strip()
    text = re.sub(r'\s+', ' ', text)
    text = re.sub(r'[^\w\s]', '', text)
    return text


def check_contamination(train_questions: list, eval_questions: list, threshold: float = 0.85) -> list:
    """Find training questions that match eval questions."""

    def tokenize(text: str) -> set:
        return {w for w in normalize(text).split() if len(w) > 2}

    contaminated = []

    eval_tokens = [(eq, tokenize(eq["text"])) for eq in eval_questions]

    for tq in train_questions:
        tq_norm = normalize(tq["text"])
        tq_tokens = tokenize(tq["text"])

        if not tq_tokens:
            continue

        for eq, eq_tok in eval_tokens:
            # Exact match
            eq_norm = normalize(eq["text"])
            if tq_norm == eq_norm:
                contaminated.append({
                    "type": "exact",
                    "train_question": tq["text"][:100],
                    "eval_question": eq["text"][:100],
                    "train_source": tq["source"],
                    "eval_source": eq["source"],
                    "similarity": 1.0,
                })
                break

            # Near match
            if not eq_tok:
                continue
            jaccard = len(tq_tokens & eq_tok) / max(len(tq_tokens | eq_tok), 1)
            if jaccard >= threshold:
                contaminated.append({
                    "type": "near",
                    "train_question": tq["text"][:100],
                    "eval_question": eq["text"][:100],
                    "train_source": tq["source"],
                    "eval_source": eq["source"],
                    "similarity": round(jaccard, 3),
                })
                break

    return contaminated


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Check for training/eval contamination")
    parser.add_argument("--train", nargs="+",
                        default=["edith_master_train.jsonl", "edith_sharpened_train.jsonl"],
                        help="Training data files")
    parser.add_argument("--eval", nargs="+",
                        default=["eval/cases.jsonl", "eval/us_gov_goldset.json"],
                        help="Eval data files")
    parser.add_argument("--threshold", type=float, default=0.85,
                        help="Similarity threshold for near-match detection (default: 0.85)")
    args = parser.parse_args()

    root = Path(__file__).parent.parent

    # Load training questions
    train_questions = []
    for tf in args.train:
        tp = root / tf
        if tp.exists():
            qs = extract_questions(tp)
            train_questions.extend(qs)
            print(f"  Training: {tp.name} — {len(qs)} questions")

    # Load eval questions
    eval_questions = []
    for ef in args.eval:
        ep = root / ef
        if ep.exists():
            qs = extract_questions(ep)
            eval_questions.extend(qs)
            print(f"  Eval:     {ep.name} — {len(qs)} questions")

    if not train_questions:
        print("No training questions found.")
        sys.exit(1)
    if not eval_questions:
        print("No eval questions found.")
        sys.exit(1)

    print(f"\n  Checking {len(train_questions)} train × {len(eval_questions)} eval questions...")

    contaminated = check_contamination(train_questions, eval_questions, threshold=args.threshold)

    if contaminated:
        print(f"\n  ⚠️  CONTAMINATION DETECTED: {len(contaminated)} match(es)\n")
        for c in contaminated:
            print(f"  [{c['type'].upper()}] sim={c['similarity']}")
            print(f"    Train ({c['train_source']}): {c['train_question']}")
            print(f"    Eval  ({c['eval_source']}):  {c['eval_question']}")
            print()
    else:
        print(f"\n  ✅ No contamination detected (threshold={args.threshold})")


if __name__ == "__main__":
    main()
