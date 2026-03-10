#!/usr/bin/env python3
"""
Direct converter for PEC flashcard format → Winnie training JSONL.
Parses FRONT/BACK cards, strips HTML, creates standard + reasoning pairs.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server.prompts import SYSTEM_PROMPT


def strip_html(text: str) -> str:
    """Remove HTML tags and clean whitespace."""
    text = re.sub(r'<br\s*/?>', '\n', text)
    text = re.sub(r'<b>(.*?)</b>', r'\1', text)
    text = re.sub(r'<i>(.*?)</i>', r'\1', text)
    text = re.sub(r'<[^>]+>', '', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def parse_pec_deck(text: str) -> list[dict]:
    """Parse PEC flashcard format into Q&A pairs."""
    # Split on [PEC:N] markers
    cards = re.split(r'\[PEC:\d+\]', text)
    pairs = []
    
    for card in cards:
        card = card.strip()
        if not card:
            continue
        
        # Extract FRONT and BACK
        front_match = re.search(r'FRONT:\s*\n?(.*?)(?=BACK:)', card, re.DOTALL)
        back_match = re.search(r'BACK:\s*\n?(.*?)(?:----|\Z)', card, re.DOTALL)
        
        if not front_match or not back_match:
            continue
        
        front_raw = strip_html(front_match.group(1).strip())
        back_raw = strip_html(back_match.group(1).strip())
        
        # Parse author and title from front
        lines = [l.strip() for l in front_raw.split('\n') if l.strip()]
        if len(lines) >= 2:
            author = lines[0]  # e.g., "Acemoglu & Robinson (2006)"
            title = lines[1]    # e.g., "Economic Origins of Dictatorship and Democracy"
        elif lines:
            author = lines[0]
            title = ""
        else:
            continue
        
        # Build the question as a scholar would ask it
        question = f"What is the main argument and contribution of {author}" 
        if title:
            question += f" in \"{title}\""
        question += "?"
        
        # Clean back content for answer
        answer = back_raw
        
        pairs.append({
            "question": question,
            "answer": answer,
            "author": author,
            "title": title,
        })
    
    return pairs


def to_standard(qa: dict) -> dict:
    """Standard training format."""
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": qa["question"]},
            {"role": "assistant", "content": qa["answer"]},
        ],
        "quality_tier": "human_expert",
    }


def to_reasoning(qa: dict) -> dict:
    """Enhanced reasoning chain format."""
    answer = qa["answer"]
    
    # Parse structured sections from the answer
    sections = {}
    current_section = "main"
    sections[current_section] = []
    
    for line in answer.split('\n'):
        # Match section headers like "Research question:", "Theory:", "Finding:", etc.
        header_match = re.match(r'^(Research question|Theory|Argument|Finding|Mechanism|Evidence|Critique|Implication|Evidence):\s*(.*)', line)
        if header_match:
            current_section = header_match.group(1).lower()
            rest = header_match.group(2).strip()
            if rest:
                sections.setdefault(current_section, []).append(rest)
        else:
            sections.setdefault(current_section, []).append(line)
    
    # Build enhanced answer with analytical scaffolding
    enhanced_parts = []
    
    # Core argument/finding/theory
    for key in ["research question", "theory", "argument", "finding", "critique"]:
        if key in sections and sections[key]:
            text = ' '.join(s for s in sections[key] if s.strip())
            if text.strip():
                enhanced_parts.append(text.strip())
                break
    
    # Mechanism — the HOW
    if "mechanism" in sections:
        mech = ' '.join(s for s in sections["mechanism"] if s.strip())
        if mech.strip():
            enhanced_parts.append("")
            enhanced_parts.append(f"The causal mechanism operates as follows: {mech.strip()}")
    
    # Evidence — the WHAT supports it
    if "evidence" in sections:
        ev = ' '.join(s for s in sections["evidence"] if s.strip())
        if ev.strip():
            enhanced_parts.append("")
            enhanced_parts.append(f"Empirically, {ev.strip()}")
    
    # Implication — the SO WHAT
    if "implication" in sections:
        imp = ' '.join(s for s in sections["implication"] if s.strip())
        if imp.strip():
            enhanced_parts.append("")
            enhanced_parts.append(f"The broader implication is significant: {imp.strip()}")
    
    # If we couldn't parse sections well, use original
    enhanced = '\n'.join(enhanced_parts) if len(enhanced_parts) > 1 else answer
    
    # Add synthesis prompt for multi-concept answers
    if qa.get("author"):
        enhanced += f"\n\nThis work by {qa['author']} represents a significant contribution to the field and should be understood in dialogue with related theoretical traditions."
    
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": qa["question"]},
            {"role": "assistant", "content": enhanced},
        ],
        "quality_tier": "human_expert_reasoning",
    }


def to_followup_pairs(qa: dict) -> list[dict]:
    """
    Generate follow-up Q&A pairs from a single card.
    A Nobel laureate can answer from multiple angles.
    """
    pairs = []
    answer = qa["answer"]
    author = qa.get("author", "")
    
    # 1. Mechanism question
    if "mechanism" in answer.lower() or "Mechanism:" in answer:
        mech_match = re.search(r'Mechanism:\s*(.*?)(?=\n[A-Z]|\Z)', answer, re.DOTALL)
        if mech_match:
            pairs.append({
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"What is the causal mechanism in {author}'s argument?"},
                    {"role": "assistant", "content": mech_match.group(1).strip()},
                ],
                "quality_tier": "human_expert",
            })
    
    # 2. Implication question
    if "implication" in answer.lower() or "Implication:" in answer:
        imp_match = re.search(r'Implication:\s*(.*?)(?=\n[A-Z]|\Z)', answer, re.DOTALL)
        if imp_match:
            pairs.append({
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"What are the policy implications of {author}'s work?"},
                    {"role": "assistant", "content": imp_match.group(1).strip()},
                ],
                "quality_tier": "human_expert",
            })
    
    # 3. Evidence question
    if "evidence" in answer.lower() or "Evidence:" in answer:
        ev_match = re.search(r'Evidence:\s*(.*?)(?=\n[A-Z]|\Z)', answer, re.DOTALL)
        if ev_match:
            pairs.append({
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": f"What evidence does {author} use to support their argument?"},
                    {"role": "assistant", "content": ev_match.group(1).strip()},
                ],
                "quality_tier": "human_expert",
            })
    
    return pairs


def main():
    # Read the deck from stdin or file
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("input_file", help="Path to PEC deck text file")
    parser.add_argument("--deck-num", type=int, required=True)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    
    text = Path(args.input_file).read_text()
    pairs = parse_pec_deck(text)
    
    print(f"\n📚 Deck {args.deck_num}: Parsed {len(pairs)} flashcards")
    
    # Convert
    standard = [to_standard(qa) for qa in pairs]
    reasoning = [to_reasoning(qa) for qa in pairs]
    followups = []
    for qa in pairs:
        followups.extend(to_followup_pairs(qa))
    
    if args.dry_run:
        for i, (s, r) in enumerate(zip(standard[:3], reasoning[:3])):
            print(f"\n{'='*60}")
            print(f"Card {i+1}: {s['messages'][1]['content'][:80]}")
            print(f"  Standard ({len(s['messages'][2]['content'])} chars)")
            print(f"  Reasoning ({len(r['messages'][2]['content'])} chars)")
        print(f"\nTotal: {len(standard)} standard + {len(reasoning)} reasoning + {len(followups)} follow-ups = {len(standard) + len(reasoning) + len(followups)}")
        return
    
    # Save
    training_dir = ROOT / "training"
    training_dir.mkdir(exist_ok=True)
    tag = f"{args.deck_num:02d}"
    
    # Standard
    std_path = training_dir / f"deck_{tag}_expert.jsonl"
    with open(std_path, "w") as f:
        for entry in standard:
            f.write(json.dumps(entry) + "\n")
    
    # Reasoning
    reas_path = training_dir / f"deck_{tag}_reasoning.jsonl"
    with open(reas_path, "w") as f:
        for entry in reasoning:
            f.write(json.dumps(entry) + "\n")
    
    # Follow-ups
    if followups:
        fu_path = training_dir / f"deck_{tag}_followups.jsonl"
        with open(fu_path, "w") as f:
            for entry in followups:
                f.write(json.dumps(entry) + "\n")
    
    total = len(standard) + len(reasoning) + len(followups)
    print(f"  ✅ Standard:  {std_path.name} ({len(standard)} examples)")
    print(f"  ✅ Reasoning: {reas_path.name} ({len(reasoning)} examples)")
    if followups:
        print(f"  ✅ Follow-ups: {fu_path.name} ({len(followups)} examples)")
    print(f"\n  📊 Total: {total} training examples from Deck {args.deck_num}")


if __name__ == "__main__":
    main()
