#!/usr/bin/env python3
"""
Winnie Training Data Generator — 3000 Diverse Q&As
====================================================
Generates diverse training examples for fine-tuning across 10 categories:
1. Factual Recall (what does Author X argue?)
2. Multi-Source Synthesis (compare/contrast theories)
3. Methodology (when to use DiD vs synthetic control)
4. Research Design (design a study on X)
5. Data Analysis (interpret regression output)
6. Critique & Evaluation (evaluate argument X)
7. Literature Review (survey field Y)
8. Writing Feedback (improve this abstract)
9. Exam-Style (comprehensive essay questions)
10. Applied Policy (real-world policy analysis)

Usage:
  cd edith_safe_chat
  source .venv/bin/activate && set -a && source .env && set +a
  python scripts/generate_training_data.py --batch-size 25 --total 3000
"""

import os
import sys
import json
import time
import argparse
import random

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

SYSTEM_PROMPT = (
    "You are Winnie, an expert research assistant built by Edith. "
    "Answer the user's question using ONLY the provided context or your training data. "
    "Always cite sources using [S#] tags or document references when available. "
    "Be precise, factual, and concise."
)

# ---------------------------------------------------------------------------
# Category Templates — each produces diverse Q&As
# ---------------------------------------------------------------------------

CATEGORIES = {
    "factual_recall": {
        "weight": 0.15,  # 15% of 3000 = 450
        "prompt": (
            "Generate {n} factual political science Q&A pairs. "
            "Each should ask about a specific concept, theory, or finding from a named scholar. "
            "Cover: comparative politics, IR, American politics, political economy, "
            "development, democratic theory, authoritarianism, conflict, public policy. "
            "Answers should be 3-6 sentences, cite the author/year, and explain the core argument. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "multi_source_synthesis": {
        "weight": 0.12,  # 360
        "prompt": (
            "Generate {n} synthesis Q&A pairs that require comparing 2-3 scholars. "
            "Questions should ask: 'Compare X and Y on Z' or 'How do theories of X relate?' "
            "Answers should identify agreements, tensions, and complementarities between scholars. "
            "Cover: institutional theories, regime change, development, conflict, representation. "
            "Answers: 5-8 sentences with author-year citations. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "methodology": {
        "weight": 0.12,  # 360
        "prompt": (
            "Generate {n} methodology Q&A pairs for political science research methods. "
            "Cover: difference-in-differences, regression discontinuity, instrumental variables, "
            "synthetic control, matching, panel data, fixed effects, random effects, "
            "case studies, process tracing, QCA, content analysis, survey experiments, "
            "field experiments, Bayesian analysis, maximum likelihood, network analysis, "
            "text-as-data, machine learning for causal inference. "
            "Each answer should explain: when to use, key assumptions, threats to validity, "
            "and a concrete political science example. 4-7 sentences. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "research_design": {
        "weight": 0.10,  # 300
        "prompt": (
            "Generate {n} research design Q&A pairs. "
            "Questions should ask: 'How would you study X?' or 'Design a study to test Y.' "
            "Answers should propose: research question, hypothesis, methodology, data source, "
            "identification strategy, and potential threats to validity. "
            "Cover: electoral behavior, legislative politics, conflict, development, "
            "representation, bureaucracy, international cooperation, human rights. "
            "5-8 sentences. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "data_analysis": {
        "weight": 0.10,  # 300
        "prompt": (
            "Generate {n} data analysis Q&A pairs. "
            "Questions should ask about interpreting regression output, choosing specifications, "
            "handling endogeneity, understanding standard errors, clustering, fixed effects, "
            "interaction terms, marginal effects, heterogeneous treatment effects, "
            "Hausman tests, F-tests, R-squared interpretation, model selection. "
            "Also cover: reading tables in published papers, interpreting coefficients, "
            "understanding statistical significance vs substantive significance. "
            "Answers: 4-6 sentences with concrete examples. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "critique_evaluation": {
        "weight": 0.10,  # 300
        "prompt": (
            "Generate {n} critique/evaluation Q&A pairs. "
            "Questions should ask: 'Evaluate X's argument' or 'What are the strengths and weaknesses of Y?' "
            "Answers should engage critically: identify the contribution, note limitations, "
            "suggest extensions, and place in broader literature. "
            "Cover: major works in comparative politics, IR, American politics, development. "
            "5-8 sentences with balanced assessment. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "literature_review": {
        "weight": 0.08,  # 240
        "prompt": (
            "Generate {n} mini literature review Q&A pairs. "
            "Questions should ask: 'What does the literature say about X?' or "
            "'Survey the main debates on Y.' "
            "Answers should identify 3-5 key perspectives, group thematically, "
            "note methodological approaches, and identify gaps. "
            "Cover: democratization, conflict, development, institutions, representation, "
            "political economy, international organizations, human rights. "
            "6-10 sentences. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "writing_feedback": {
        "weight": 0.08,  # 240
        "prompt": (
            "Generate {n} academic writing feedback Q&A pairs. "
            "Questions should present a draft abstract, thesis statement, or research question "
            "and ask for improvement. Include common student mistakes: vague questions, "
            "unsupported claims, poor structure, unclear contributions. "
            "Answers should be constructive: identify issues, explain why they matter, "
            "and suggest specific improvements. "
            "4-6 sentences. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "exam_essay": {
        "weight": 0.08,  # 240
        "prompt": (
            "Generate {n} comprehensive exam-style Q&A pairs. "
            "Questions should be the kind asked in qualifying exams at top PhD programs: "
            "'To what extent does X explain Y? Draw on at least 3 theoretical perspectives.' "
            "Answers should be structured mini-essays (8-12 sentences) with thesis, "
            "evidence from multiple scholars, counterarguments, and conclusion. "
            "Cover: state formation, democratic transitions, conflict, development, "
            "representation, international order, political economy. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
    "applied_policy": {
        "weight": 0.07,  # 210
        "prompt": (
            "Generate {n} applied policy analysis Q&A pairs. "
            "Questions should bridge theory and practice: 'What does political science "
            "research suggest about policy X?' or 'How would you advise a government on Y?' "
            "Answers should draw on specific research findings, note tradeoffs, "
            "and acknowledge uncertainty. "
            "Cover: electoral reform, development aid, anti-corruption, decentralization, "
            "trade policy, security sector reform, education policy, health policy. "
            "5-7 sentences. "
            "Return strict JSON array: [{\"q\": \"...\", \"a\": \"...\"}]"
        ),
    },
}


def call_gemini(prompt: str, api_key: str, model: str = "gemini-2.0-flash") -> str:
    """Call Gemini API to generate training data."""
    import requests
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    resp = requests.post(url, json={
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.8, "maxOutputTokens": 8000}
    }, timeout=60)
    if resp.status_code != 200:
        raise RuntimeError(f"Gemini API error {resp.status_code}: {resp.text[:200]}")
    data = resp.json()
    candidates = data.get("candidates", [])
    if candidates:
        parts = candidates[0].get("content", {}).get("parts", [])
        if parts:
            return parts[0].get("text", "")
    return ""


def parse_qa_json(text: str) -> list:
    """Extract Q&A pairs from Gemini response, handling markdown code fences."""
    text = text.strip()
    # Remove markdown code fences
    if text.startswith("```"):
        lines = text.split("\n")
        text = "\n".join(lines[1:])
        if text.endswith("```"):
            text = text[:-3]
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        # Try to find JSON array in the text
        start = text.find("[")
        end = text.rfind("]")
        if start >= 0 and end > start:
            try:
                return json.loads(text[start:end+1])
            except json.JSONDecodeError:
                return []
    return []


def generate_batch(category: str, config: dict, batch_size: int, api_key: str, batch_num: int) -> list:
    """Generate a batch of training examples for a category."""
    # Add variation seeds to prevent repetition
    variation_seeds = [
        "Focus on recent scholarship (2015-2025).",
        "Include both quantitative and qualitative perspectives.",
        "Focus on non-Western cases and Global South scholarship.",
        "Emphasize methodological innovation and new approaches.",
        "Include interdisciplinary perspectives (economics, sociology, law).",
        "Focus on subnational and local-level analysis.",
        "Emphasize historical and long-run perspectives.",
        "Include gender, race, and intersectional analysis.",
        "Focus on technology, social media, and digital governance.",
        "Emphasize environmental politics and climate change.",
    ]
    seed = variation_seeds[batch_num % len(variation_seeds)]
    
    prompt = config["prompt"].format(n=batch_size) + f"\n\n{seed}\n\nDo NOT repeat previously generated questions. Be creative and specific."
    
    try:
        raw = call_gemini(prompt, api_key)
        pairs = parse_qa_json(raw)
        
        results = []
        for pair in pairs:
            q = pair.get("q", "").strip()
            a = pair.get("a", "").strip()
            if q and a and len(a) > 50:
                results.append({
                    "messages": [
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": q},
                        {"role": "assistant", "content": a},
                    ]
                })
        return results
    except Exception as e:
        print(f"  ERROR in {category} batch {batch_num}: {e}")
        return []


def main():
    parser = argparse.ArgumentParser(description="Generate Winnie training data")
    parser.add_argument("--total", type=int, default=3000, help="Total examples to generate")
    parser.add_argument("--batch-size", type=int, default=25, help="Examples per API call")
    parser.add_argument("--output", type=str, default="edith_expanded_train.jsonl", help="Output file")
    parser.add_argument("--model", type=str, default="gemini-2.5-flash", help="Gemini model")
    args = parser.parse_args()
    
    api_key = os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY")
    if not api_key:
        print("ERROR: Set GOOGLE_API_KEY or GEMINI_API_KEY")
        return
    
    output_path = os.path.join(os.path.dirname(__file__), "..", args.output)
    
    print(f"{'='*70}")
    print(f"  WINNIE TRAINING DATA GENERATOR")
    print(f"  Target: {args.total} examples")
    print(f"  Batch size: {args.batch_size}")
    print(f"  Output: {output_path}")
    print(f"  Model: {args.model}")
    print(f"{'='*70}\n")
    
    # Calculate per-category targets
    category_targets = {}
    for cat, config in CATEGORIES.items():
        target = max(1, int(args.total * config["weight"]))
        category_targets[cat] = target
        print(f"  {cat:25s}: {target:4d} examples ({config['weight']:.0%})")
    print(f"  {'TOTAL':25s}: {sum(category_targets.values()):4d}\n")
    
    all_examples = []
    total_generated = 0
    
    for cat, target in category_targets.items():
        config = CATEGORIES[cat]
        batches_needed = (target + args.batch_size - 1) // args.batch_size
        cat_count = 0
        
        print(f"\n  [{cat}] Generating {target} examples in {batches_needed} batches...")
        
        for batch_num in range(batches_needed):
            remaining = target - cat_count
            batch_sz = min(args.batch_size, remaining)
            
            results = generate_batch(cat, config, batch_sz, api_key, batch_num)
            all_examples.extend(results)
            cat_count += len(results)
            total_generated += len(results)
            
            print(f"    batch {batch_num+1}/{batches_needed}: +{len(results)} (cat total: {cat_count}, overall: {total_generated})")
            
            # Rate limiting — Gemini free tier: 15 RPM
            if batch_num < batches_needed - 1:
                time.sleep(4.5)
            
            if cat_count >= target:
                break
    
    # Shuffle to mix categories
    random.shuffle(all_examples)
    
    # Write output
    with open(output_path, "w", encoding="utf-8") as f:
        for example in all_examples:
            f.write(json.dumps(example, ensure_ascii=False) + "\n")
    
    print(f"\n{'='*70}")
    print(f"  COMPLETE: {total_generated} examples written to {output_path}")
    print(f"{'='*70}")
    
    # Category breakdown
    print(f"\n  Category breakdown:")
    cat_counts = {}
    for ex in all_examples:
        # Can't easily categorize post-shuffle, but count is accurate
        pass
    print(f"  Total: {len(all_examples)}")


if __name__ == "__main__":
    main()
