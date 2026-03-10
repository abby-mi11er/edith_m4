#!/usr/bin/env python3
"""
Embedding Model Benchmark

Measures retrieval quality by testing known question→document pairs
against the Chroma index. Reports recall@k for each embedding model.

Usage:
    python3 scripts/benchmark_embeddings.py
    python3 scripts/benchmark_embeddings.py --models all-MiniLM-L6-v2 bge-large-en-v1.5
"""
import os
import sys
import json
import time
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env")
except ImportError:
    pass

# ---------------------------------------------------------------------------
# Known question → expected document test pairs
# These represent questions where we KNOW which documents should be retrieved
# ---------------------------------------------------------------------------
TEST_PAIRS = [
    {
        "question": "What are the major causes of political polarization?",
        "expected_keywords_in_source": ["polarization", "sorting", "partisan"],
        "topic": "American Politics",
    },
    {
        "question": "Compare modernization theory and distributive approaches to democratization",
        "expected_keywords_in_source": ["Lipset", "modernization", "democratization"],
        "topic": "Comparative Politics",
    },
    {
        "question": "What is Esping-Andersen's welfare state typology?",
        "expected_keywords_in_source": ["Esping-Andersen", "welfare", "decommodification"],
        "topic": "Comparative Politics",
    },
    {
        "question": "How does party identification function as a social identity?",
        "expected_keywords_in_source": ["party identification", "social identity", "Michigan"],
        "topic": "American Politics",
    },
    {
        "question": "Explain the paradox of voter turnout",
        "expected_keywords_in_source": ["turnout", "Downs", "rational"],
        "topic": "American Politics",
    },
    {
        "question": "What is the Varieties of Capitalism framework?",
        "expected_keywords_in_source": ["Hall", "Soskice", "varieties", "capitalism"],
        "topic": "Comparative Politics",
    },
    {
        "question": "Why do countries adopt gender quotas?",
        "expected_keywords_in_source": ["quota", "gender", "representation"],
        "topic": "Comparative Politics",
    },
    {
        "question": "Race to the bottom versus compensation hypothesis on globalization",
        "expected_keywords_in_source": ["globalization", "welfare", "capital"],
        "topic": "Comparative Politics",
    },
    {
        "question": "What is the selectorate theory of political survival?",
        "expected_keywords_in_source": ["selectorate", "winning coalition", "Bueno de Mesquita"],
        "topic": "Comparative Politics",
    },
    {
        "question": "How does media shape political attitudes?",
        "expected_keywords_in_source": ["media", "framing", "agenda"],
        "topic": "Cross-cutting",
    },
    {
        "question": "What explains democratic backsliding?",
        "expected_keywords_in_source": ["backsliding", "erosion", "democratic"],
        "topic": "Comparative Politics",
    },
    {
        "question": "What is the principal-agent problem in governance?",
        "expected_keywords_in_source": ["principal", "agent", "delegation"],
        "topic": "American Politics",
    },
    {
        "question": "How does federalism affect policy outcomes?",
        "expected_keywords_in_source": ["federal", "state", "policy"],
        "topic": "American Politics",
    },
    {
        "question": "What tools does the president have for unilateral action?",
        "expected_keywords_in_source": ["executive", "order", "unilateral", "president"],
        "topic": "American Politics",
    },
    {
        "question": "Power resources theory and welfare state development",
        "expected_keywords_in_source": ["power resources", "labor", "welfare"],
        "topic": "Comparative Politics",
    },
    {
        "question": "What is affective polarization?",
        "expected_keywords_in_source": ["affective", "polarization", "partisan"],
        "topic": "Cross-cutting",
    },
    {
        "question": "Duverger's law and electoral systems",
        "expected_keywords_in_source": ["Duverger", "electoral", "plurality"],
        "topic": "Comparative Politics",
    },
    {
        "question": "How do congressional committees exercise oversight?",
        "expected_keywords_in_source": ["committee", "oversight", "Congress"],
        "topic": "American Politics",
    },
    {
        "question": "What is decommodification and why does it matter for welfare states?",
        "expected_keywords_in_source": ["decommodification", "welfare", "market"],
        "topic": "Comparative Politics",
    },
    {
        "question": "Explain the Meltzer-Richard model of redistribution",
        "expected_keywords_in_source": ["Meltzer", "redistribution", "median"],
        "topic": "Cross-cutting",
    },
]


def check_source_relevance(source: dict, expected_keywords: list) -> bool:
    """Check if a retrieved source contains expected keywords."""
    text = (source.get("snippet", "") + " " + source.get("title", "")).lower()
    hits = sum(1 for kw in expected_keywords if kw.lower() in text)
    return hits >= max(1, len(expected_keywords) // 2)


def benchmark_model(embed_model: str, k_values: list = None) -> dict:
    """Benchmark a single embedding model against test pairs."""
    from server.chroma_backend import retrieve_local_sources

    if k_values is None:
        k_values = [5, 10, 20]

    chroma_dir = os.environ.get("EDITH_CHROMA_DIR", str(ROOT / "chroma"))
    collection = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")

    results = {k: {"hits": 0, "misses": 0, "details": []} for k in k_values}
    errors = 0

    for i, pair in enumerate(TEST_PAIRS):
        print(f"  [{i+1}/{len(TEST_PAIRS)}] {pair['question'][:60]}...")

        try:
            sources = retrieve_local_sources(
                queries=[pair["question"]],
                chroma_dir=chroma_dir,
                collection_name=collection,
                embed_model=embed_model,
                top_k=max(k_values),
                stitch_neighbors=0,  # Raw retrieval, no stitching
            )
        except Exception as e:
            print(f"    ❌ Error: {e}")
            errors += 1
            continue

        for k in k_values:
            top_sources = sources[:k]
            found = any(
                check_source_relevance(s, pair["expected_keywords_in_source"])
                for s in top_sources
            )
            if found:
                results[k]["hits"] += 1
            else:
                results[k]["misses"] += 1
                results[k]["details"].append({
                    "question": pair["question"],
                    "topic": pair["topic"],
                    "top_titles": [s.get("title", "?")[:60] for s in top_sources[:3]],
                })

    # Compute recall@k
    total = len(TEST_PAIRS) - errors
    for k in k_values:
        results[k]["recall"] = round(results[k]["hits"] / max(total, 1), 3)
        results[k]["total"] = total

    return {"model": embed_model, "results": results, "errors": errors}


def main():
    parser = argparse.ArgumentParser(description="Benchmark embedding models for retrieval quality")
    parser.add_argument(
        "--models", nargs="+",
        default=["sentence-transformers/all-MiniLM-L6-v2"],
        help="Embedding models to test (space-separated)"
    )
    args = parser.parse_args()

    print("╔══════════════════════════════════════════════════╗")
    print("║    📊 Embedding Model Benchmark                 ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  Models: {', '.join(args.models)}")
    print(f"  Test pairs: {len(TEST_PAIRS)}")
    print()

    all_results = []

    for model in args.models:
        print(f"\n  ═══ Testing: {model} ═══")
        try:
            result = benchmark_model(model)
            all_results.append(result)
        except Exception as e:
            print(f"  ❌ Failed to benchmark {model}: {e}")
            continue

    # Summary table
    print("\n  ═══════════════════════════════════════════════")
    print("  Results Summary")
    print("  ═══════════════════════════════════════════════\n")

    header = f"  {'Model':<45s}"
    for k in [5, 10, 20]:
        header += f" {'R@'+str(k):>6s}"
    print(header)
    print(f"  {'─' * 45} {'─' * 6} {'─' * 6} {'─' * 6}")

    for r in all_results:
        row = f"  {r['model']:<45s}"
        for k in [5, 10, 20]:
            recall = r['results'].get(k, {}).get('recall', 0)
            row += f" {recall:>6.1%}"
        print(row)

    # Save detailed results
    out_dir = ROOT / "eval" / "embedding_benchmark"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"benchmark_{int(time.time())}.json"
    out_path.write_text(json.dumps(all_results, indent=2, ensure_ascii=False))
    print(f"\n  Saved to: {out_path}")

    # Print misses for analysis
    for r in all_results:
        misses_at_10 = r["results"].get(10, {}).get("details", [])
        if misses_at_10:
            print(f"\n  ⚠️  Misses at R@10 for {r['model']}:")
            for miss in misses_at_10[:5]:
                print(f"    Q: {miss['question'][:70]}")
                print(f"      Got: {', '.join(miss['top_titles'][:2])}")


if __name__ == "__main__":
    main()
