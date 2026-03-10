#!/usr/bin/env python3
"""
Bulk converter: Anki CSV flashcards → Winnie training JSONL.
Handles two CSV formats:
  1. No header: deck_name, front, back, tags
  2. With header: Front, Back, Tags, Deck
Generates standard Q&A, reasoning chains, and follow-up decompositions.
"""
import csv
import json
import re
import sys
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server.prompts import SYSTEM_PROMPT

# ── HTML cleanup ─────────────────────────────────────────
def strip_html(text: str) -> str:
    """Remove HTML tags and clean whitespace."""
    text = re.sub(r'<br\s*/?>', '\n', text)
    text = re.sub(r'<b>(.*?)</b>', r'\1', text, flags=re.DOTALL)
    text = re.sub(r'<i>(.*?)</i>', r'\1', text, flags=re.DOTALL)
    text = re.sub(r'<u>(.*?)</u>', r'\1', text, flags=re.DOTALL)
    text = re.sub(r'<[^>]+>', '', text)
    text = re.sub(r'&amp;', '&', text)
    text = re.sub(r'&lt;', '<', text)
    text = re.sub(r'&gt;', '>', text)
    text = re.sub(r'&nbsp;', ' ', text)
    text = re.sub(r'&quot;', '"', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()

# ── CSV Parsing ──────────────────────────────────────────
def parse_csv(filepath: str) -> list[dict]:
    """Parse an Anki CSV into list of {front, back, tags, deck}."""
    cards = []
    with open(filepath, newline='', encoding='utf-8') as f:
        # Sniff for header
        sample = f.read(2048)
        f.seek(0)
        
        reader = csv.reader(f)
        # Skip empty leading rows
        first_row = None
        for row in reader:
            if any(c.strip() for c in row):
                first_row = row
                break
        if not first_row:
            return cards
        
        # Detect format
        first_lower = [c.strip().lower() for c in first_row]
        if 'front' in first_lower and 'back' in first_lower:
            # Headed format: Front, Back, Tags, Deck
            fi = first_lower.index('front')
            bi = first_lower.index('back')
            ti = first_lower.index('tags') if 'tags' in first_lower else None
            di = first_lower.index('deck') if 'deck' in first_lower else None
            
            for row in reader:
                if len(row) <= max(fi, bi):
                    continue
                cards.append({
                    'front': strip_html(row[fi]),
                    'back': strip_html(row[bi]),
                    'tags': row[ti].strip() if ti is not None and ti < len(row) else '',
                    'deck': row[di].strip() if di is not None and di < len(row) else Path(filepath).stem,
                })
        else:
            # Headerless format: deck_name, front, back, tags
            # But could also be: front, back (2-col minimal)
            ncols = len(first_row)
            if ncols >= 4:
                # deck_name, front, back, tags
                cards.append({
                    'front': strip_html(first_row[1]),
                    'back': strip_html(first_row[2]),
                    'tags': first_row[3].strip() if len(first_row) > 3 else '',
                    'deck': first_row[0].strip(),
                })
                for row in reader:
                    if len(row) < 3:
                        continue
                    cards.append({
                        'front': strip_html(row[1]),
                        'back': strip_html(row[2]),
                        'tags': row[3].strip() if len(row) > 3 else '',
                        'deck': row[0].strip(),
                    })
            elif ncols >= 2:
                # front, back
                cards.append({
                    'front': strip_html(first_row[0]),
                    'back': strip_html(first_row[1]),
                    'tags': '',
                    'deck': Path(filepath).stem,
                })
                for row in reader:
                    if len(row) < 2:
                        continue
                    cards.append({
                        'front': strip_html(row[0]),
                        'back': strip_html(row[1]),
                        'tags': '',
                        'deck': Path(filepath).stem,
                    })
    
    return cards

# ── Training format generators ───────────────────────────
def to_standard(card: dict) -> dict:
    """Standard Q&A pair."""
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": card['front']},
            {"role": "assistant", "content": card['back']}
        ]
    }

def to_reasoning(card: dict) -> dict:
    """Reasoning chain: restructures answer to show analytical scaffolding."""
    back = card['back']
    
    # Build a reasoning-structured version
    parts = []
    
    # Extract any research question
    rq_match = re.search(r'Research [Qq]uestion:\s*(.+?)(?:\n|$)', back)
    if rq_match:
        parts.append(f"Research Question: {rq_match.group(1).strip()}")
    
    # Extract theory/argument
    theory_match = re.search(r'(?:Theory|Argument|Main Argument):\s*(.+?)(?:\n(?=[A-Z])|$)', back, re.DOTALL)
    if theory_match:
        parts.append(f"Core Argument: {theory_match.group(1).strip()}")
    
    # Extract mechanism
    mech_match = re.search(r'(?:Mechanism|Causal Mechanism|Logic):\s*(.+?)(?:\n(?=[A-Z])|$)', back, re.DOTALL)
    if mech_match:
        parts.append(f"Causal Mechanism: {mech_match.group(1).strip()}")
    
    # Build reasoning version
    if parts:
        reasoning_answer = "Let me walk through this systematically.\n\n" + "\n\n".join(parts)
        
        # Add the full answer at the end
        reasoning_answer += f"\n\nIn full: {back}"
    else:
        # No structured fields found — use a simpler reasoning wrapper
        reasoning_answer = (
            f"Let me reason through this carefully.\n\n"
            f"The key points are as follows:\n\n{back}"
        )
    
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"Explain the analytical foundations: {card['front']}"},
            {"role": "assistant", "content": reasoning_answer}
        ]
    }

def to_followups(card: dict) -> list[dict]:
    """Generate mechanism/evidence/implication follow-up pairs."""
    results = []
    back = card['back']
    front = card['front']
    
    # Only generate follow-ups for cards with enough substance
    if len(back) < 100:
        return results
    
    # Mechanism question
    results.append({
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": f"What is the causal mechanism in {front}?"},
            {"role": "assistant", "content": back}
        ]
    })
    
    # Evidence question (if there's methods/data content)
    if any(kw in back.lower() for kw in ['data', 'method', 'finding', 'evidence', 'empiric', 'case stud']):
        results.append({
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"What evidence supports the argument in {front}?"},
                {"role": "assistant", "content": back}
            ]
        })
    
    # Critique question (if there's critique content)
    if any(kw in back.lower() for kw in ['critique', 'limitation', 'weakness', 'criticism', 'however']):
        results.append({
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"What are the critiques or limitations of {front}?"},
                {"role": "assistant", "content": back}
            ]
        })
    
    return results

# ── Main ─────────────────────────────────────────────────
def main():
    import argparse
    parser = argparse.ArgumentParser(description="Convert Anki CSVs to training JSONL")
    parser.add_argument("input_dir", help="Directory of Anki CSV files")
    parser.add_argument("--output-dir", default=str(ROOT / "training"), help="Output directory")
    parser.add_argument("--dry-run", action="store_true", help="Preview only")
    args = parser.parse_args()
    
    input_dir = Path(args.input_dir)
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    
    csv_files = sorted(input_dir.glob("*.csv"))
    if not csv_files:
        print(f"No CSV files found in {input_dir}")
        sys.exit(1)
    
    print(f"\n{'='*60}")
    print(f"  ANKI DECK BULK CONVERTER")
    print(f"  {len(csv_files)} decks found")
    print(f"{'='*60}\n")
    
    all_standard = []
    all_reasoning = []
    all_followups = []
    total_cards = 0
    
    for i, csv_file in enumerate(csv_files, 1):
        deck_name = csv_file.stem
        cards = parse_csv(str(csv_file))
        total_cards += len(cards)
        
        # Generate training examples
        standard = [to_standard(c) for c in cards]
        reasoning = [to_reasoning(c) for c in cards]
        followups = []
        for c in cards:
            followups.extend(to_followups(c))
        
        all_standard.extend(standard)
        all_reasoning.extend(reasoning)
        all_followups.extend(followups)
        
        pct = int((i / len(csv_files)) * 100)
        bar = '▓' * (pct // 5) + '░' * (20 - pct // 5)
        print(f"  [{bar}] {pct:3d}% | {deck_name}: {len(cards)} cards → {len(standard) + len(reasoning) + len(followups)} examples")
    
    print(f"\n{'─'*60}")
    print(f"  TOTALS")
    print(f"{'─'*60}")
    print(f"  Cards parsed:     {total_cards}")
    print(f"  Standard pairs:   {len(all_standard)}")
    print(f"  Reasoning chains: {len(all_reasoning)}")
    print(f"  Follow-ups:       {len(all_followups)}")
    total = len(all_standard) + len(all_reasoning) + len(all_followups)
    print(f"  ━━━━━━━━━━━━━━━━━━━")
    print(f"  TOTAL EXAMPLES:   {total}")
    
    if args.dry_run:
        print(f"\n  [DRY RUN — no files written]")
        # Show a preview
        if all_standard:
            print(f"\n  Preview (first card):")
            print(f"  Q: {all_standard[0]['messages'][1]['content'][:100]}...")
            print(f"  A: {all_standard[0]['messages'][2]['content'][:100]}...")
        return
    
    # Write output files
    expert_path = output_dir / "anki_all_expert.jsonl"
    reasoning_path = output_dir / "anki_all_reasoning.jsonl"
    followups_path = output_dir / "anki_all_followups.jsonl"
    
    with open(expert_path, 'w') as f:
        for ex in all_standard:
            f.write(json.dumps(ex) + '\n')
    
    with open(reasoning_path, 'w') as f:
        for ex in all_reasoning:
            f.write(json.dumps(ex) + '\n')
    
    with open(followups_path, 'w') as f:
        for ex in all_followups:
            f.write(json.dumps(ex) + '\n')
    
    print(f"\n  ✅ Files written:")
    print(f"     {expert_path.name}: {len(all_standard)} examples")
    print(f"     {reasoning_path.name}: {len(all_reasoning)} examples")
    print(f"     {followups_path.name}: {len(all_followups)} examples")
    print(f"\n  📊 Total: {total} training examples from {total_cards} flashcards across {len(csv_files)} decks")
    print()

if __name__ == "__main__":
    main()
