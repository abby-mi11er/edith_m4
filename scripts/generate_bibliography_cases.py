#!/usr/bin/env python3
"""
Generate a comprehensive set of deep-dive source analysis cases.
Scans the data root for PDFs and documents, and generates a suite of 7 specific prompts 
for EACH document found, to test the model's ability to deeply read and structure specific sources.
"""

from __future__ import annotations

import argparse
import json
import os
import re
from pathlib import Path

try:
    from dotenv import load_dotenv
except Exception:
    load_dotenv = None


SUPPORTED_EXTS = {".pdf", ".txt", ".md", ".docx"}
IGNORE_DIRS = {".git", ".venv", "venv", "__pycache__"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate deep-dive analysis cases from local docs.")
    parser.add_argument("--docs-root", default="", help="Override EDITH_DATA_ROOT")
    parser.add_argument("--out", default="eval/generated/bibliography_cases.jsonl", help="Output JSONL path")
    parser.add_argument("--max-docs", type=int, default=50, help="Max documents to process")
    parser.add_argument("--mode", default="Files only", choices=["Files only", "Web only", "Files + Web"])
    return parser.parse_args()


def project_root() -> Path:
    return Path(__file__).resolve().parent.parent


def resolve_docs_root(override: str) -> Path:
    raw = (override or "").strip()
    if not raw:
        raw = (os.getenv("EDITH_DATA_ROOT") or "").strip()
    if not raw:
        # Fallback to current dir if no root set, though unlikely in fully configured system
        raw = str(project_root() / "data")
    return Path(raw).expanduser().resolve()


def clean_title(name: str) -> str:
    # Use stem and clean underscores
    stem = Path(name).stem
    text = re.sub(r"[_\-]+", " ", stem)
    text = re.sub(r"\s+", " ", text).strip()
    return text or stem


def iter_docs(root: Path):
    if not root.exists():
        return
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in dirs if d not in IGNORE_DIRS and not d.startswith(".")]
        for fn in files:
            if fn.startswith("."):
                continue
            p = Path(base) / fn
            if p.suffix.lower() not in SUPPORTED_EXTS:
                continue
            yield p


def generate_prompts_for_doc(title: str, filename: str) -> list[str]:
    # The 7 specific prompts requested by the user, injected with the document title/filename
    cite_clause = f'In "{title}" ({filename})'
    
    prompts = [
        # 1. Structured Summary
        (
            f'{cite_clause}, write a 250-400 word structured summary with headings: '
            'Question, Core claim, Mechanism(s), Actors (state/NSA/public), Evidence, Scope conditions, Implications. '
            'Cite every paragraph. If unsupported, say "Not found in sources."'
        ),
        # 2. Key Claims + Proof
        (
            f'{cite_clause}, extract 8-12 distinct claims. For each: Claim (1 sentence), '
            'Direct quote (<=25 words), Page/section citation, and what the claim supports '
            '(e.g., accountability diffusion, coercion-clientelism). Cite each.'
        ),
        # 3. Mechanism Mapping
        (
            f'{cite_clause}, map the source onto these mechanisms: credit/blame diffusion, '
            'coercion/clientelism, stabilization/buying time. For each: Quote+Cite where it appears, '
            'Conditions when it holds, Observable indicators (3), and Impact on citizen expectations.'
        ),
        # 4. Actor-Triangle Extraction
        (
            f'{cite_clause}, extract the state-NSA-public relationships as a table: '
            'Actor, Goals, What they need from others, Tools used (funding/protection/intimidation). '
            'Every row must include a citation.'
        ),
        # 5. Network Graph Edges
        (
            f'{cite_clause}, produce an edge list (15-40 rows): Source node | Relation | Target node | Evidence | Citation. '
            'Nodes: Actor, Institution, Program, Mechanism, Outcome, Case. '
            'Relations: enables, substitutes for, crowds out, legitimizes, coerces, diffuses blame.'
        ),
        # 6. "So what?" Memo
        (
            f'{cite_clause}, write a 1-page memo: How this source supports or challenges the argument that '
            'non-state delivery redirects accountability. List 3-5 bullets on what to cite it for, '
            'and draft a paragraph for a lit review with citations.'
        ),
        # 7. Mini-Eval Questions
        (
            f'{cite_clause}, create 10 regression questions that can be answered only from this source '
            '(definition, compare, critique, measurement). Provide the expected answer with citations.'
        )
    ]
    return prompts


def main() -> int:
    if load_dotenv:
        root_env = project_root() / ".env"
        if root_env.exists():
            load_dotenv(dotenv_path=root_env, override=False)

    args = parse_args()
    docs_root = resolve_docs_root(args.docs_root)
    
    print(f"Scanning {docs_root} for documents...")
    
    docs = []
    for p in iter_docs(docs_root):
        docs.append(p)
    
    # Sort for deterministic output
    docs.sort(key=lambda p: p.name)
    
    # Cap docs
    processed_docs = docs[:args.max_docs]
    
    cases = []
    next_id = 1
    
    for p in processed_docs:
        title = clean_title(p.name)
        qs = generate_prompts_for_doc(title, p.name)
        
        for i, query in enumerate(qs, 1):
            cases.append({
                "id": f"bib_analysis_{next_id:04d}_doc_{i}",
                "query": query,
                "expected_refusal": False,
                "expected_sources": [p.name], # Simple hint
                "mode": args.mode,
                "backend": "chroma", 
                "category": f"bibliography_deep_dive_type_{i}",
                "require_citations": True
            })
            next_id += 1
            
    out_path = Path(args.out).expanduser().resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)
    
    with out_path.open("w", encoding="utf-8") as f:
        for c in cases:
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
            
    print(json.dumps({
        "docs_found": len(docs),
        "docs_processed": len(processed_docs),
        "cases_generated": len(cases),
        "out": str(out_path)
    }, indent=2))
    
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
