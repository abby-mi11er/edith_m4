#!/usr/bin/env python3
"""
Overnight Self-Improving Loop for Edith / Winnie.

Runs GPT <-> Gemini debate cycles:
1. Load eval cases from eval/cases.jsonl + library-generated cases
2. For each case: GPT solves, Gemini audits, retrieval retries, GPT rewrites
3. Score answers: citation precision, claim support rate
4. Bandit-tune retrieval params (top_k, bm25_weight, diversity_lambda)
5. Promote high-consensus answers to gold training set
6. Track cumulative token usage, stop at WINNIE_OVERNIGHT_MIN_TOKENS

Usage:
    python scripts/overnight_loop.py                   # full run
    python scripts/overnight_loop.py --dry-run         # 2 cases, no API
    python scripts/overnight_loop.py --max-cases 10    # limited run
"""

import os
import sys
import json
import time
import random
import hashlib
import argparse
from datetime import datetime, timezone
from pathlib import Path

# Ensure project root is importable
PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(PROJECT_ROOT / ".env")
except ImportError:
    pass

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

MIN_TOKENS = int(os.environ.get("WINNIE_OVERNIGHT_MIN_TOKENS", "250000"))
OPENAI_MODEL = os.environ.get("WINNIE_OPENAI_MODEL", "ft:gpt-4o-mini-2024-07-18:personal:winnie-v1:D9xqwC8p")
GEMINI_MODEL = os.environ.get("WINNIE_GEMINI_MODEL", "gemini-2.5-flash")
EDITH_SERVER = os.environ.get("EDITH_SERVER_URL", "http://127.0.0.1:8000")
DATA_ROOT = os.environ.get("EDITH_DATA_ROOT", "")
CHROMA_TOP_K = int(os.environ.get("EDITH_CHROMA_TOP_K", "8"))
BM25_WEIGHT = float(os.environ.get("EDITH_CHROMA_BM25_WEIGHT", "0.3"))
DIVERSITY_LAMBDA = float(os.environ.get("EDITH_CHROMA_DIVERSITY_LAMBDA", "0.5"))

EVAL_DIR = PROJECT_ROOT / "eval"
CASES_FILE = EVAL_DIR / "cases.jsonl"
DUAL_BRAIN_DIR = EVAL_DIR / "dual_brain"
OUT_DIR = EVAL_DIR / "out" / "overnight"

# ---------------------------------------------------------------------------
# Token Tracking
# ---------------------------------------------------------------------------

class TokenTally:
    """Track cumulative token usage across all API calls."""
    def __init__(self):
        self.openai_input = 0
        self.openai_output = 0
        self.gemini_input = 0
        self.gemini_output = 0

    @property
    def total(self):
        return self.openai_input + self.openai_output + self.gemini_input + self.gemini_output

    @property
    def openai_total(self):
        return self.openai_input + self.openai_output

    @property
    def gemini_total(self):
        return self.gemini_input + self.gemini_output

    def add_openai(self, inp: int, out: int):
        self.openai_input += inp
        self.openai_output += out

    def add_gemini(self, inp: int, out: int):
        self.gemini_input += inp
        self.gemini_output += out

    def to_dict(self):
        return {
            "total": self.total,
            "openai": self.openai_total,
            "gemini": self.gemini_total,
            "openai_input": self.openai_input,
            "openai_output": self.openai_output,
            "gemini_input": self.gemini_input,
            "gemini_output": self.gemini_output,
        }


# ---------------------------------------------------------------------------
# Model Clients (thin wrappers with token counting)
# ---------------------------------------------------------------------------

def call_openai(prompt: str, system: str = "", tally: TokenTally = None) -> dict:
    """Call OpenAI fine-tuned model, returns {text, usage}."""
    import openai
    client = openai.OpenAI()
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})

    resp = client.chat.completions.create(
        model=OPENAI_MODEL,
        messages=messages,
        temperature=0.3,
        max_tokens=1200,
    )
    text = resp.choices[0].message.content or ""
    usage = resp.usage
    if tally and usage:
        tally.add_openai(usage.prompt_tokens, usage.completion_tokens)
    return {"text": text, "usage": {"input": usage.prompt_tokens if usage else 0,
                                     "output": usage.completion_tokens if usage else 0}}


def call_gemini(prompt: str, system: str = "", tally: TokenTally = None) -> dict:
    """Call Gemini model, returns {text, usage}."""
    try:
        import google.generativeai as genai
        genai.configure(api_key=os.environ.get("GEMINI_API_KEY", ""))
        model = genai.GenerativeModel(
            GEMINI_MODEL,
            system_instruction=system if system else None,
        )
        resp = model.generate_content(prompt)
        text = resp.text if resp.text else ""
        # Estimate tokens (Gemini API may not always return usage)
        inp_est = len(prompt.split()) * 1.3
        out_est = len(text.split()) * 1.3
        if tally:
            tally.add_gemini(int(inp_est), int(out_est))
        return {"text": text, "usage": {"input": int(inp_est), "output": int(out_est)}}
    except Exception as e:
        return {"text": f"[Gemini error: {e}]", "usage": {"input": 0, "output": 0}}


# ---------------------------------------------------------------------------
# Retrieval via Edith Server
# ---------------------------------------------------------------------------

def retrieve_evidence(query: str, top_k: int = None) -> str:
    """Fetch evidence from the running Edith server's search endpoint."""
    import requests
    try:
        resp = requests.get(
            f"{EDITH_SERVER}/api/search",
            params={"q": query, "limit": top_k or CHROMA_TOP_K},
            timeout=30,
        )
        data = resp.json()
        results = data.get("results", [])
        evidence_parts = []
        for r in results[:10]:
            title = r.get("title", "Unknown")
            text = r.get("text", "")[:500]
            evidence_parts.append(f"[{title}]: {text}")
        return "\n\n".join(evidence_parts) if evidence_parts else "(No evidence found)"
    except Exception as e:
        return f"(Retrieval error: {e})"


# ---------------------------------------------------------------------------
# Core Loop Steps
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """You are Winnie, a research assistant for political science.
Answer ONLY from the provided evidence. Cite sources inline [Author, Year].
If evidence is insufficient, say so explicitly. Never fabricate citations."""

def run_case(case: dict, tally: TokenTally, retrieval_params: dict, dry_run: bool = False) -> dict:
    """
    Process one eval case through the full debate pipeline:
    1. GPT drafts answer with evidence
    2. Gemini audits for unsupported claims
    3. Retrieval retry with Gemini's suggestions
    4. GPT rewrites with stronger evidence
    5. Score the final answer
    """
    question = case.get("question") or case.get("query", "")
    expected = case.get("expected", "")
    case_id = hashlib.sha256(question.encode()).hexdigest()[:12]
    t0 = time.time()

    result = {
        "case_id": case_id,
        "question": question,
        "expected": expected,
        "steps": {},
        "scores": {},
        "tokens_this_case": 0,
    }

    if dry_run:
        result["steps"]["dry_run"] = True
        result["scores"]["citation_precision"] = 0.85
        result["scores"]["claim_support_rate"] = 0.80
        result["consensus"] = True
        result["tokens_this_case"] = 800
        tally.add_openai(300, 100)
        tally.add_gemini(200, 200)
        time.sleep(0.1)
        return result

    # Step 1: Retrieve evidence
    evidence = retrieve_evidence(question, top_k=retrieval_params.get("top_k", CHROMA_TOP_K))
    result["steps"]["retrieval"] = {"evidence_length": len(evidence)}

    # Step 2: GPT drafts answer
    gpt_prompt = f"Evidence:\n{evidence}\n\nQuestion: {question}\n\nAnswer with citations:"
    gpt_resp = call_openai(gpt_prompt, system=SYSTEM_PROMPT, tally=tally)
    gpt_answer = gpt_resp["text"]
    result["steps"]["gpt_draft"] = {"answer_length": len(gpt_answer)}

    # Step 3: Gemini audits
    audit_prompt = (
        f"You are a rigorous fact-checker. Review this answer for unsupported claims.\n\n"
        f"Question: {question}\n\nEvidence provided:\n{evidence}\n\n"
        f"Answer to audit:\n{gpt_answer}\n\n"
        f"List any claims NOT supported by the evidence. For each, suggest a better search query.\n"
        f"Format: UNSUPPORTED: [claim] -> QUERY: [better query]\n"
        f"If all claims are supported, say: ALL_SUPPORTED"
    )
    gemini_resp = call_gemini(audit_prompt, tally=tally)
    audit_text = gemini_resp["text"]
    result["steps"]["gemini_audit"] = {"audit_length": len(audit_text)}

    # Step 4: If unsupported claims found, retry retrieval
    all_supported = "ALL_SUPPORTED" in audit_text or "all claims are supported" in audit_text.lower()
    if not all_supported:
        # Extract suggested queries from audit
        retry_queries = []
        for line in audit_text.split("\n"):
            if "QUERY:" in line:
                q = line.split("QUERY:")[-1].strip()
                if q:
                    retry_queries.append(q)

        # Fetch additional evidence
        extra_evidence_parts = []
        for rq in retry_queries[:3]:
            extra = retrieve_evidence(rq, top_k=retrieval_params.get("top_k", CHROMA_TOP_K))
            if "(No evidence found)" not in extra:
                extra_evidence_parts.append(extra)

        if extra_evidence_parts:
            enhanced_evidence = evidence + "\n\n--- Additional Evidence ---\n\n" + "\n\n".join(extra_evidence_parts)
        else:
            enhanced_evidence = evidence

        # Step 5: GPT rewrites with enhanced evidence
        rewrite_prompt = (
            f"Evidence:\n{enhanced_evidence}\n\n"
            f"Question: {question}\n\n"
            f"The auditor flagged these issues:\n{audit_text}\n\n"
            f"Rewrite the answer addressing all concerns. Cite ONLY from the evidence:"
        )
        rewrite_resp = call_openai(rewrite_prompt, system=SYSTEM_PROMPT, tally=tally)
        final_answer = rewrite_resp["text"]
        result["steps"]["gpt_rewrite"] = {"answer_length": len(final_answer), "retry_queries": retry_queries}
    else:
        final_answer = gpt_answer
        result["steps"]["gpt_rewrite"] = {"skipped": True, "reason": "all_supported"}

    # Step 6: Gemini verifies final answer
    verify_prompt = (
        f"Rate this answer on a scale of 1-10 for:\n"
        f"1. Citation precision (are citations accurate?)\n"
        f"2. Claim support (are all claims backed by evidence?)\n"
        f"3. Completeness (does it address the question fully?)\n\n"
        f"Evidence:\n{evidence}\n\n"
        f"Question: {question}\n\nAnswer:\n{final_answer}\n\n"
        f"Respond as JSON: {{\"citation_precision\": N, \"claim_support\": N, \"completeness\": N}}"
    )
    verify_resp = call_gemini(verify_prompt, tally=tally)
    try:
        scores_text = verify_resp["text"]
        # Try to parse JSON from response
        import re
        json_match = re.search(r'\{[^}]+\}', scores_text)
        if json_match:
            scores = json.loads(json_match.group())
            result["scores"] = {
                "citation_precision": scores.get("citation_precision", 5) / 10.0,
                "claim_support_rate": scores.get("claim_support", 5) / 10.0,
                "completeness": scores.get("completeness", 5) / 10.0,
            }
        else:
            result["scores"] = {"citation_precision": 0.5, "claim_support_rate": 0.5, "completeness": 0.5}
    except Exception:
        result["scores"] = {"citation_precision": 0.5, "claim_support_rate": 0.5, "completeness": 0.5}

    # Determine consensus
    avg_score = sum(result["scores"].values()) / max(len(result["scores"]), 1)
    result["consensus"] = avg_score >= 0.7
    result["final_answer"] = final_answer
    result["evidence_snippet"] = evidence[:300]

    # Token accounting
    pre_total = tally.total
    result["tokens_this_case"] = tally.total - (pre_total - (tally.total - pre_total))
    result["latency_s"] = round(time.time() - t0, 2)

    return result


# ---------------------------------------------------------------------------
# Retrieval Param Bandit
# ---------------------------------------------------------------------------

class RetrievalBandit:
    """Simple bandit for tuning retrieval parameters."""
    def __init__(self):
        self.arms = [
            {"top_k": 6, "bm25_weight": 0.2, "diversity_lambda": 0.3},
            {"top_k": 8, "bm25_weight": 0.3, "diversity_lambda": 0.5},
            {"top_k": 10, "bm25_weight": 0.4, "diversity_lambda": 0.5},
            {"top_k": 12, "bm25_weight": 0.3, "diversity_lambda": 0.7},
            {"top_k": 8, "bm25_weight": 0.5, "diversity_lambda": 0.3},
        ]
        self.rewards = [[] for _ in self.arms]
        self.current_arm = 1  # default

    def select(self) -> dict:
        # Epsilon-greedy: 20% explore, 80% exploit
        if random.random() < 0.2 or not any(self.rewards):
            self.current_arm = random.randint(0, len(self.arms) - 1)
        else:
            means = []
            for r in self.rewards:
                means.append(sum(r) / len(r) if r else 0)
            self.current_arm = means.index(max(means))
        return self.arms[self.current_arm]

    def update(self, reward: float):
        self.rewards[self.current_arm].append(reward)

    def best(self) -> dict:
        means = []
        for r in self.rewards:
            means.append(sum(r) / len(r) if r else 0)
        return self.arms[means.index(max(means))]

    def stats(self) -> list:
        out = []
        for i, arm in enumerate(self.arms):
            r = self.rewards[i]
            out.append({
                "params": arm,
                "trials": len(r),
                "mean_reward": round(sum(r) / len(r), 3) if r else None,
            })
        return out


# ---------------------------------------------------------------------------
# Main Loop
# ---------------------------------------------------------------------------

def load_cases(max_cases: int = 0) -> list:
    """Load eval cases from all available sources."""
    cases = []

    # Primary: eval/cases.jsonl
    if CASES_FILE.exists():
        for line in CASES_FILE.read_text().strip().split("\n"):
            try:
                cases.append(json.loads(line))
            except Exception:
                continue

    # Secondary: combined training cases
    combined = EVAL_DIR / "combined_manual_cases.jsonl"
    if combined.exists():
        for line in combined.read_text().strip().split("\n"):
            try:
                cases.append(json.loads(line))
            except Exception:
                continue

    # Secondary: bibliography cases
    bib = EVAL_DIR / "bibliography_cases.jsonl"
    if bib.exists():
        for line in bib.read_text().strip().split("\n"):
            try:
                cases.append(json.loads(line))
            except Exception:
                continue

    # Deduplicate by question
    seen = set()
    unique = []
    for c in cases:
        q = c.get("question") or c.get("query", "")
        if q and q not in seen:
            seen.add(q)
            unique.append(c)

    random.shuffle(unique)
    if max_cases > 0:
        unique = unique[:max_cases]

    return unique


def main():
    parser = argparse.ArgumentParser(description="Overnight Self-Improving Loop")
    parser.add_argument("--dry-run", action="store_true", help="Run 2 cases with simulated APIs")
    parser.add_argument("--max-cases", type=int, default=0, help="Max cases to process (0=unlimited)")
    parser.add_argument("--min-tokens", type=int, default=MIN_TOKENS, help="Minimum tokens before stopping")
    args = parser.parse_args()

    # Setup output directory
    run_id = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    run_dir = OUT_DIR / run_id
    run_dir.mkdir(parents=True, exist_ok=True)

    print(f"\n{'='*60}")
    print(f"  EDITH OVERNIGHT SELF-IMPROVING LOOP")
    print(f"  Run ID: {run_id}")
    print(f"  Min tokens: {args.min_tokens:,}")
    print(f"  OpenAI model: {OPENAI_MODEL}")
    print(f"  Gemini model: {GEMINI_MODEL}")
    print(f"  Dry run: {args.dry_run}")
    print(f"{'='*60}\n")

    # Load cases
    max_cases = 2 if args.dry_run else args.max_cases
    cases = load_cases(max_cases=max_cases)
    print(f"Loaded {len(cases)} eval cases")

    if not cases:
        print("ERROR: No eval cases found. Check eval/cases.jsonl")
        return 1

    # Initialize tracking
    tally = TokenTally()
    bandit = RetrievalBandit()
    results = []
    gold_pairs = []
    start_time = time.time()

    # Main loop
    case_idx = 0
    cycle = 0
    while tally.total < args.min_tokens:
        cycle += 1
        case = cases[case_idx % len(cases)]
        case_idx += 1

        # Select retrieval params
        params = bandit.select()
        print(f"\n--- Case {case_idx} (cycle {cycle}) | tokens: {tally.total:,}/{args.min_tokens:,} ---")
        print(f"    Q: {(case.get('question') or case.get('query', ''))[:80]}...")
        print(f"    Params: top_k={params['top_k']}, bm25={params['bm25_weight']}")

        try:
            result = run_case(case, tally, params, dry_run=args.dry_run)
            results.append(result)

            # Update bandit with reward
            avg_score = sum(result["scores"].values()) / max(len(result["scores"]), 1)
            bandit.update(avg_score)

            # Promote consensus answers to gold set
            if result.get("consensus") and avg_score >= 0.75:
                gold_pair = {
                    "question": result["question"],
                    "answer": result.get("final_answer", ""),
                    "scores": result["scores"],
                    "retrieval_params": params,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                gold_pairs.append(gold_pair)

            print(f"    Scores: {result['scores']}")
            print(f"    Consensus: {result.get('consensus')} | Tokens so far: {tally.total:,}")

        except Exception as e:
            print(f"    ERROR: {e}")
            results.append({"case_id": "error", "error": str(e)})
            # Add dummy tokens to prevent infinite loop on persistent errors
            tally.add_openai(100, 50)

        # Safety: stop if we've been running too long (6 hours max)
        elapsed_h = (time.time() - start_time) / 3600
        if elapsed_h > 6:
            print(f"\nSafety stop: {elapsed_h:.1f} hours elapsed")
            break

        # Small delay to avoid rate limiting
        if not args.dry_run:
            time.sleep(1)

    # ---------------------------------------------------------------------------
    # Summary & Output
    # ---------------------------------------------------------------------------
    elapsed = time.time() - start_time
    consensus_count = sum(1 for r in results if r.get("consensus"))
    avg_precision = 0
    avg_support = 0
    scored = [r for r in results if r.get("scores")]
    if scored:
        avg_precision = sum(r["scores"].get("citation_precision", 0) for r in scored) / len(scored)
        avg_support = sum(r["scores"].get("claim_support_rate", 0) for r in scored) / len(scored)

    # Gate check
    gate_passed = (
        avg_precision >= 0.6 and
        avg_support >= 0.6 and
        consensus_count >= len(results) * 0.5
    )

    summary = {
        "run_id": run_id,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "elapsed_s": round(elapsed, 1),
        "total_cases": len(results),
        "consensus_count": consensus_count,
        "consensus_rate": round(consensus_count / max(len(results), 1), 3),
        "avg_citation_precision": round(avg_precision, 3),
        "avg_claim_support_rate": round(avg_support, 3),
        "token_tally": tally.to_dict(),
        "gate": {
            "passed": gate_passed,
            "min_precision": 0.6,
            "min_support": 0.6,
            "min_consensus_rate": 0.5,
        },
        "retrieval_bandit": bandit.stats(),
        "best_params": bandit.best(),
        "gold_pairs_count": len(gold_pairs),
        "dry_run": args.dry_run,
    }

    # Write outputs
    (run_dir / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False))
    (run_dir / "results.jsonl").write_text(
        "\n".join(json.dumps(r, ensure_ascii=False) for r in results)
    )

    if gold_pairs:
        gold_file = run_dir / "gold_pairs.jsonl"
        gold_file.write_text(
            "\n".join(json.dumps(g, ensure_ascii=False) for g in gold_pairs)
        )

        # Also append to cumulative gold set
        cumulative = EVAL_DIR / "edith_sharpened_train.jsonl"
        with open(cumulative, "a", encoding="utf-8") as f:
            for g in gold_pairs:
                f.write(json.dumps(g, ensure_ascii=False) + "\n")
        print(f"\nAppended {len(gold_pairs)} gold pairs to {cumulative}")

    # Print summary
    print(f"\n{'='*60}")
    print(f"  RUN COMPLETE: {run_id}")
    print(f"  Duration: {elapsed/60:.1f} minutes")
    print(f"  Cases: {len(results)}")
    print(f"  Consensus: {consensus_count}/{len(results)} ({summary['consensus_rate']*100:.0f}%)")
    print(f"  Avg Citation Precision: {avg_precision:.1%}")
    print(f"  Avg Claim Support: {avg_support:.1%}")
    print(f"  Tokens used: {tally.total:,} (OAI: {tally.openai_total:,}, Gem: {tally.gemini_total:,})")
    print(f"  Gold pairs promoted: {len(gold_pairs)}")
    print(f"  Gate: {'PASSED' if gate_passed else 'FAILED'}")
    print(f"  Best retrieval params: {bandit.best()}")
    print(f"  Output: {run_dir}")
    print(f"{'='*60}\n")

    return 0 if gate_passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
