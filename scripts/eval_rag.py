#!/usr/bin/env python3
"""
Edith RAG Evaluation Harness
=============================
Tests retrieval quality with ground-truth queries against the live ChromaDB.
Measures: Recall@K, MRR (Mean Reciprocal Rank), and latency.

Usage:
  cd edith_safe_chat
  source .venv/bin/activate && set -a && source .env && set +a
  python scripts/eval_rag.py
"""

import os
import sys
import json
import time

# Add project root
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from server.chroma_backend import retrieve_local_sources, agentic_retrieve

# ---------- Ground-Truth Test Queries ----------
# Each entry: query, list of expected file substrings that SHOULD appear in results
# These are based on known documents in the Edith Drive
EVAL_QUERIES = [
    {
        "query": "What is the effect of SNAP on food insecurity?",
        "expected_files": ["SNAP", "food", "insecurity"],
        "expected_topics": ["food policy", "nutrition", "welfare"],
        "difficulty": "easy",
    },
    {
        "query": "difference-in-differences methodology in political science",
        "expected_files": ["difference", "DiD"],
        "expected_topics": ["causal inference", "methodology"],
        "difficulty": "medium",
    },
    {
        "query": "How does charitable giving relate to voter turnout in rural areas?",
        "expected_files": ["charit", "voter", "rural"],
        "expected_topics": ["electoral", "giving", "rural"],
        "difficulty": "hard",
    },
    {
        "query": "women's political representation and candidate emergence",
        "expected_files": ["women", "representation", "candidate"],
        "expected_topics": ["gender", "representation", "political"],
        "difficulty": "medium",
    },
    {
        "query": "network analysis centrality measures",
        "expected_files": ["network", "centrality", "Centrality"],
        "expected_topics": ["network", "graph", "social network"],
        "difficulty": "easy",
    },
    {
        "query": "institutional quality and economic development in developing countries",
        "expected_files": ["institution", "development", "governance"],
        "expected_topics": ["political economy", "development", "institution"],
        "difficulty": "medium",
    },
    {
        "query": "What regression specification addresses endogeneity in SNAP participation?",
        "expected_files": ["SNAP", "endogeneity", "regression", "IV"],
        "expected_topics": ["causal", "econometrics"],
        "difficulty": "hard",
    },
    {
        "query": "primary election candidate quality and party gatekeeping",
        "expected_files": ["primary", "candidate", "quality", "party"],
        "expected_topics": ["election", "primary", "party"],
        "difficulty": "medium",
    },
    {
        "query": "Granovetter embeddedness theory",
        "expected_files": ["Granovetter", "embeddedness", "Embeddedness"],
        "expected_topics": ["sociology", "network", "economic"],
        "difficulty": "easy",
    },
    {
        "query": "How do IMF structural adjustment programs affect growth?",
        "expected_files": ["IMF", "structural", "adjustment"],
        "expected_topics": ["IMF", "development", "growth"],
        "difficulty": "medium",
    },
]


def evaluate_retrieval(query_data: dict, sources: list) -> dict:
    """Score a single retrieval result against ground truth."""
    query = query_data["query"]
    expected_files = query_data["expected_files"]
    expected_topics = query_data.get("expected_topics", [])
    
    # Extract all text from results for matching
    all_result_text = ""
    file_names = []
    for s in sources:
        meta = s.get("meta", {})
        file_name = meta.get("file_name", "") or ""
        rel_path = meta.get("rel_path", "") or meta.get("path", "") or ""
        snippet = s.get("text", "") or s.get("snippet", "") or ""
        title = meta.get("title", "") or ""
        all_result_text += f" {file_name} {rel_path} {snippet} {title}"
        file_names.append(file_name)
    
    all_result_lower = all_result_text.lower()
    
    # File-level recall: what fraction of expected keywords appear in results?
    file_hits = sum(1 for kw in expected_files if kw.lower() in all_result_lower)
    file_recall = file_hits / len(expected_files) if expected_files else 0
    
    # Topic recall: do results cover expected topics?
    topic_hits = sum(1 for t in expected_topics if t.lower() in all_result_lower)
    topic_recall = topic_hits / len(expected_topics) if expected_topics else 0
    
    # Relevance scores
    relevance_scores = [s.get("relevance", 0) for s in sources[:5]]
    avg_relevance = sum(relevance_scores) / len(relevance_scores) if relevance_scores else 0
    
    # Diversity: unique documents in top results
    unique_docs = len(set(s.get("meta", {}).get("sha256", "") for s in sources[:10]))
    
    # MRR: position of first relevant result
    mrr = 0
    for i, s in enumerate(sources):
        meta = s.get("meta", {})
        all_fields = f"{meta.get('file_name', '')} {meta.get('rel_path', '')} {meta.get('title', '')} {s.get('text', '')}".lower()
        if any(kw.lower() in all_fields for kw in expected_files[:2]):
            mrr = 1.0 / (i + 1)
            break
    
    return {
        "query": query,
        "difficulty": query_data.get("difficulty", "medium"),
        "file_recall": round(file_recall, 3),
        "topic_recall": round(topic_recall, 3),
        "avg_relevance": round(avg_relevance, 3),
        "mrr": round(mrr, 3),
        "unique_docs_top10": unique_docs,
        "results_count": len(sources),
        "top_files": file_names[:5],
    }


def run_eval():
    """Run the full evaluation suite."""
    chroma_dir = os.environ.get("EDITH_CHROMA_DIR", "")
    collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs_v2")
    embed_model = os.environ.get("EDITH_EMBED_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
    top_k = int(os.environ.get("EDITH_CHROMA_TOP_K", "12"))
    
    if not chroma_dir:
        print("ERROR: EDITH_CHROMA_DIR not set")
        return
    
    print(f"{'='*70}")
    print(f"  EDITH RAG EVALUATION HARNESS")
    print(f"  Collection: {collection_name}")
    print(f"  Chroma Dir: {chroma_dir}")
    print(f"  Top-K: {top_k}")
    print(f"  Queries: {len(EVAL_QUERIES)}")
    print(f"{'='*70}\n")
    
    results = []
    total_latency = 0
    
    for i, qdata in enumerate(EVAL_QUERIES, 1):
        query = qdata["query"]
        print(f"  [{i}/{len(EVAL_QUERIES)}] {query}")
        
        # Standard retrieval
        t0 = time.time()
        try:
            sources = retrieve_local_sources(
                queries=[query],
                chroma_dir=chroma_dir,
                collection_name=collection_name,
                embed_model=embed_model,
                top_k=top_k,
            )
        except Exception as e:
            print(f"    ERROR: {e}")
            sources = []
        latency = time.time() - t0
        total_latency += latency
        
        score = evaluate_retrieval(qdata, sources)
        score["latency_s"] = round(latency, 2)
        results.append(score)
        
        status = "✓" if score["file_recall"] >= 0.5 else "✗"
        print(f"    {status} recall={score['file_recall']:.1%} mrr={score['mrr']:.2f} "
              f"rel={score['avg_relevance']:.2f} docs={score['unique_docs_top10']} "
              f"time={score['latency_s']:.1f}s")
    
    # Aggregate metrics
    print(f"\n{'='*70}")
    print(f"  AGGREGATE RESULTS")
    print(f"{'='*70}")
    
    avg_recall = sum(r["file_recall"] for r in results) / len(results)
    avg_topic = sum(r["topic_recall"] for r in results) / len(results)
    avg_mrr = sum(r["mrr"] for r in results) / len(results)
    avg_rel = sum(r["avg_relevance"] for r in results) / len(results)
    avg_latency = total_latency / len(results)
    
    print(f"  File Recall:    {avg_recall:.1%}")
    print(f"  Topic Recall:   {avg_topic:.1%}")
    print(f"  MRR:            {avg_mrr:.3f}")
    print(f"  Avg Relevance:  {avg_rel:.3f}")
    print(f"  Avg Latency:    {avg_latency:.2f}s")
    print(f"  Total Time:     {total_latency:.1f}s")
    
    # By difficulty
    for diff in ["easy", "medium", "hard"]:
        subset = [r for r in results if r["difficulty"] == diff]
        if subset:
            d_recall = sum(r["file_recall"] for r in subset) / len(subset)
            d_mrr = sum(r["mrr"] for r in subset) / len(subset)
            print(f"  [{diff:6s}] recall={d_recall:.1%}  mrr={d_mrr:.3f}  n={len(subset)}")
    
    # Save detailed results
    report_path = os.path.join(os.path.dirname(__file__), "..", "eval_results.json")
    with open(report_path, "w") as f:
        json.dump({
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "collection": collection_name,
            "aggregate": {
                "file_recall": round(avg_recall, 3),
                "topic_recall": round(avg_topic, 3),
                "mrr": round(avg_mrr, 3),
                "avg_relevance": round(avg_rel, 3),
                "avg_latency_s": round(avg_latency, 2),
            },
            "per_query": results,
        }, f, indent=2)
    print(f"\n  Detailed results saved to: {report_path}")
    
    # Grade
    if avg_recall >= 0.7 and avg_mrr >= 0.5:
        print(f"\n  GRADE: A — Production-ready retrieval quality")
    elif avg_recall >= 0.5 and avg_mrr >= 0.3:
        print(f"\n  GRADE: B — Good, but room for improvement")
    else:
        print(f"\n  GRADE: C — Needs significant improvement")
    
    print()


if __name__ == "__main__":
    run_eval()
