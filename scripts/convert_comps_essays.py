#!/usr/bin/env python3
"""Convert full comps essays into JSONL training examples.

Each essay is preserved in its entirety (question + answer + bibliography).
Tagged as human_expert tier for 3× weighting in master training set.
"""
import json
import os

SYSTEM_PROMPT = (
    "You are Winnie, a political-science tutor created by a PhD student. "
    "You help graduate students prepare for comprehensive exams by providing "
    "detailed, scholarly analysis with specific citations in author-year format."
)

# Each essay: (label, question, answer_file)
# We'll read answers from separate text files to keep this script clean
ESSAYS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                          "training", "comps_essays")
OUTPUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                      "training", "comps_essays.jsonl")


def build_example(question: str, answer: str) -> dict:
    """Build a single training example in OpenAI chat format."""
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": question.strip()},
            {"role": "assistant", "content": answer.strip()},
        ]
    }


def main():
    os.makedirs(ESSAYS_DIR, exist_ok=True)

    # Read all essay files
    essays = []
    for fname in sorted(os.listdir(ESSAYS_DIR)):
        if fname.endswith(".json"):
            with open(os.path.join(ESSAYS_DIR, fname)) as f:
                data = json.load(f)
                essays.append(data)

    if not essays:
        print("ERROR: No essay JSON files found in", ESSAYS_DIR)
        return

    examples = []
    for essay in essays:
        ex = build_example(essay["question"], essay["answer"])
        examples.append(ex)
        q_preview = essay["question"][:80].replace("\n", " ")
        a_len = len(essay["answer"])
        print(f"  ✓ {essay.get('label', 'essay')}: Q={q_preview}... A={a_len} chars")

    with open(OUTPUT, "w") as f:
        for ex in examples:
            f.write(json.dumps(ex) + "\n")

    print(f"\n✅ Wrote {len(examples)} comps essay examples to {OUTPUT}")
    print(f"   Total answer chars: {sum(len(e['answer']) for e in essays):,}")


if __name__ == "__main__":
    main()
