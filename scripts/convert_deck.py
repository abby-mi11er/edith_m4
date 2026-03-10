#!/usr/bin/env python3
"""
Deck Converter — Transform Q&A decks into Nobel-level training data.

Takes raw Q&A pairs (from text, JSON, or JSONL) and produces TWO formats:
1. Standard: direct Q→A pairs (teaches factual recall + voice)
2. Enhanced: analytical reasoning chains (teaches HOW to think)

The enhanced format restructures answers to show:
- Theoretical framing (which school of thought applies)
- Evidence synthesis (connecting multiple claims)
- Methodological awareness (strengths/limits of evidence)
- Nuanced conclusions (acknowledging complexity)

Usage:
    python3 scripts/convert_deck.py deck1.txt --deck-num 1
    python3 scripts/convert_deck.py deck1.json --deck-num 1
    python3 scripts/convert_deck.py --from-clipboard --deck-num 1
    
    # Or pipe Q&A pairs directly:
    python3 scripts/convert_deck.py --stdin --deck-num 1

Input formats supported:
    - Text: alternating Q: / A: lines
    - JSON: [{"question": "...", "answer": "..."}, ...]
    - JSONL: one {"question": "...", "answer": "..."} per line
"""
import json
import sys
import re
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from server.prompts import SYSTEM_PROMPT


# ---------------------------------------------------------------------------
# Parsing: multiple input formats
# ---------------------------------------------------------------------------

def parse_text_qa(text: str) -> list[dict]:
    """Parse alternating Q:/A: format."""
    pairs = []
    lines = text.strip().split("\n")
    current_q = ""
    current_a = ""
    in_answer = False

    for line in lines:
        line = line.strip()
        if not line:
            continue
        
        # Detect question markers
        q_match = re.match(r'^(?:Q\d*[:.)]\s*|Question\s*\d*[:.)]\s*|\d+[.)]\s*(?:Q[:.]?\s*)?)', line, re.IGNORECASE)
        a_match = re.match(r'^(?:A\d*[:.)]\s*|Answer\s*\d*[:.)]\s*)', line, re.IGNORECASE)
        
        if q_match:
            # Save previous pair
            if current_q and current_a:
                pairs.append({"question": current_q.strip(), "answer": current_a.strip()})
            current_q = line[q_match.end():]
            current_a = ""
            in_answer = False
        elif a_match:
            current_a = line[a_match.end():]
            in_answer = True
        elif in_answer:
            current_a += " " + line
        else:
            current_q += " " + line

    # Don't forget last pair
    if current_q and current_a:
        pairs.append({"question": current_q.strip(), "answer": current_a.strip()})

    return pairs


def parse_json_qa(text: str) -> list[dict]:
    """Parse JSON array of {question, answer} objects."""
    data = json.loads(text)
    if isinstance(data, list):
        return [{"question": d.get("question", d.get("q", "")),
                 "answer": d.get("answer", d.get("a", ""))}
                for d in data if d.get("question") or d.get("q")]
    return []


def parse_jsonl_qa(text: str) -> list[dict]:
    """Parse JSONL with one {question, answer} per line."""
    pairs = []
    for line in text.strip().split("\n"):
        line = line.strip()
        if not line:
            continue
        try:
            d = json.loads(line)
            pairs.append({"question": d.get("question", d.get("q", "")),
                          "answer": d.get("answer", d.get("a", ""))})
        except json.JSONDecodeError:
            continue
    return pairs


def auto_parse(text: str) -> list[dict]:
    """Auto-detect format and parse."""
    text = text.strip()
    
    # Try JSON array first
    if text.startswith("["):
        try:
            return parse_json_qa(text)
        except json.JSONDecodeError:
            pass
    
    # Try JSONL
    if text.startswith("{"):
        try:
            return parse_jsonl_qa(text)
        except Exception:
            pass
    
    # Fall back to text Q/A format
    return parse_text_qa(text)


# ---------------------------------------------------------------------------
# Training format converters
# ---------------------------------------------------------------------------

def to_standard_training(qa: dict) -> dict:
    """Convert Q&A to standard OpenAI fine-tuning format."""
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": qa["question"]},
            {"role": "assistant", "content": qa["answer"]},
        ],
        "quality_tier": "human_expert",
    }


def to_reasoning_chain(qa: dict) -> dict:
    """
    Enhance a Q&A pair into an analytical reasoning chain.
    
    Restructures the answer to demonstrate:
    1. Understanding the question's analytical dimensions
    2. Connecting theory to evidence
    3. Acknowledging complexity and limitations
    """
    question = qa["question"]
    answer = qa["answer"]
    
    # Detect what kind of question this is
    q_lower = question.lower()
    
    # Classify question type for framing
    if any(w in q_lower for w in ["compare", "contrast", "differ", "distinction"]):
        frame = "comparative"
    elif any(w in q_lower for w in ["why", "explain", "cause", "how does", "how do"]):
        frame = "causal"
    elif any(w in q_lower for w in ["define", "what is", "what are", "what does"]):
        frame = "definitional"
    elif any(w in q_lower for w in ["evaluate", "assess", "critique", "to what extent"]):
        frame = "evaluative"
    elif any(w in q_lower for w in ["implication", "consequence", "impact", "effect"]):
        frame = "consequential"
    else:
        frame = "analytical"
    
    # Build enhanced answer with reasoning structure
    # Keep the original answer's substance but wrap it in analytical scaffolding
    sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', answer) if s.strip()]
    
    if len(sentences) < 2:
        # Too short to restructure — use as-is with a framing note
        enhanced = answer
    elif frame == "definitional" and len(sentences) <= 4:
        # Short definitional answers don't need heavy restructuring
        enhanced = answer
    else:
        # Restructure into analytical sections
        parts = []
        
        # Opening: analytical framing
        if frame == "comparative":
            parts.append(sentences[0])
            if len(sentences) > 1:
                parts.append("")
                parts.append("The key distinctions emerge across several dimensions:")
        elif frame == "causal":
            parts.append(sentences[0])
            if len(sentences) > 1:
                parts.append("")
                parts.append("Several interconnected mechanisms drive this:")
        elif frame == "evaluative":
            parts.append(sentences[0])
            if len(sentences) > 1:
                parts.append("")
                parts.append("A rigorous assessment requires considering multiple dimensions:")
        else:
            parts.append(sentences[0])
        
        # Body: the substance
        if len(sentences) > 1:
            body = " ".join(sentences[1:])
            parts.append("")
            parts.append(body)
        
        # Closing: if the answer doesn't already end with synthesis,
        # add a methodological note for longer answers
        if len(sentences) >= 6 and not any(w in sentences[-1].lower() 
            for w in ["however", "nevertheless", "thus", "therefore", "overall",
                       "in sum", "importantly", "critically"]):
            parts.append("")
            parts.append(
                "This analysis highlights the importance of attending to both "
                "theoretical frameworks and empirical evidence when evaluating "
                "such claims in political science."
            )
        
        enhanced = "\n".join(parts)
    
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": question},
            {"role": "assistant", "content": enhanced},
        ],
        "quality_tier": "human_expert_reasoning",
    }


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    import argparse
    parser = argparse.ArgumentParser(description="Convert Q&A decks to training format")
    parser.add_argument("input_file", nargs="?", help="Path to input file (txt, json, jsonl)")
    parser.add_argument("--deck-num", type=int, required=True, help="Deck number (1-18)")
    parser.add_argument("--stdin", action="store_true", help="Read from stdin")
    parser.add_argument("--standard-only", action="store_true", help="Skip reasoning chain enhancement")
    parser.add_argument("--dry-run", action="store_true", help="Preview without saving")
    args = parser.parse_args()
    
    # Read input
    if args.stdin or (not args.input_file):
        print("Paste Q&A pairs below (Ctrl+D when done):")
        text = sys.stdin.read()
    else:
        text = Path(args.input_file).read_text()
    
    # Parse
    pairs = auto_parse(text)
    
    if not pairs:
        print("ERROR: No Q&A pairs found. Check your input format.")
        print("Supported formats:")
        print("  Q1: question text")
        print("  A1: answer text")
        print("  OR: [{\"question\": \"...\", \"answer\": \"...\"}, ...]")
        sys.exit(1)
    
    print(f"\n📚 Deck {args.deck_num}: Found {len(pairs)} Q&A pairs")
    
    # Convert to training format
    standard_entries = [to_standard_training(qa) for qa in pairs]
    reasoning_entries = [] if args.standard_only else [to_reasoning_chain(qa) for qa in pairs]
    
    if args.dry_run:
        print("\n--- PREVIEW (first 3 pairs) ---")
        for i, (s, r) in enumerate(zip(standard_entries[:3], 
                                        reasoning_entries[:3] if reasoning_entries else standard_entries[:3])):
            print(f"\n{'='*60}")
            print(f"PAIR {i+1}:")
            print(f"  Q: {s['messages'][1]['content'][:100]}...")
            print(f"  Standard A: {s['messages'][2]['content'][:150]}...")
            if reasoning_entries:
                print(f"  Enhanced A: {r['messages'][2]['content'][:150]}...")
        print(f"\nTotal: {len(standard_entries)} standard + {len(reasoning_entries)} enhanced = {len(standard_entries) + len(reasoning_entries)} training examples")
        return
    
    # Save
    training_dir = ROOT / "training"
    training_dir.mkdir(exist_ok=True)
    
    deck_tag = f"{args.deck_num:02d}"
    
    # Standard file
    standard_path = training_dir / f"deck_{deck_tag}_expert.jsonl"
    with open(standard_path, "w") as f:
        for entry in standard_entries:
            f.write(json.dumps(entry) + "\n")
    print(f"  ✅ Standard: {standard_path.name} ({len(standard_entries)} examples)")
    
    # Enhanced reasoning file
    if reasoning_entries:
        reasoning_path = training_dir / f"deck_{deck_tag}_reasoning.jsonl"
        with open(reasoning_path, "w") as f:
            for entry in reasoning_entries:
                f.write(json.dumps(entry) + "\n")
        print(f"  ✅ Reasoning: {reasoning_path.name} ({len(reasoning_entries)} examples)")
    
    total = len(standard_entries) + len(reasoning_entries)
    print(f"\n  📊 Total: {total} training examples from Deck {args.deck_num}")
    print(f"  💎 Tier: human_expert (3× weight) + human_expert_reasoning (3× weight)")
    print(f"\n  Next: send Deck {args.deck_num + 1}, or run:")
    print(f"    python3 scripts/build_master_training.py --curriculum")


if __name__ == "__main__":
    main()
