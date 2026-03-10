#!/usr/bin/env python3
"""
RAG-Integrated Training Pair Generator

Queries Winnie's /chat endpoint with political science questions,
captures retrieved sources from the response, then uses GPT to
generate high-quality training pairs that include source context.

This teaches Winnie to USE its library, not just recall from weights.

Usage:
    python3 scripts/generate_rag_pairs.py                  # Generate pairs
    python3 scripts/generate_rag_pairs.py --dry-run        # Preview only
    python3 scripts/generate_rag_pairs.py --count 20       # Generate 20 pairs
"""
import os
import sys
import json
import time
import urllib.request
import urllib.error
import argparse
import re
from pathlib import Path
from datetime import datetime

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
SERVER_URL = os.environ.get("WINNIE_API", "http://127.0.0.1:8000")
OPENAI_MODEL = os.environ.get("WINNIE_OPENAI_MODEL", "gpt-4o-mini")

SYSTEM_PROMPT = (
    "You are Winnie, an expert research assistant built by Edith. "
    "Answer the user's question using ONLY the provided context or your training data. "
    "Always cite sources using [S#] tags or document references when available. "
    "Be precise, factual, and concise."
)

# ---------------------------------------------------------------------------
# Questions designed to exercise RAG retrieval
# ---------------------------------------------------------------------------
RAG_QUESTIONS = [
    "What are the key findings of The American Voter regarding party identification?",
    "How does Hanna Pitkin define political representation?",
    "What is Duverger's Law and does it hold empirically?",
    "Summarize Esping-Andersen's three worlds of welfare capitalism.",
    "What is the compensation hypothesis regarding globalization and the welfare state?",
    "How do Acemoglu and Robinson explain democratization?",
    "What is the responsible party government model?",
    "Explain the concept of affective polarization in American politics.",
    "What are the main tools of presidential unilateral action?",
    "How does Lijphart distinguish between majoritarian and consensus democracies?",
    "What is the Varieties of Capitalism framework?",
    "Explain Boix's theory of electoral system adoption.",
    "What role do gender quotas play in political representation?",
    "How does the Meltzer-Richard model explain redistribution preferences?",
    "What is Kernell's 'going public' strategy?",
    "How does racial heterogeneity affect support for the welfare state?",
    "What are the critiques of modernization theory?",
    "Explain the Michigan model of voter behavior.",
    "How do area studies and large-N approaches differ in comparative politics?",
    "What is the structural power of business thesis?",
    "How does descriptive representation relate to substantive representation?",
    "What explains variation in voter turnout across democracies?",
    "How has political polarization affected American governance?",
    "What is the role of social identity in partisan behavior?",
    "Explain the concept of decommodification in welfare state theory.",
]


def query_winnie(question: str, timeout: int = 30) -> dict:
    """Query Winnie's API and capture the full response with sources."""
    payload = json.dumps({"message": question}).encode()
    req = urllib.request.Request(
        f"{SERVER_URL}/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read())
        return data
    except Exception as e:
        return {"error": str(e)}


def extract_sources(response: dict) -> list:
    """Extract source documents from Winnie's response."""
    sources = []
    
    # Try different response formats
    for key in ["sources", "context", "documents", "retrieved"]:
        if key in response:
            src_data = response[key]
            if isinstance(src_data, list):
                for s in src_data:
                    if isinstance(s, dict):
                        sources.append({
                            "title": s.get("title", s.get("metadata", {}).get("source", "Unknown")),
                            "content": s.get("content", s.get("text", s.get("page_content", "")))[:500],
                        })
                    elif isinstance(s, str):
                        sources.append({"title": "Source", "content": s[:500]})
    
    # Also try to extract from the answer text itself
    answer = response.get("content", response.get("response", response.get("answer", "")))
    if answer:
        # Look for [S1], [S2] style citations
        cited = re.findall(r'\[S(\d+)\]', answer)
        if cited and not sources:
            sources.append({"title": "Inline citations found", "content": f"Citations: {cited}"})
    
    return sources


def generate_enhanced_pair(question: str, winnie_response: dict, sources: list) -> dict:
    """Use GPT to create a high-quality training pair with source context."""
    answer = winnie_response.get("content", winnie_response.get("response", winnie_response.get("answer", "")))
    
    # Format source context
    source_context = ""
    if sources:
        source_parts = []
        for i, src in enumerate(sources[:5], 1):
            title = src.get("title", "Unknown")
            content = src.get("content", "")[:300]
            source_parts.append(f"[Source {i}: {title}] {content}")
        source_context = "\n".join(source_parts)
    
    # Create the training pair
    # User message includes retrieved context (teaching Winnie to use sources)
    if source_context:
        user_content = f"Based on the following sources, answer this question:\n\n{source_context}\n\nQuestion: {question}"
    else:
        user_content = question
    
    # Use GPT to refine the answer with proper citations
    refine_prompt = f"""You are creating a gold-standard training example for a political science research assistant named Winnie.

The original question was: {question}

The original answer was:
{answer}

{"Source context provided:" if source_context else "No source context available."}
{source_context if source_context else ""}

Your task: Rewrite the answer to be a top-quality research response that:
1. Cites specific scholars with (Author, Year) format
2. Uses bold headers and structured formatting
3. Addresses the question comprehensively
4. References the provided source context using [S#] tags where applicable
5. Maintains academic rigor while being accessible

Output ONLY the refined answer, nothing else."""

    payload = json.dumps({
        "model": OPENAI_MODEL,
        "messages": [
            {"role": "system", "content": "You are a political science research assistant."},
            {"role": "user", "content": refine_prompt},
        ],
        "temperature": 0.3,
        "max_tokens": 2000,
    }).encode()
    
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {OPENAI_API_KEY}",
            "Content-Type": "application/json",
        },
    )
    
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read())
        refined_answer = data["choices"][0]["message"]["content"]
    except Exception as e:
        print(f"    ⚠ GPT refinement failed: {e}")
        refined_answer = answer  # Fall back to original
    
    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": refined_answer},
        ]
    }


def main():
    parser = argparse.ArgumentParser(description="Generate RAG training pairs")
    parser.add_argument("--dry-run", action="store_true", help="Preview only, don't save")
    parser.add_argument("--count", type=int, default=10, help="Number of pairs to generate")
    args = parser.parse_args()
    
    output_path = ROOT / "edith_rag_train.jsonl"
    questions = RAG_QUESTIONS[:args.count]
    
    print("╔══════════════════════════════════════════════════╗")
    print("║   📚 RAG Training Pair Generator                 ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  Questions: {len(questions)}")
    print(f"  Server: {SERVER_URL}")
    print(f"  Output: {output_path}")
    print(f"  Dry run: {args.dry_run}")
    print()
    
    # Check if Winnie server is running
    try:
        req = urllib.request.Request(f"{SERVER_URL}/health")
        with urllib.request.urlopen(req, timeout=5) as resp:
            print("  ✅ Winnie server is running")
    except Exception:
        print("  ⚠️  Winnie server not reachable. Generating pairs without RAG context.")
        print(f"     Start with: cd {ROOT} && python3 edith_api.py")
        print()
    
    pairs = []
    for i, question in enumerate(questions, 1):
        print(f"\n  [{i}/{len(questions)}] {question[:60]}...")
        
        # Step 1: Query Winnie for response + sources
        winnie_resp = query_winnie(question)
        if "error" in winnie_resp:
            print(f"    ⚠ Winnie query failed: {winnie_resp['error']}")
            # Generate without RAG context
            winnie_resp = {"response": ""}
        
        sources = extract_sources(winnie_resp)
        if sources:
            print(f"    📄 Retrieved {len(sources)} sources")
        
        # Step 2: Generate enhanced training pair
        pair = generate_enhanced_pair(question, winnie_resp, sources)
        if pair:
            pairs.append(pair)
            print(f"    ✅ Generated pair ({len(pair['messages'][2]['content'])} chars)")
        else:
            print(f"    ⚠ Skipped (insufficient response)")
        
        time.sleep(1)  # Rate limiting
    
    if args.dry_run:
        print(f"\n  DRY RUN: Would have saved {len(pairs)} pairs to {output_path}")
        if pairs:
            print(f"\n  Sample pair:")
            print(f"    Q: {pairs[0]['messages'][1]['content'][:100]}...")
            print(f"    A: {pairs[0]['messages'][2]['content'][:200]}...")
        return
    
    # Append to existing file
    existing = 0
    if output_path.exists():
        existing = sum(1 for _ in output_path.read_text().splitlines() if _.strip())
    
    with open(output_path, "a") as f:
        for pair in pairs:
            f.write(json.dumps(pair) + "\n")
    
    print(f"\n  ═══ Results ═══")
    print(f"  New pairs generated: {len(pairs)}")
    print(f"  Previously existing: {existing}")
    print(f"  Total in {output_path.name}: {existing + len(pairs)}")
    print(f"\n  Next: python3 scripts/build_master_training.py")


if __name__ == "__main__":
    main()
