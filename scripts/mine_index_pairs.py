#!/usr/bin/env python3
"""
Index Mining Training Pair Generator

Queries the running Edith server's /chat endpoint with seed topics to sample
document chunks from the 305k-vertex Chroma index, then uses GPT to generate
high-quality Q&A training pairs from the actual source material.

This is the most direct way to train Winnie on the indexed library.

Usage:
    python3 scripts/mine_index_pairs.py                  # Generate 100 pairs
    python3 scripts/mine_index_pairs.py --count 200      # Generate 200 pairs
    python3 scripts/mine_index_pairs.py --dry-run        # Preview only
    python3 scripts/mine_index_pairs.py --topic welfare  # Filter by topic
"""
import os
import sys
import json
import time
import random
import hashlib
import urllib.request
import urllib.error
import urllib.parse
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
SERVER_URL = os.environ.get("WINNIE_API", "http://127.0.0.1:8000")
GPT_MODEL = os.environ.get("WINNIE_OPENAI_MODEL", "gpt-4o-mini")

SYSTEM_PROMPT = (
    "You are Winnie, an expert research assistant built by Edith. "
    "Answer the user's question using ONLY the provided context or your training data. "
    "Always cite sources using [S#] tags or document references when available. "
    "Be precise, factual, and concise."
)

# 30 seed topics to query for diverse sampling across political science
SEED_QUERIES = [
    "What are the main theories of democratization?",
    "How do welfare states vary across countries?",
    "What does the evidence say about electoral system effects?",
    "How does party identification form and change?",
    "What tools does the president have for unilateral action?",
    "What causes political polarization?",
    "How do political institutions differ across democracies?",
    "What drives redistribution in democracies?",
    "What causes democratic backsliding?",
    "How does race affect political participation?",
    "Do gender quotas improve women's representation?",
    "What is the relationship between trade and domestic politics?",
    "How is state capacity measured and why does it matter?",
    "What role do social movements play in politics?",
    "How does federalism affect policy outcomes?",
    "How do courts shape public policy?",
    "How does public opinion influence policy?",
    "Does foreign aid promote development?",
    "How do countries regulate immigration?",
    "What causes civil conflict and political violence?",
    "How does bureaucratic discretion affect policy implementation?",
    "How does Congress organize itself and make legislation?",
    "How do interest groups influence the legislative process?",
    "How does media shape political attitudes?",
    "What drives nationalist movements?",
    "What causes food insecurity in developing countries?",
    "How can political corruption be measured and reduced?",
    "How are human rights norms enforced internationally?",
    "How do colonial institutions affect current governance?",
    "What factors predict voter turnout?",
]


def gpt_call(messages: list, temperature: float = 0.4, max_tokens: int = 2000) -> str:
    """Make a single GPT API call."""
    payload = json.dumps({
        "model": GPT_MODEL,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }).encode()

    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {OPENAI_API_KEY}",
            "Content-Type": "application/json",
        },
    )

    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read())
    return data["choices"][0]["message"]["content"]


def query_chat(question: str, timeout: int = 120) -> dict:
    """Query the /chat endpoint and return the full response including sources."""
    payload = json.dumps({
        "messages": [{"role": "user", "content": question}],
        "mode": "grounded",
        "temperature": 0.1,
    }).encode()
    req = urllib.request.Request(
        f"{SERVER_URL}/chat",
        data=payload,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read())
    except Exception as e:
        return {"error": str(e)}


def extract_chunks_from_response(response: dict, query_seed: str) -> list:
    """Extract source chunks from a /chat response."""
    chunks = []
    sources = response.get("sources", [])
    for src in sources:
        snippet = src.get("snippet", "")
        if not snippet or len(snippet.strip()) < 100:
            continue

        chunks.append({
            "content": snippet.strip(),
            "title": src.get("title", "Unknown"),
            "source": src.get("source", src.get("rel_path", "")),
            "topic": src.get("academic_topic", ""),
            "author": src.get("author", ""),
            "year": src.get("year", ""),
            "doc_type": src.get("doc_type", ""),
            "query_seed": query_seed,
        })
    return chunks


def sample_chunks_via_chat(count: int, topic_filter: str = "") -> list:
    """Sample diverse document chunks by querying /chat with seed topics."""
    print(f"  Server: {SERVER_URL}")

    # Verify server is running
    try:
        req = urllib.request.Request(f"{SERVER_URL}/status")
        with urllib.request.urlopen(req, timeout=10) as resp:
            status = json.loads(resp.read())
        print(f"  ✅ Server running — data root: {status.get('data_root', 'unknown')}")
    except Exception as e:
        print(f"  ❌ Server not reachable: {e}")
        sys.exit(1)

    # Select and shuffle queries
    queries = SEED_QUERIES.copy()
    if topic_filter:
        matching = [q for q in queries if topic_filter.lower() in q.lower()]
        non_matching = [q for q in queries if topic_filter.lower() not in q.lower()]
        queries = matching + non_matching[:5]

    random.shuffle(queries)

    all_chunks = []
    seen_hashes = set()

    for qi, query in enumerate(queries):
        if len(all_chunks) >= count:
            break

        print(f"    [{qi+1}/{len(queries)}] Querying: {query[:50]}...")
        response = query_chat(query, timeout=120)

        if "error" in response:
            print(f"      ⚠ Error: {response['error'][:80]}")
            continue

        if response.get("no_evidence"):
            print(f"      ⚠ No evidence found")
            continue

        new_chunks = extract_chunks_from_response(response, query)
        added = 0
        for chunk in new_chunks:
            content_hash = hashlib.md5(chunk["content"][:200].encode()).hexdigest()
            if content_hash not in seen_hashes:
                seen_hashes.add(content_hash)
                all_chunks.append(chunk)
                added += 1

        print(f"      📄 Got {added} new chunks (total: {len(all_chunks)}/{count})")

        # Be gentle — each /chat call triggers embedding + retrieval + generation
        time.sleep(1.0)

    print(f"\n  Total unique chunks sampled: {len(all_chunks)}")
    return all_chunks


def generate_pair_from_chunk(chunk: dict) -> dict:
    """Generate a Q&A training pair from a document chunk."""
    content = chunk["content"][:2000]
    title = chunk["title"]
    source = chunk.get("source", "")
    topic = chunk.get("topic", "")
    author = chunk.get("author", "")
    year = chunk.get("year", "")

    meta_line = f"Title: {title}"
    if author:
        meta_line += f"\nAuthor: {author}"
    if year:
        meta_line += f"\nYear: {year}"
    if topic:
        meta_line += f"\nTopic: {topic}"

    # Step 1: Generate a question about this chunk
    question_prompt = f"""You are creating training data for a political science research assistant.

Here is a passage from an academic document:

{meta_line}

---
{content}
---

Generate ONE specific, substantive political science question that this passage can answer well.
The question should be the kind a graduate student or researcher would ask.
It should require understanding the passage's key argument, evidence, or concept.
Do NOT ask a question that is too document-specific to be useful generally.

Output ONLY the question, nothing else."""

    try:
        question = gpt_call([
            {"role": "system", "content": "You generate academic political science questions."},
            {"role": "user", "content": question_prompt},
        ], temperature=0.5, max_tokens=200)
    except Exception as e:
        print(f"    ⚠ Question generation failed: {e}")
        return None

    # Step 2: Generate a gold-standard answer using the source
    answer_prompt = f"""You are Winnie, an expert political science research assistant.

Question: {question}

Here is source material from the user's library to base your answer on:

[S1: {title}] {content}

Write a comprehensive, well-structured answer that:
1. Directly addresses the question using evidence from the source [S1]
2. Cites scholars with (Author, Year) format when names appear in the text
3. Uses [S1] citations to reference the provided source
4. Provides context and implications beyond just restating the source
5. Is 150-400 words with clear structure

Output ONLY the answer."""

    try:
        answer = gpt_call([
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": answer_prompt},
        ], temperature=0.3, max_tokens=1500)
    except Exception as e:
        print(f"    ⚠ Answer generation failed: {e}")
        return None

    if not answer or len(answer) < 80:
        return None

    # Build training pair — user message includes source context
    user_content = (
        f"Based on the following sources, answer this question:\n\n"
        f"[Source 1: {title}] {content[:500]}\n\n"
        f"Question: {question}"
    )

    return {
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_content},
            {"role": "assistant", "content": answer},
        ]
    }


def main():
    parser = argparse.ArgumentParser(description="Mine Chroma index for training pairs")
    parser.add_argument("--count", type=int, default=100, help="Number of pairs to generate")
    parser.add_argument("--dry-run", action="store_true", help="Preview only, don't save")
    parser.add_argument("--topic", type=str, default="", help="Filter by topic keyword")
    parser.add_argument("--output", type=str, default="", help="Output file path")
    args = parser.parse_args()

    output_path = Path(args.output) if args.output else ROOT / "edith_mined_train.jsonl"

    print("╔══════════════════════════════════════════════════╗")
    print("║   ⛏️  Index Mining Training Pair Generator        ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  Target pairs: {args.count}")
    print(f"  Server:       {SERVER_URL}")
    print(f"  GPT model:    {GPT_MODEL}")
    print(f"  Output:       {output_path}")
    if args.topic:
        print(f"  Topic filter: {args.topic}")
    print(f"  Dry run:      {args.dry_run}")
    print()

    # Phase 1: Sample chunks via /chat endpoint
    print("═══ Phase 1: Sampling from Chroma index ═══\n")
    chunks = sample_chunks_via_chat(args.count * 2, args.topic)

    if not chunks:
        print("  ❌ No chunks retrieved. Is the server running with Edith Drive?")
        sys.exit(1)

    # Phase 2: Generate training pairs
    print(f"\n═══ Phase 2: Generating {args.count} training pairs ═══\n")

    pairs = []
    errors = 0

    for i, chunk in enumerate(chunks):
        if len(pairs) >= args.count:
            break

        title = chunk.get("title", "Unknown")[:40]
        print(f"  [{i+1}/{min(len(chunks), args.count)}] {title}...")

        try:
            pair = generate_pair_from_chunk(chunk)
            if pair:
                pairs.append(pair)
                print(f"    ✅ Generated ({len(pair['messages'][2]['content'])} chars)")
            else:
                print(f"    ⚠ Skipped (quality filter)")
        except Exception as e:
            errors += 1
            print(f"    ❌ Error: {e}")

        time.sleep(0.5)

        if (i + 1) % 10 == 0:
            print(f"\n  Progress: {len(pairs)} pairs from {i+1} chunks ({errors} errors)\n")

    # Phase 3: Save results
    print(f"\n═══ Phase 3: Results ═══\n")

    if args.dry_run:
        print(f"  DRY RUN: Would have saved {len(pairs)} pairs")
        if pairs:
            q = pairs[0]["messages"][1]["content"]
            a = pairs[0]["messages"][2]["content"]
            print(f"\n  Sample Q: ...{q[-120:]}")
            print(f"  Sample A: {a[:200]}...")
        return

    # Deduplicate against existing file
    existing = 0
    existing_hashes = set()
    if output_path.exists():
        for line in output_path.read_text().splitlines():
            if line.strip():
                existing += 1
                try:
                    d = json.loads(line)
                    h = hashlib.md5(d["messages"][1]["content"][:100].encode()).hexdigest()
                    existing_hashes.add(h)
                except Exception:
                    pass

    new_pairs = []
    for p in pairs:
        h = hashlib.md5(p["messages"][1]["content"][:100].encode()).hexdigest()
        if h not in existing_hashes:
            new_pairs.append(p)
            existing_hashes.add(h)

    with open(output_path, "a") as f:
        for pair in new_pairs:
            f.write(json.dumps(pair) + "\n")

    print(f"  New pairs generated:  {len(new_pairs)}")
    print(f"  Duplicates skipped:   {len(pairs) - len(new_pairs)}")
    print(f"  Errors:               {errors}")
    print(f"  Previously existing:  {existing}")
    print(f"  Total in {output_path.name}: {existing + len(new_pairs)}")
    print(f"\n  Next: python3 scripts/build_master_training.py")
    print(f"  Then: bash scripts/launch_finetune.sh")


if __name__ == "__main__":
    main()
