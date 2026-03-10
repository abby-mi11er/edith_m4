
"""
Script: generate_ontology_training_data.py
Purpose: Create a Fine-Tuning Dataset (SFT) for "Winnie".
Input: Local Library PDF Text
Output: edith_ontology_train.jsonl (User/Assistant Pairs)

Method:
1. Load Papers (from papers.json or raw scan)
2. Extract snippet (Abstract or Introduction)
3. GENERATE synthetic ground truth using a strong heuristic or LLM call (simulated here with heuristic).
4. Format as Chat format for SFT:
   User: "Extract claims and experiments from this text..."
   Assistant: { "claims": [...], "experiments": [...] }
"""
import json
import os
import random
import re
from pathlib import Path
from pipelines.utils import load_env, read_doc_text, clean_text
from pipelines.extract_entities import extract_claims_regex as extract_claims, extract_experiments_regex as extract_experiments

def build_system_prompt():
    return (
        "You are Winnie, an advanced academic research agent. "
        "Your goal is to extract structured knowledge (Claims, Experiments) from research text. "
        "Output ONLY valid JSON adhering to the schema."
    )

def build_user_prompt(text):
    return (
        f"Extract research claims and experimental results from the following text:\n\n"
        f"{text[:4000]}\n\n"
        "Return JSON with keys 'claims' (list of strings) and 'experiments' (list of objects with metric/value)."
    )

def main():
    load_env()
    app_data = Path(os.environ.get("EDITH_APP_DATA_DIR", str(Path.home() / "Library" / "Application Support" / "Edith"))).expanduser()
    objects_dir = app_data / "ontology" / "objects"
    papers_path = objects_dir / "papers.json"
    
    if not papers_path.exists():
        print("Run pipelines first!")
        return

    papers = json.loads(papers_path.read_text())
    
    # We will generate training examples from random subset of papers
    # In a real scenario, we'd use GPT-4 to generate "Gold" labels.
    # Here, we use our best heuristics as "Silver" labels to reinforce the schema structure.
    
    dataset = []
    
    print(f"Generating training data from {len(papers)} papers...")
    
    # Shuffle and pick 100 examples
    targets = [p for p in papers if p["properties"].get("pdf_path")]
    random.shuffle(targets)
    targets = targets[:100]
    
    data_root_env = os.environ.get("EDITH_DATA_ROOT")
    if data_root_env:
        data_root_path = Path(data_root_env)
        if data_root_path.name == "library":
            data_root = data_root_path
        else:
            data_root = data_root_path / "library"
    else:
        # Fallback
        data_root = Path.home() / "Library" / "Application Support" / "Edith" / "EdithData" / "library"
    
    for p in targets:
        try:
            full_path = data_root / p["properties"]["pdf_path"]
            if not full_path.exists(): continue
            
            text = read_doc_text(full_path, max_chars=10000)
            cleaned = clean_text(text)
            
            # Generate Silver Label using our Pipeline Logic
            claims = extract_claims(cleaned, p["id"])
            exps = extract_experiments(cleaned, p["id"])
            
            # Format output for LLM
            # We want the LLM to learn the structure, even if heuristics aren't perfect.
            output_obj = {
                "claims": [c["properties"]["text"] for c in claims],
                "experiments": [
                    {"metric": e["properties"]["metric"], "value": e["properties"]["value"]}
                    for e in exps
                ]
            }
            
            # Filter empty examples (not useful for training)
            if not output_obj["claims"] and not output_obj["experiments"]:
                continue

            entry = {
                "messages": [
                    {"role": "system", "content": build_system_prompt()},
                    {"role": "user", "content": build_user_prompt(cleaned)},
                    {"role": "assistant", "content": json.dumps(output_obj, indent=2)}
                ]
            }
            dataset.append(entry)
            
        except Exception as e:
            print(f"Skipping {p['id']}: {e}")
            
    out_path = Path.cwd() / "edith_ontology_train.jsonl"
    with open(out_path, "w") as f:
        for entry in dataset:
            f.write(json.dumps(entry) + "\n")
            
    print(f"Generated {len(dataset)} training examples: {out_path}")

if __name__ == "__main__":
    main()
