
import json
from pathlib import Path

def main():
    gold_path = Path("eval/us_gov_goldset.json")
    if not gold_path.exists():
        print("Goldset not found")
        return

    data = json.loads(gold_path.read_text())
    sources = data.get("sources", [])
    examples = data.get("examples", [])

    # Format Context Block
    context_text = "OFFICIAL SOURCES:\n"
    for s in sources:
        context_text += f"\nSource [{s['sid']}]: {s['title']}\n"
        for snip in s['snippets']:
            context_text += f"- {snip['text']} (Ref: {snip['id']})\n"

    dataset = []
    
    system_prompt = "You are Winnie, a research assistant. Answer the user's question using ONLY the provided context. Cite sources using [S#] tags."

    for ex in examples:
        user_content = f"{context_text}\n\nINSTRUCTION: {ex['user_prompt']}"
        
        # Gold Answer might be a list of strings (lines)
        assistant_content = ""
        raw_resp = ex["gold_answer"]["assistant_response"]
        if isinstance(raw_resp, list):
            assistant_content = "\n".join(raw_resp)
        else:
            assistant_content = str(raw_resp)
            
        entry = {
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
                {"role": "assistant", "content": assistant_content}
            ]
        }
        dataset.append(entry)

    # Save format
    out_path = Path("edith_qa_train.jsonl")
    with open(out_path, "w") as f:
        for entry in dataset:
            f.write(json.dumps(entry) + "\n")
            
    print(f"Start count: {len(examples)}")
    print(f"Converted {len(dataset)} QA examples to {out_path}")

    # Merge with Ontology Data if exists
    ontology_path = Path("edith_ontology_train.jsonl")
    if ontology_path.exists():
        combined_path = Path("edith_combined_train.jsonl")
        combined_data = []
        
        # Read QA
        with open(out_path, "r") as f:
            combined_data.extend([json.loads(line) for line in f])
            
        # Read Ontology
        with open(ontology_path, "r") as f:
            combined_data.extend([json.loads(line) for line in f])
            
        with open(combined_path, "w") as f:
            for entry in combined_data:
                f.write(json.dumps(entry) + "\n")
                
        print(f"Merged! Total training examples: {len(combined_data)} saved to {combined_path}")
    else:
        print("Ontology data not found, only saved QA data.")

if __name__ == "__main__":
    main()
