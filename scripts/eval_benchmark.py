#!/usr/bin/env python3
"""
Eval Benchmark: Compare Winnie models side-by-side.

Sends standardized political science questions to multiple Winnie models,
scores responses on citation density, depth, and keyword coverage,
generates a comparison report.

Usage:
    python3 scripts/eval_benchmark.py                           # Compare all models
    python3 scripts/eval_benchmark.py --models v1 v2            # Specific models
    python3 scripts/eval_benchmark.py --quick                   # 5 questions only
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

from server.prompts import SYSTEM_PROMPT

OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")

# ---------------------------------------------------------------------------
# Benchmark Questions — spanning American + Comparative politics
# ---------------------------------------------------------------------------
BENCHMARK_QUESTIONS = [
    # American Politics
    {
        "id": "am-1",
        "domain": "American",
        "question": "What are the major causes of political polarization in the United States?",
        "keywords": ["elite", "mass", "sorting", "media", "redistricting", "inequality", "Fiorina", "Abramowitz"],
    },
    {
        "id": "am-2",
        "domain": "American",
        "question": "Compare the delegate and trustee models of political representation.",
        "keywords": ["Pitkin", "Burke", "Miller", "Stokes", "Rehfeld", "substantive", "descriptive"],
    },
    {
        "id": "am-3",
        "domain": "American",
        "question": "How does party identification function as a social identity in contemporary American politics?",
        "keywords": ["Campbell", "Tajfel", "Michigan Model", "social identity", "affective", "Bartels", "Huddy"],
    },
    {
        "id": "am-4",
        "domain": "American",
        "question": "What tools does the president have for unilateral action, and what constrains them?",
        "keywords": ["executive order", "Howell", "Neustadt", "Rudalevige", "Congress", "judicial", "bureaucratic"],
    },
    {
        "id": "am-5",
        "domain": "American",
        "question": "Explain the paradox of voter turnout and the rational choice critique.",
        "keywords": ["Downs", "Riker", "Ordeshook", "rational", "cost", "benefit", "mobilization", "SES"],
    },
    # Comparative Politics
    {
        "id": "cp-1",
        "domain": "Comparative",
        "question": "Compare modernization theory and distributive approaches to democratization.",
        "keywords": ["Lipset", "Boix", "Acemoglu", "Robinson", "Przeworski", "inequality", "development"],
    },
    {
        "id": "cp-2",
        "domain": "Comparative",
        "question": "What is Esping-Andersen's welfare state typology and how has it been critiqued?",
        "keywords": ["social democratic", "conservative", "liberal", "decommodification", "Orloff", "gender"],
    },
    {
        "id": "cp-3",
        "domain": "Comparative",
        "question": "How do political parties shape socioeconomic outcomes in comparative politics?",
        "keywords": ["Hibbs", "Esping-Andersen", "power resources", "Garrett", "partisan theory", "welfare"],
    },
    {
        "id": "cp-4",
        "domain": "Comparative",
        "question": "What explains why countries adopt particular types of electoral systems?",
        "keywords": ["Boix", "Colomer", "Rokkan", "Duverger", "PR", "plurality", "elite", "strategic"],
    },
    {
        "id": "cp-5",
        "domain": "Comparative",
        "question": "Explain the debate between the race-to-the-bottom and compensation hypotheses on globalization.",
        "keywords": ["Cerny", "Garrett", "Rodrik", "Cameron", "Swank", "capital mobility", "welfare state"],
    },
    {
        "id": "cp-6",
        "domain": "Comparative",
        "question": "What is the Varieties of Capitalism framework and how does it explain institutional divergence?",
        "keywords": ["Hall", "Soskice", "LME", "CME", "complementarity", "skills", "coordination"],
    },
    {
        "id": "cp-7",
        "domain": "Comparative",
        "question": "Why do countries adopt gender quotas? Differentiate between types.",
        "keywords": ["Krook", "Dahlerup", "reserved seats", "legislative", "voluntary", "contagion", "diffusion"],
    },
    # Cross-cutting
    {
        "id": "cc-1",
        "domain": "Cross-cutting",
        "question": "Why do individuals support or oppose economic redistribution?",
        "keywords": ["Meltzer", "Richard", "Alesina", "identity", "self-interest", "fairness", "religion"],
    },
    {
        "id": "cc-2",
        "domain": "Cross-cutting",
        "question": "What is affective polarization and what are its consequences?",
        "keywords": ["Iyengar", "partisan", "negative", "hostile", "dehumanization", "identity", "prejudice"],
    },
    {
        "id": "cc-3",
        "domain": "Cross-cutting",
        "question": "Evaluate the role of area studies versus large-N approaches in comparative politics.",
        "keywords": ["Bates", "Collier", "Lieberman", "case study", "cross-national", "generalizability"],
    },
]

# ---------------------------------------------------------------------------
# Known models
# ---------------------------------------------------------------------------
KNOWN_MODELS = {
    "v1": "ft:gpt-4o-mini-2024-07-18:personal:winnie-v1:D9xqwC8p",
    "v2-a": "ft:gpt-4o-mini-2024-07-18:personal:winnie-v2:DA4xsb9X",
    "v2-b": "ft:gpt-4o-mini-2024-07-18:personal:winnie-v2:DA552O3r",
    "v5": "ft:gpt-4o-mini-2024-07-18:personal:winnie-v5:DAIODv8z",
    "base": "gpt-4o-mini",
}

# Use GPT-4o as the external judge (not the model being evaluated)
JUDGE_MODEL = "gpt-4o"



def query_openai(model: str, question: str, timeout: int = 60) -> dict:
    """Send a question to an OpenAI model, return response + metadata."""
    start = time.time()
    
    payload = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": question},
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
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read())
        
        elapsed = time.time() - start
        answer = data["choices"][0]["message"]["content"]
        tokens = data.get("usage", {})
        
        return {
            "answer": answer,
            "elapsed": round(elapsed, 2),
            "prompt_tokens": tokens.get("prompt_tokens", 0),
            "completion_tokens": tokens.get("completion_tokens", 0),
            "error": None,
        }
    except Exception as e:
        return {
            "answer": "",
            "elapsed": round(time.time() - start, 2),
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "error": str(e),
        }


def judge_with_gpt4o(question: str, answer: str, keywords: list) -> dict:
    """Use GPT-4o to score a response with failure mode tracking."""
    judge_prompt = f"""You are an expert political science professor evaluating a student's answer.

Question: {question}

Expected key concepts/scholars: {', '.join(keywords)}

Student's answer:
---
{answer}
---

Evaluate this answer on 4 dimensions. For each, give a score 0-10 and a brief note.
Return ONLY valid JSON with this exact structure:
{{
    "accuracy": {{"score": 0, "note": ""}},
    "citation_quality": {{"score": 0, "note": ""}},
    "argument_coverage": {{"score": 0, "note": ""}},
    "depth": {{"score": 0, "note": ""}},
    "failure_modes": {{
        "hallucinated_citations": false,
        "factual_errors": false,
        "missed_key_arguments": false,
        "insufficient_depth": false
    }},
    "overall": 0
}}

Scoring guide:
- accuracy: Are claims factually correct? Is the scholarly consensus represented fairly?
- citation_quality: Are citations real scholars? Are they correctly attributed? Any fabricated references?
- argument_coverage: Does it cover the key debates and scholars for this topic?
- depth: Is this graduate-level analysis or surface-level Wikipedia summary?
- overall: Holistic 0-10 score

For failure_modes, set to true if:
- hallucinated_citations: Any fake author names or wrong years
- factual_errors: Any substantively incorrect claims
- missed_key_arguments: Fails to mention the core debate/framework
- insufficient_depth: Answer is too shallow for graduate-level work"""

    payload = json.dumps({
        "model": JUDGE_MODEL,
        "messages": [
            {"role": "system", "content": "You are an expert evaluator. Return only valid JSON."},
            {"role": "user", "content": judge_prompt},
        ],
        "temperature": 0.1,
        "max_tokens": 500,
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
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read())
        raw = data["choices"][0]["message"]["content"]
        # Parse JSON from response (strip markdown fences if present)
        raw = raw.strip()
        if raw.startswith("```"):
            raw = raw.split("\n", 1)[1].rsplit("```", 1)[0]
        return json.loads(raw)
    except Exception as e:
        return {
            "accuracy": {"score": 0, "note": f"Judge error: {e}"},
            "citation_quality": {"score": 0, "note": ""},
            "argument_coverage": {"score": 0, "note": ""},
            "depth": {"score": 0, "note": ""},
            "failure_modes": {
                "hallucinated_citations": False,
                "factual_errors": False,
                "missed_key_arguments": False,
                "insufficient_depth": False,
            },
            "overall": 0,
        }


def score_response(answer: str, benchmark: dict) -> dict:
    """Score a response on multiple dimensions."""
    if not answer:
        return {"citation_count": 0, "keyword_hits": 0, "keyword_total": len(benchmark["keywords"]),
                "word_count": 0, "has_structure": False, "score": 0.0}
    
    # Citation density — count academic-style citations
    # Match patterns like (Author, Year), (Author & Author, Year), [S1], etc.
    paren_cites = len(re.findall(r'\([A-Z][a-z]+(?:\s+(?:&|and)\s+[A-Z][a-z]+)*(?:\s+et al\.?)?,\s*\d{4}\)', answer))
    bracket_cites = len(re.findall(r'\[S\d+\]', answer))
    inline_cites = len(re.findall(r'[A-Z][a-z]+\s+(?:&\s+[A-Z][a-z]+\s+)?\(\d{4}\)', answer))
    citation_count = paren_cites + bracket_cites + inline_cites
    
    # Keyword coverage
    answer_lower = answer.lower()
    keyword_hits = sum(1 for kw in benchmark["keywords"] if kw.lower() in answer_lower)
    keyword_total = len(benchmark["keywords"])
    
    # Structural quality
    word_count = len(answer.split())
    has_structure = bool(re.search(r'\*\*.*?\*\*|\n\d+\.|\n-\s|\n\*\s', answer))
    
    # Composite score (0-100)
    cite_score = min(30, citation_count * 3)  # Up to 30 pts for citations
    keyword_score = (keyword_hits / keyword_total) * 40 if keyword_total else 0  # Up to 40 pts
    depth_score = min(20, word_count / 25)  # Up to 20 pts for depth
    structure_score = 10 if has_structure else 0  # 10 pts for structure
    
    total_score = cite_score + keyword_score + depth_score + structure_score
    
    return {
        "citation_count": citation_count,
        "keyword_hits": keyword_hits,
        "keyword_total": keyword_total,
        "word_count": word_count,
        "has_structure": has_structure,
        "score": round(total_score, 1),
    }


def compute_final_score(heuristic_score: float, judge_result: dict) -> dict:
    """Blend heuristic score with GPT-4o judge, applying penalties for failure modes."""
    if not judge_result or not judge_result.get("overall"):
        return {"final_score": heuristic_score, "penalty": 0, "judge_weight": 0.0}
    
    judge_overall = float(judge_result.get("overall", 0)) * 10  # Scale 0-10 → 0-100
    
    # Penalties for failure modes
    penalty = 0
    failures = judge_result.get("failure_modes", {})
    if failures.get("hallucinated_citations"):
        penalty += 15  # Severe: making up references is worse than having none
    if failures.get("factual_errors"):
        penalty += 10  # Serious: wrong facts undermine trust
    if failures.get("missed_key_arguments"):
        penalty += 5   # Moderate: incomplete but not harmful
    if failures.get("insufficient_depth"):
        penalty += 3   # Minor: shallow but not wrong
    
    # Blend: 70% judge, 30% heuristic (judge is the primary signal)
    blended = (0.7 * judge_overall) + (0.3 * heuristic_score)
    final = max(0, blended - penalty)
    
    return {
        "final_score": round(final, 1),
        "penalty": penalty,
        "judge_weight": 0.7,
    }


def run_benchmark(models: dict, questions: list, use_judge: bool = True) -> dict:
    """Run all questions against all models."""
    results = {}
    total = len(models) * len(questions)
    done = 0
    
    for model_name, model_id in models.items():
        results[model_name] = []
        for q in questions:
            done += 1
            print(f"  [{done}/{total}] {model_name} ← {q['id']}: {q['question'][:50]}...")
            
            resp = query_openai(model_id, q["question"])
            scores = score_response(resp["answer"], q)
            
            # GPT-4o judge scoring
            judge_result = {}
            if use_judge and resp["answer"]:
                print(f"    ⚖️  Judging with {JUDGE_MODEL}...")
                judge_result = judge_with_gpt4o(q["question"], resp["answer"], q["keywords"])
                time.sleep(0.5)  # Rate limit
            
            # Compute judge-weighted final score
            final = compute_final_score(scores["score"], judge_result)
            
            results[model_name].append({
                **q,
                "model": model_name,
                "model_id": model_id,
                **resp,
                **scores,
                "judge": judge_result,
                "final_score": final["final_score"],
                "penalty": final["penalty"],
            })
            
            time.sleep(0.5)  # Rate limiting
    
    return results


def generate_report(results: dict, output_dir: Path):
    """Generate markdown comparison report."""
    output_dir.mkdir(parents=True, exist_ok=True)
    
    lines = [
        "# 📊 Winnie Model Benchmark Report",
        f"\n**Generated:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"\n**Models tested:** {', '.join(results.keys())}",
        f"\n**Questions:** {len(next(iter(results.values())))}",
        "",
    ]
    
    # Summary table
    lines.append("## Summary Scores")
    lines.append("")
    header = "| Metric |"
    sep = "|--------|"
    for model in results:
        header += f" {model} |"
        sep += "------|"
    lines.append(header)
    lines.append(sep)
    
    for metric, label in [
        ("score", "Avg Score (0-100)"),
        ("citation_count", "Avg Citations"),
        ("keyword_hits", "Avg Keyword Hits"),
        ("word_count", "Avg Word Count"),
        ("elapsed", "Avg Response Time (s)"),
    ]:
        row = f"| {label} |"
        best_val = -1
        vals = {}
        for model, data in results.items():
            val = sum(d[metric] for d in data) / len(data)
            vals[model] = val
            if val > best_val:
                best_val = val
        for model in results:
            val = vals[model]
            marker = " 🏆" if val == best_val and len(results) > 1 else ""
            if metric == "elapsed":
                # Lower is better for time
                marker = " 🏆" if val == min(vals.values()) and len(results) > 1 else ""
                row += f" {val:.1f}s{marker} |"
            elif isinstance(val, float) and val == int(val):
                row += f" {int(val)}{marker} |"
            else:
                row += f" {val:.1f}{marker} |"
        lines.append(row)
    
    # Domain breakdown
    lines.append("")
    lines.append("## Scores by Domain")
    lines.append("")
    
    domains = sorted(set(d["domain"] for d in next(iter(results.values()))))
    header = "| Domain |"
    sep = "|--------|"
    for model in results:
        header += f" {model} |"
        sep += "------|"
    lines.append(header)
    lines.append(sep)
    
    for domain in domains:
        row = f"| {domain} |"
        for model, data in results.items():
            domain_data = [d for d in data if d["domain"] == domain]
            avg = sum(d["score"] for d in domain_data) / len(domain_data) if domain_data else 0
            row += f" {avg:.1f} |"
        lines.append(row)
    
    # Per-question details
    lines.append("")
    lines.append("## Per-Question Breakdown")
    lines.append("")
    
    questions = next(iter(results.values()))
    for i, q in enumerate(questions):
        lines.append(f"### {q['id']}: {q['question']}")
        lines.append("")
        header = "| Metric |"
        sep = "|--------|"
        for model in results:
            header += f" {model} |"
            sep += "------|"
        lines.append(header)
        lines.append(sep)
        
        for metric, label in [("score", "Score"), ("citation_count", "Citations"),
                               ("keyword_hits", f"Keywords (/{q['keyword_total']})"),
                               ("word_count", "Words"), ("elapsed", "Time")]:
            row = f"| {label} |"
            for model, data in results.items():
                val = data[i][metric]
                if metric == "elapsed":
                    row += f" {val:.1f}s |"
                else:
                    row += f" {val} |"
            lines.append(row)
        lines.append("")
    
    # Write report
    report_path = output_dir / "benchmark_report.md"
    report_path.write_text("\n".join(lines))
    print(f"\n  Report saved: {report_path}")
    
    # Write raw results
    results_path = output_dir / "benchmark_results.json"
    with open(results_path, "w") as f:
        json.dump(results, f, indent=2, default=str)
    print(f"  Raw data saved: {results_path}")
    
    return report_path


def check_regression(results: dict, output_dir: Path) -> bool:
    """Compare against previous benchmark run. Returns True if regression detected."""
    prev_path = output_dir / "benchmark_results.json"
    if not prev_path.exists():
        print("  No previous benchmark found, skipping regression check.")
        return False

    try:
        with open(prev_path) as f:
            prev_results = json.loads(f.read())
    except Exception:
        return False

    print("\n  ═══ Regression Check ═══")
    regressed = False
    for model in results:
        if model not in prev_results:
            continue
        curr_avg = sum(d["score"] for d in results[model]) / len(results[model])
        prev_avg = sum(d["score"] for d in prev_results[model]) / len(prev_results[model])
        delta = curr_avg - prev_avg
        marker = "✅" if delta >= 0 else "❌ REGRESSION"
        print(f"    {model}: {prev_avg:.1f} → {curr_avg:.1f} ({delta:+.1f}) {marker}")
        if delta < -2.0:  # More than 2 points drop = regression
            regressed = True

    # Also check GPT-4o judge scores if available
    for model in results:
        if model not in prev_results:
            continue
        curr_judge = [d.get("judge", {}).get("overall", 0) for d in results[model]]
        prev_judge = [d.get("judge", {}).get("overall", 0) for d in prev_results[model]]
        if any(curr_judge) and any(prev_judge):
            curr_j = sum(curr_judge) / len(curr_judge)
            prev_j = sum(prev_judge) / len(prev_judge)
            delta = curr_j - prev_j
            marker = "✅" if delta >= 0 else "❌ REGRESSION"
            print(f"    {model} (judge): {prev_j:.1f} → {curr_j:.1f} ({delta:+.1f}) {marker}")
            if delta < -1.0:
                regressed = True

    return regressed


def main():
    parser = argparse.ArgumentParser(description="Benchmark Winnie models")
    parser.add_argument("--models", nargs="+", default=None,
                        help="Model names to test (e.g., v1 v5 base)")
    parser.add_argument("--quick", action="store_true",
                        help="Run only 5 questions")
    parser.add_argument("--no-judge", action="store_true",
                        help="Skip GPT-4o judge scoring (faster, cheaper)")
    parser.add_argument("--reject-regression", action="store_true",
                        help="Exit non-zero if any model regresses vs previous run")
    parser.add_argument("--latest", type=str, default=None,
                        help="Model ID for 'latest' (e.g., ft:gpt-4o-mini:...)")
    args = parser.parse_args()
    
    # Determine which models to test
    models = {}
    if args.models:
        for name in args.models:
            if name in KNOWN_MODELS:
                models[name] = KNOWN_MODELS[name]
            else:
                print(f"Unknown model '{name}'. Known: {list(KNOWN_MODELS.keys())}")
                sys.exit(1)
    else:
        # Default: compare v1 and v5
        models["v1"] = KNOWN_MODELS["v1"]
        models["v5"] = KNOWN_MODELS["v5"]
    
    if args.latest:
        models["latest"] = args.latest
    
    # Also check .env for current model
    current = os.environ.get("WINNIE_OPENAI_MODEL", "")
    if current and current not in models.values():
        models["current"] = current
    
    questions = BENCHMARK_QUESTIONS
    if args.quick:
        questions = questions[:5]
    
    use_judge = not args.no_judge
    
    print("╔══════════════════════════════════════════════════╗")
    print("║      📊 Winnie Model Benchmark                  ║")
    print("╚══════════════════════════════════════════════════╝")
    print(f"\n  Models: {list(models.keys())}")
    print(f"  Questions: {len(questions)}")
    print(f"  Judge: {JUDGE_MODEL if use_judge else 'disabled'}")
    print()
    
    results = run_benchmark(models, questions, use_judge=use_judge)
    output_dir = ROOT / "eval" / "out"
    report = generate_report(results, output_dir)
    
    # Print quick summary
    print("\n  ═══ Quick Summary ═══")
    for model, data in results.items():
        avg_score = sum(d["score"] for d in data) / len(data)
        avg_cites = sum(d["citation_count"] for d in data) / len(data)
        errors = sum(1 for d in data if d["error"])
        # Judge scores
        judge_scores = [d.get("judge", {}).get("overall", 0) for d in data]
        avg_judge = sum(judge_scores) / len(judge_scores) if any(judge_scores) else 0
        # Failure modes
        fm = {"hallucinated_citations": 0, "factual_errors": 0,
              "missed_key_arguments": 0, "insufficient_depth": 0}
        for d in data:
            for k in fm:
                if d.get("judge", {}).get("failure_modes", {}).get(k):
                    fm[k] += 1
        fm_str = " | ".join(f"{k.replace('_',' ')}:{v}" for k, v in fm.items() if v > 0)
        print(f"  {model}: score={avg_score:.1f}/100  judge={avg_judge:.1f}/10  cites={avg_cites:.1f}  errors={errors}")
        if fm_str:
            print(f"    ⚠️  Failures: {fm_str}")
    print()
    
    # Regression check
    if args.reject_regression:
        if check_regression(results, output_dir):
            print("\n  ❌ REGRESSION DETECTED — deployment blocked")
            sys.exit(1)
        else:
            print("\n  ✅ No regression — safe to deploy")


if __name__ == "__main__":
    main()
