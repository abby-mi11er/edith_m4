#!/usr/bin/env python3
"""
Daily Annotation Tool

Interactive CLI that presents questions for you to answer in your own words.
Your answers become the highest-quality training data (quality_tier: human).

Usage:
    python3 scripts/annotate_daily.py              # 5 random benchmark questions
    python3 scripts/annotate_daily.py --count 10   # 10 questions
    python3 scripts/annotate_daily.py --corrections # Review thumbs-down feedback
"""
import os
import sys
import json
import random
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass


def load_benchmark_questions() -> list:
    """Load questions from eval benchmark."""
    try:
        from scripts.eval_benchmark import BENCHMARK_QUESTIONS
        return [q["question"] for q in BENCHMARK_QUESTIONS]
    except ImportError:
        return [
            "What are the major causes of political polarization in the United States?",
            "Compare modernization theory and distributive approaches to democratization.",
            "What is Esping-Andersen's welfare state typology and how has it been critiqued?",
            "How does party identification function as a social identity?",
            "Explain the paradox of voter turnout and the rational choice critique.",
        ]


def load_feedback_negatives() -> list:
    """Load thumbs-down responses that need corrections."""
    neg_path = ROOT / "edith_feedback_negatives.jsonl"
    if not neg_path.exists():
        return []
    negatives = []
    with open(neg_path) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
                if not item.get("correction"):  # Only show uncorrected ones
                    negatives.append(item)
            except json.JSONDecodeError:
                continue
    return negatives


def save_human_pair(question: str, answer: str):
    """Save a human-authored training pair."""
    pair = {
        "messages": [
            {"role": "system", "content": (
                "You are Winnie, an expert research assistant built by Edith. "
                "Answer the user's question using ONLY the provided context or your training data. "
                "Always cite sources using [S#] tags or document references when available. "
                "Be precise, factual, and concise."
            )},
            {"role": "user", "content": question},
            {"role": "assistant", "content": answer},
        ],
        "quality_tier": "human",
        "annotated_at": datetime.utcnow().isoformat(),
    }
    out_path = ROOT / "edith_human_train.jsonl"
    with open(out_path, "a") as f:
        f.write(json.dumps(pair) + "\n")
    return out_path


def run_annotation(count: int = 5):
    """Present questions for annotation."""
    questions = load_benchmark_questions()
    random.shuffle(questions)
    questions = questions[:count]
    
    print("╔══════════════════════════════════════════════════╗")
    print("║    ✍️  Daily Annotation Tool                     ║")
    print("╚══════════════════════════════════════════════════╝")
    print()
    print(f"  {count} questions to answer in your own words.")
    print("  Your answers become premium training data (3x weight).")
    print("  Type 'skip' to skip, 'quit' to stop early.")
    print()
    
    completed = 0
    for i, q in enumerate(questions):
        print(f"  ┌─ Question {i+1}/{count} ─────────────────────────")
        print(f"  │  {q}")
        print(f"  └────────────────────────────────────────────")
        print()
        
        # Collect multi-line answer
        print("  Your answer (enter a blank line to finish):")
        lines = []
        while True:
            try:
                line = input("  > ")
            except (EOFError, KeyboardInterrupt):
                print("\n  Stopping.")
                break
            
            if line.strip().lower() == "quit":
                print(f"\n  ✅ Saved {completed} annotations to edith_human_train.jsonl")
                return
            if line.strip().lower() == "skip":
                print("  (skipped)\n")
                break
            if line.strip() == "":
                if lines:
                    break  # Empty line after content = done
                continue  # Ignore leading empty lines
            lines.append(line)
        
        if not lines:
            continue
        
        answer = "\n".join(lines)
        if len(answer.strip()) < 30:
            print("  ⚠️  Too short (need 30+ chars), skipping.\n")
            continue
        
        out_path = save_human_pair(q, answer.strip())
        completed += 1
        print(f"  ✓ Saved ({completed} so far)\n")
    
    print(f"\n  ✅ Done! {completed} annotations saved to edith_human_train.jsonl")
    print("     Run `python3 scripts/build_master_training.py` to include in next fine-tune.")


def run_corrections():
    """Review thumbs-down feedback and provide corrections."""
    negatives = load_feedback_negatives()
    if not negatives:
        print("  No uncorrected feedback to review. All clean! 🎉")
        return
    
    print("╔══════════════════════════════════════════════════╗")
    print("║    🔧 Correction Mode                           ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  {len(negatives)} responses flagged as bad. Write corrections.")
    print("  Type 'skip' to skip, 'quit' to stop.\n")
    
    completed = 0
    for i, neg in enumerate(negatives):
        print(f"  ┌─ Flagged {i+1}/{len(negatives)} ─────────────────────")
        print(f"  │  Q: {neg.get('question', 'N/A')[:100]}")
        print(f"  │  Bad answer: {neg.get('answer', 'N/A')[:200]}...")
        print(f"  └────────────────────────────────────────────")
        print()
        print("  Your corrected answer (blank line to finish):")
        
        lines = []
        while True:
            try:
                line = input("  > ")
            except (EOFError, KeyboardInterrupt):
                print("\n  Stopping.")
                return
            if line.strip().lower() == "quit":
                break
            if line.strip().lower() == "skip":
                print("  (skipped)\n")
                break
            if line.strip() == "" and lines:
                break
            if line.strip():
                lines.append(line)
        
        if not lines:
            continue
        
        answer = "\n".join(lines)
        if len(answer.strip()) < 30:
            print("  ⚠️  Too short, skipping.\n")
            continue
        
        save_human_pair(neg.get("question", ""), answer.strip())
        completed += 1
        print(f"  ✓ Correction saved ({completed})\n")
    
    print(f"\n  ✅ {completed} corrections saved.")


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Daily annotation tool for Winnie training data")
    parser.add_argument("--count", type=int, default=5, help="Number of questions to present")
    parser.add_argument("--corrections", action="store_true", help="Review and correct flagged bad answers")
    args = parser.parse_args()
    
    if args.corrections:
        run_corrections()
    else:
        run_annotation(args.count)


if __name__ == "__main__":
    main()
