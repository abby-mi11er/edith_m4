#!/usr/bin/env python3
"""
Master Training Script: Merge ALL eval datasets into one JSONL for fine-tuning.
Handles multiple input formats (Q/A pairs, Gold-Set bundles, raw cases).
"""
import json
import random
import hashlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from server.prompts import SYSTEM_PROMPT

def convert_qa_pair(item):
    """Convert a simple {question, answer} or {question} item."""
    question = item.get("question", "")
    answer = item.get("answer", item.get("gold_answer", ""))
    doc_hint = item.get("doc_hint", "")
    
    if not question:
        return None
    
    user_content = question
    if doc_hint:
        user_content = f"[Context: {doc_hint}]\n{question}"
    
    # If no gold answer, use the question itself as a self-contained Q+A
    if not answer and "?" in question:
        # These are Q+A pairs where the answer is embedded after the ?
        parts = question.split("?", 1)
        if len(parts) == 2 and len(parts[1].strip()) > 10:
            user_content = parts[0].strip() + "?"
            if doc_hint:
                user_content = f"[Context: {doc_hint}]\n{user_content}"
            answer = parts[1].strip()
    
    if not answer:
        return None
    
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": answer}
        ]
    }

def load_jsonl(path):
    """Load a JSONL file, skipping blank lines."""
    items = []
    for line in path.read_text().splitlines():
        line = line.strip()
        if line:
            try:
                items.append(json.loads(line))
            except json.JSONDecodeError:
                pass
    return items

def main():
    eval_dir = Path("eval")
    
    # Files to process as Q/A pairs
    qa_files = [
        "institutions_training_cases.jsonl",
        "dissertation_training_cases.jsonl",
        "combined_training_cases.jsonl",
        "hallucination_traps.jsonl",
        "bibliography_cases.jsonl",
        "bibliography_cases_full.jsonl",
        "synthetic_cases.jsonl",
        "cases.jsonl",
        "combined_manual_cases.jsonl",
    ]
    
    all_entries = []
    
    # 1. Process Q/A files from eval/
    for fname in qa_files:
        fpath = eval_dir / fname
        if not fpath.exists():
            continue
        items = load_jsonl(fpath)
        converted = 0
        for item in items:
            entry = convert_qa_pair(item)
            if entry:
                all_entries.append(entry)
                converted += 1
        print(f"  {fname}: {converted}/{len(items)} converted")
    
    # 2. Load existing ontology training data
    ontology_path = Path("edith_ontology_train.jsonl")
    if ontology_path.exists():
        items = load_jsonl(ontology_path)
        all_entries.extend(items)
        print(f"  edith_ontology_train.jsonl: {len(items)} ontology examples")
    
    # 3. Load QA gold set (already converted)
    qa_path = Path("edith_qa_train.jsonl")
    if qa_path.exists():
        items = load_jsonl(qa_path)
        all_entries.extend(items)
        print(f"  edith_qa_train.jsonl: {len(items)} QA gold examples")

    # 4. Load sharpened training data (dual-brain consensus)
    sharp_path = Path("edith_sharpened_train.jsonl")
    if sharp_path.exists():
        items = load_jsonl(sharp_path)
        all_entries.extend(items)
        print(f"  edith_sharpened_train.jsonl: {len(items)} sharpened examples")

    # 4b. Auto-load all remaining edith_*_train.jsonl files
    already_loaded = {"edith_ontology_train.jsonl", "edith_qa_train.jsonl",
                      "edith_sharpened_train.jsonl", "edith_master_train.jsonl"}
    for extra in sorted(Path(".").glob("edith_*_train.jsonl")):
        if extra.name in already_loaded:
            continue
        items = load_jsonl(extra)
        loaded = 0
        for item in items:
            if "messages" in item:
                all_entries.append(item)
                loaded += 1
            else:
                entry = convert_qa_pair(item)
                if entry:
                    all_entries.append(entry)
                    loaded += 1
        if loaded:
            print(f"  {extra.name}: {loaded} examples")

    # 5. Load pre-formatted training data from training/ directory
    training_dir = Path("training")
    if training_dir.is_dir():
        for tfile in sorted(training_dir.glob("*.jsonl")):
            items = load_jsonl(tfile)
            loaded = 0
            for item in items:
                if "messages" in item:
                    all_entries.append(item)
                    loaded += 1
                else:
                    entry = convert_qa_pair(item)
                    if entry:
                        all_entries.append(entry)
                        loaded += 1
            if loaded:
                print(f"  training/{tfile.name}: {loaded} examples")
    
    # 4. Deduplicate by user message content
    seen = set()
    unique = []
    for entry in all_entries:
        user_msg = entry["messages"][1]["content"][:200]
        if user_msg not in seen:
            seen.add(user_msg)
            unique.append(entry)
    
    # 4b. Tiered data weighting — duplicate high-quality pairs
    # Human-authored > feedback corrections > feedback positive > sharpened > mined > synthetic
    TIER_WEIGHTS = {
        "human_expert": 3,
        "human_expert_reasoning": 3,
        "human": 3,
        "human_correction": 2,
        "feedback_positive": 2,
        "sharpened_contrastive": 2,
        "gold_reviewed": 2,
        "sharpened": 1,
        "mined": 1,
        "mined_verified": 1,
        "synthetic": 1,
        "synthetic_base": 1,
    }
    
    tier_counts = {}
    weighted = []
    for entry in unique:
        tier = entry.get("quality_tier", "synthetic")
        tier_counts[tier] = tier_counts.get(tier, 0) + 1
        weight = TIER_WEIGHTS.get(tier, 1)
        for _ in range(weight):
            weighted.append(entry)
    
    # Print tier distribution
    print(f"\n  Tier distribution (after dedup):")
    for tier, count in sorted(tier_counts.items(), key=lambda x: -x[1]):
        weight = TIER_WEIGHTS.get(tier, 1)
        print(f"    {tier:25s} {count:4d} examples × {weight}x = {count * weight:4d} weighted")
    print(f"    {'TOTAL':25s} {len(unique):4d} unique   → {len(weighted):4d} weighted")
    
    # 5. Curriculum ordering (if --curriculum flag)
    # Phase 1: Style/identity — short examples that teach voice and persona
    # Phase 2: Factual knowledge — ontology, definitions, factual Q&A
    # Phase 3: RAG examples — longer answers with source citations [S#]
    use_curriculum = "--curriculum" in sys.argv
    
    if use_curriculum:
        print(f"\n  📚 Applying curriculum ordering (style → factual → RAG)")
        
        def curriculum_phase(entry: dict) -> int:
            """Classify entry into curriculum phase."""
            msgs = entry.get("messages", [])
            asst = msgs[2].get("content", "") if len(msgs) > 2 else ""
            tier = entry.get("quality_tier", "")
            
            # Phase 0: Human-authored style examples (identity/voice)
            if tier in ("human", "human_correction"):
                return 0
            
            # Phase 2: RAG examples with citations
            if "[S" in asst or "(S" in asst:
                return 2
            
            # Phase 1: Factual knowledge (no citations, but substantive)
            return 1
        
        weighted.sort(key=curriculum_phase)
        phase_counts = {}
        for entry in weighted:
            p = curriculum_phase(entry)
            phase_counts[p] = phase_counts.get(p, 0) + 1
        phase_names = {0: "Style/Identity", 1: "Factual Knowledge", 2: "RAG w/ Citations"}
        for p in sorted(phase_counts):
            print(f"    Phase {p} ({phase_names.get(p, '?')}): {phase_counts[p]} examples")
    else:
        random.seed(42)
        random.shuffle(weighted)
    
    # 5b. Validation split (~12% holdout)
    VAL_RATIO = 0.12
    
    if use_curriculum:
        # For curriculum: take validation from each phase proportionally
        val_set = []
        train_set = []
        random.seed(42)
        for entry in weighted:
            if random.random() < VAL_RATIO:
                val_set.append(entry)
            else:
                train_set.append(entry)
    else:
        val_count = max(1, int(len(weighted) * VAL_RATIO))
        val_set = weighted[:val_count]
        train_set = weighted[val_count:]
    
    # 6. Save master training file
    master_path = Path("edith_master_train.jsonl")
    with open(master_path, "w") as f:
        for entry in train_set:
            f.write(json.dumps(entry) + "\n")
    
    # 7. Save validation file
    val_path = Path("edith_master_val.jsonl")
    with open(val_path, "w") as f:
        for entry in val_set:
            f.write(json.dumps(entry) + "\n")
    
    # 8. Save versioned snapshot
    snapshot_dir = Path("eval") / "training_snapshots"
    snapshot_dir.mkdir(parents=True, exist_ok=True)
    from datetime import datetime
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    snapshot_path = snapshot_dir / f"master_{ts}.jsonl"
    import shutil
    shutil.copy2(master_path, snapshot_path)
    
    print(f"\n{'='*50}")
    print(f"MASTER TRAINING FILE: {master_path}")
    print(f"  Training examples:   {len(train_set)}")
    print(f"  Validation examples: {len(val_set)} ({VAL_RATIO*100:.0f}% holdout)")
    print(f"  Total unique:        {len(unique)}")
    print(f"  Curriculum:          {'✅ enabled' if use_curriculum else '❌ random shuffle'}")
    print(f"  Train file size:     {master_path.stat().st_size:,} bytes")
    print(f"  Val file size:       {val_path.stat().st_size:,} bytes")
    print(f"  Snapshot saved to:   {snapshot_path}")

if __name__ == "__main__":
    main()

