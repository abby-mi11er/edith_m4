#!/usr/bin/env python3
"""
Dual Brain Engine: Winnie-O (OpenAI ft) ↔ Winnie-G (Gemini ft)
Both models answer independently, then a Judge compares answers.
Agreements become high-confidence gold data. Disagreements get flagged.
"""
import os
import json
import time
from pathlib import Path
from datetime import datetime, timezone

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except ImportError:
    pass

# ---------------------------------------------------------------------------
# Model Clients
# ---------------------------------------------------------------------------

def query_openai(prompt: str, system: str = None) -> str:
    """Query fine-tuned OpenAI model."""
    import urllib.request
    
    api_key = os.environ.get("OPENAI_API_KEY", "")
    # Use fine-tuned model if available, else base
    model = os.environ.get("WINNIE_OPENAI_MODEL", os.environ.get("OPENAI_BASE_MODEL", "gpt-4o-mini"))
    
    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": prompt})
    
    payload = json.dumps({
        "model": model,
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": 2000
    }).encode()
    
    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json"
        }
    )
    
    with urllib.request.urlopen(req) as resp:
        result = json.loads(resp.read())
    
    return result["choices"][0]["message"]["content"]


def query_gemini(prompt: str, system: str = None) -> str:
    """Query Gemini model (tuned or base)."""
    import urllib.request
    
    api_key = os.environ.get("GEMINI_API_KEY", "")
    # Use tuned model if available, else base
    model = os.environ.get("WINNIE_GEMINI_MODEL", "gemini-2.5-flash")
    
    # Build contents
    contents = []
    if system:
        contents.append({"role": "user", "parts": [{"text": f"[System Instructions]: {system}"}]})
        contents.append({"role": "model", "parts": [{"text": "Understood. I will follow these instructions."}]})
    contents.append({"role": "user", "parts": [{"text": prompt}]})
    
    payload = json.dumps({
        "contents": contents,
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 2000
        }
    }).encode()
    
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
    
    with urllib.request.urlopen(req) as resp:
        result = json.loads(resp.read())
    
    return result["candidates"][0]["content"]["parts"][0]["text"]


# ---------------------------------------------------------------------------
# Judge: Compare Two Answers
# ---------------------------------------------------------------------------

def judge_answers(question: str, answer_o: str, answer_g: str, evidence: str = "") -> dict:
    """
    Compare OpenAI and Gemini answers using multiple signals:
    1. Claim-level evidentiary comparison (new — primary)
    2. Key-fact containment (for concise-vs-verbose tolerance)
    3. Number overlap (for factual accuracy)
    4. Citation overlap (for source fidelity)

    If evidence text is provided, also checks which answer's claims
    are actually supported by the evidence.
    """
    import re

    # Normalize
    ao = answer_o.strip().lower()
    ag = answer_g.strip().lower()

    # ── 1. Claim extraction ──────────────────────────────────────────
    def extract_claims(text: str) -> list[str]:
        """Extract key claims (sentences making assertions)."""
        sentences = re.split(r'(?<=[.!?])\s+', text)
        claims = []
        for s in sentences:
            s = s.strip()
            if len(s) < 20:
                continue
            # Skip meta-sentences ("I'll explain...", "Let me...")
            if any(s.lower().startswith(p) for p in ["i'll", "let me", "here's", "sure", "of course"]):
                continue
            claims.append(s)
        return claims

    claims_o = extract_claims(ao)
    claims_g = extract_claims(ag)

    # ── 2. Evidence support check ────────────────────────────────────
    def claim_supported(claim: str, evidence_text: str) -> bool:
        """Check if a claim's key terms appear in the evidence."""
        if not evidence_text:
            return True  # No evidence to check against
        stopwords = {'the', 'and', 'that', 'this', 'with', 'from', 'have', 'are',
                     'was', 'were', 'been', 'will', 'would', 'could', 'should',
                     'they', 'their', 'them', 'also', 'which', 'what', 'when',
                     'where', 'does', 'has', 'had', 'not', 'but', 'for', 'than'}
        claim_words = {w for w in re.findall(r'\w+', claim.lower())
                       if len(w) > 3 and w not in stopwords}
        evidence_lower = evidence_text.lower()
        if not claim_words:
            return True
        matched = sum(1 for w in claim_words if w in evidence_lower)
        return matched / len(claim_words) > 0.4

    evidence_lower = evidence.lower() if evidence else ""
    supported_o = sum(1 for c in claims_o if claim_supported(c, evidence_lower))
    supported_g = sum(1 for c in claims_g if claim_supported(c, evidence_lower))
    support_rate_o = supported_o / max(len(claims_o), 1)
    support_rate_g = supported_g / max(len(claims_g), 1)

    # ── 3. Word-level signals ────────────────────────────────────────
    words_o = set(re.findall(r'\w+', ao))
    words_g = set(re.findall(r'\w+', ag))
    word_overlap = len(words_o & words_g) / max(len(words_o | words_g), 1)

    stopwords = {'the', 'and', 'that', 'this', 'with', 'from', 'have', 'are', 'was', 'were', 'been',
                 'will', 'would', 'could', 'should', 'they', 'their', 'them', 'than', 'then', 'also',
                 'each', 'what', 'which', 'when', 'where', 'does', 'has', 'had', 'not', 'but', 'for'}
    keyw_o = {w for w in words_o if len(w) > 3 and w not in stopwords}
    keyw_g = {w for w in words_g if len(w) > 3 and w not in stopwords}
    shorter, longer = (keyw_o, keyw_g) if len(keyw_o) <= len(keyw_g) else (keyw_g, keyw_o)
    containment = len(shorter & longer) / max(len(shorter), 1)

    # ── 4. Number overlap ────────────────────────────────────────────
    nums_o = set(re.findall(r'\d+', ao))
    nums_g = set(re.findall(r'\d+', ag))
    num_overlap = len(nums_o & nums_g) / max(len(nums_o | nums_g), 1) if (nums_o or nums_g) else 1.0

    # ── 5. Citation overlap ──────────────────────────────────────────
    cites_o = set(re.findall(r'\[S\d+\w?\]', answer_o))
    cites_g = set(re.findall(r'\[S\d+\w?\]', answer_g))
    cite_overlap = len(cites_o & cites_g) / max(len(cites_o | cites_g), 1) if (cites_o or cites_g) else 1.0

    # ── 6. Claim overlap (semantic similarity between claims) ────────
    def claim_overlap_score(claims_a: list, claims_b: list) -> float:
        """How many claims in A have a close match in B."""
        if not claims_a or not claims_b:
            return 1.0 if not claims_a and not claims_b else 0.5
        matched = 0
        for ca in claims_a:
            ca_words = set(re.findall(r'\w+', ca))
            for cb in claims_b:
                cb_words = set(re.findall(r'\w+', cb))
                sim = len(ca_words & cb_words) / max(len(ca_words | cb_words), 1)
                if sim > 0.35:
                    matched += 1
                    break
        return matched / len(claims_a)

    claim_sim = (claim_overlap_score(claims_o, claims_g) + claim_overlap_score(claims_g, claims_o)) / 2

    # ── Weighted agreement ───────────────────────────────────────────
    # Evidence support is weighted highest when evidence is available
    if evidence:
        agreement = (
            claim_sim * 0.25 +
            min(support_rate_o, support_rate_g) * 0.25 +
            containment * 0.20 +
            num_overlap * 0.15 +
            cite_overlap * 0.10 +
            word_overlap * 0.05
        )
    else:
        agreement = (
            claim_sim * 0.30 +
            containment * 0.30 +
            num_overlap * 0.15 +
            cite_overlap * 0.15 +
            word_overlap * 0.10
        )

    len_ratio = min(len(ao), len(ag)) / max(len(ao), len(ag), 1)
    notes = (f"Claims: O={len(claims_o)} G={len(claims_g)}, "
             f"ClaimSim: {claim_sim:.0%}, "
             f"Evidence: O={support_rate_o:.0%} G={support_rate_g:.0%}, "
             f"Numbers: {num_overlap:.0%}, Citations: {cite_overlap:.0%}")

    if agreement > 0.25:
        # Pick the answer with better evidence support, then more citations, then longer
        if evidence and support_rate_o != support_rate_g:
            best = answer_o if support_rate_o > support_rate_g else answer_g
        elif len(cites_o) != len(cites_g):
            best = answer_o if len(cites_o) >= len(cites_g) else answer_g
        else:
            best = answer_o if len(answer_o) >= len(answer_g) else answer_g
        return {
            "consensus": True,
            "confidence": round(agreement, 2),
            "disagreement_type": None,
            "best_answer": best,
            "notes": f"Consensus ({agreement:.2f}). {notes}",
            "evidence_support": {"openai": round(support_rate_o, 2), "gemini": round(support_rate_g, 2)},
        }
    else:
        # Classify disagreement type
        if num_overlap < 0.3:
            dtype = "factual"
        elif claim_sim < 0.2:
            dtype = "structural"
        elif support_rate_o < 0.3 or support_rate_g < 0.3:
            dtype = "hallucination_risk"
        else:
            dtype = "framing"
        return {
            "consensus": False,
            "confidence": round(agreement, 2),
            "disagreement_type": dtype,
            "best_answer": None,
            "notes": f"Disagreement ({agreement:.2f}). {notes}",
            "answer_o": answer_o,
            "answer_g": answer_g,
            "evidence_support": {"openai": round(support_rate_o, 2), "gemini": round(support_rate_g, 2)},
        }


# ---------------------------------------------------------------------------
# Sharpening Loop
# ---------------------------------------------------------------------------

def sharpen_cycle(questions: list, system_prompt: str = None) -> dict:
    """
    Run a batch of questions through both models.
    Returns new training data from agreements + flagged disagreements.
    Includes source verification: checks consensus claims against indexed sources.
    """
    if not system_prompt:
        system_prompt = (
            "You are Winnie, an expert research assistant. "
            "Answer precisely, cite sources with [S#] tags when available, "
            "and be concise."
        )
    
    results = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "agreements": [],
        "disagreements": [],
        "new_training_pairs": []
    }
    
    # Helper: retrieve source evidence — tries live server, falls back to ChromaDB
    def get_evidence(question: str) -> str:
        """Fetch source passages for verification.
        Primary: running Edith server. Fallback: direct ChromaDB query."""
        # --- Try live server first ---
        try:
            import urllib.request
            url = "http://127.0.0.1:8000/chat"
            payload = json.dumps({
                "messages": [{"role": "user", "content": question}],
                "mode": "grounded",
            }).encode()
            req = urllib.request.Request(url, data=payload,
                                         headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read())
            sources = data.get("sources", [])
            evidence = " ".join(s.get("snippet", "") for s in sources[:6])
            if evidence.strip():
                return evidence
        except Exception:
            pass

        # --- Fallback: direct ChromaDB retrieval ---
        try:
            import sys
            sys.path.insert(0, str(Path(__file__).parent.parent / "server"))
            from chroma_backend import retrieve_local_sources
            chroma_dir = os.environ.get("EDITH_CHROMA_DIR", str(
                Path(os.environ.get("EDITH_APP_DATA_DIR",
                     str(Path(__file__).parent.parent))) / "chroma"
            ))
            collection = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")
            embed_model = os.environ.get("EDITH_EMBED_MODEL",
                                         "sentence-transformers/all-MiniLM-L6-v2")
            sources = retrieve_local_sources(
                queries=[question], chroma_dir=chroma_dir,
                collection_name=collection, embed_model=embed_model, top_k=6,
            )
            return " ".join(s.get("snippet", "") for s in sources[:6])
        except Exception:
            return ""
    
    for i, q in enumerate(questions):
        print(f"  [{i+1}/{len(questions)}] Querying both brains...")
        
        try:
            answer_o = query_openai(q, system_prompt)
        except Exception as e:
            print(f"    OpenAI error: {e}")
            answer_o = f"[ERROR: {e}]"
            
        try:
            answer_g = query_gemini(q, system_prompt)
        except Exception as e:
            print(f"    Gemini error: {e}")
            answer_g = f"[ERROR: {e}]"
        
        if "[ERROR" in answer_o or "[ERROR" in answer_g:
            continue
        
        # Get source evidence for verification
        evidence = get_evidence(q)
        
        verdict = judge_answers(q, answer_o, answer_g, evidence=evidence)
        
        if verdict["consensus"]:
            # Source verification: check if consensus claims are supported
            ev_support = verdict.get("evidence_support", {})
            verified = ev_support.get("openai", 1.0) > 0.5 or ev_support.get("gemini", 1.0) > 0.5
            quality_tier = "sharpened" if verified else "sharpened_unverified"
            
            results["agreements"].append({
                "question": q,
                "answer": verdict["best_answer"],
                "confidence": verdict["confidence"],
                "verified": verified,
            })
            # Generate new training pair from consensus
            results["new_training_pairs"].append({
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": q},
                    {"role": "assistant", "content": verdict["best_answer"]}
                ],
                "quality_tier": quality_tier,
                "verified": verified,
            })
        else:
            # ── Independent quality evaluation ──────────────────────
            # Instead of just logging disagreements, have GPT-4o judge
            # each answer independently to pick the BETTER one
            chosen_answer = None
            chosen_source = None
            judge_scores = {"openai": 0, "gemini": 0}
            
            try:
                judge_payload = json.dumps({
                    "model": "gpt-4o",
                    "messages": [
                        {"role": "system", "content": "You are an expert political science professor. Evaluate answers. Return ONLY valid JSON."},
                        {"role": "user", "content": (
                            f"Question: {q}\n\n"
                            f"Answer A (from model 1):\n{answer_o[:2000]}\n\n"
                            f"Answer B (from model 2):\n{answer_g[:2000]}\n\n"
                            "Rate each answer 0-10 on: accuracy, depth, citation quality.\n"
                            "Return JSON: {\"a_score\": 0, \"b_score\": 0, \"better\": \"A\" or \"B\", \"reason\": \"...\"}"
                        )},
                    ],
                    "temperature": 0.1,
                    "max_tokens": 300,
                }).encode()
                
                import urllib.request
                judge_req = urllib.request.Request(
                    "https://api.openai.com/v1/chat/completions",
                    data=judge_payload,
                    headers={
                        "Authorization": f"Bearer {os.environ.get('OPENAI_API_KEY', '')}",
                        "Content-Type": "application/json",
                    },
                )
                with urllib.request.urlopen(judge_req, timeout=30) as judge_resp:
                    judge_data = json.loads(judge_resp.read())
                raw_judge = judge_data["choices"][0]["message"]["content"].strip()
                if raw_judge.startswith("```"):
                    raw_judge = raw_judge.split("\n", 1)[1].rsplit("```", 1)[0]
                import ast
                try:
                    judge_result = json.loads(raw_judge)
                except json.JSONDecodeError:
                    # Fallback: try ast.literal_eval only on simple dicts, with size limit
                    if raw_judge.startswith("{") and len(raw_judge) < 500:
                        try:
                            judge_result = ast.literal_eval(raw_judge)
                        except (ValueError, SyntaxError):
                            judge_result = {"a_score": 0, "b_score": 0, "better": "tie", "reason": "parse_error"}
                    else:
                        judge_result = {"a_score": 0, "b_score": 0, "better": "tie", "reason": "parse_error"}
                
                judge_scores["openai"] = judge_result.get("a_score", 0)
                judge_scores["gemini"] = judge_result.get("b_score", 0)
                
                if judge_result.get("better") == "A":
                    chosen_answer = answer_o
                    chosen_source = "openai"
                elif judge_result.get("better") == "B":
                    chosen_answer = answer_g
                    chosen_source = "gemini"
                
                print(f"    ⚖️  Judge: A={judge_scores['openai']}, B={judge_scores['gemini']} → {chosen_source or 'tie'}")
                time.sleep(0.5)
            except Exception as e:
                print(f"    ⚠️  Independent judge failed: {e}")
            
            disagree_entry = {
                "question": q,
                "answer_openai": answer_o,
                "answer_gemini": answer_g,
                "confidence": verdict["confidence"],
                "type": verdict["disagreement_type"],
                "judge_scores": judge_scores,
                "chosen": chosen_source,
            }
            results["disagreements"].append(disagree_entry)
            
            # Generate contrastive training pair from the better answer
            if chosen_answer and max(judge_scores.values()) >= 6:
                results["new_training_pairs"].append({
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": q},
                        {"role": "assistant", "content": chosen_answer}
                    ],
                    "quality_tier": "sharpened_contrastive",
                    "verified": False,
                    "chosen_from": chosen_source,
                })
    
    # Save results
    out_dir = Path("eval") / "dual_brain"
    out_dir.mkdir(parents=True, exist_ok=True)
    
    ts = datetime.now().strftime("%Y%m%dT%H%M%S")
    out_path = out_dir / f"sharpen_{ts}.json"
    out_path.write_text(json.dumps(results, indent=2, ensure_ascii=False))
    
    # Append new training pairs
    if results["new_training_pairs"]:
        train_path = Path("edith_sharpened_train.jsonl")
        with open(train_path, "a") as f:
            for pair in results["new_training_pairs"]:
                f.write(json.dumps(pair) + "\n")
    
    # Log disagreement topics for analysis
    if results["disagreements"]:
        disagree_path = Path("eval") / "out" / "disagreement_topics.jsonl"
        disagree_path.parent.mkdir(parents=True, exist_ok=True)
        with open(disagree_path, "a") as f:
            for d in results["disagreements"]:
                f.write(json.dumps({
                    "timestamp": results["timestamp"],
                    "question": d["question"],
                    "type": d["type"],
                    "confidence": d["confidence"],
                    "judge_scores": d.get("judge_scores"),
                    "chosen": d.get("chosen"),
                }) + "\n")
    
    verified_count = sum(1 for p in results["new_training_pairs"] if p.get("verified"))
    contrastive_count = sum(1 for p in results["new_training_pairs"] if p.get("quality_tier") == "sharpened_contrastive")
    print(f"\n  Agreements:     {len(results['agreements'])}")
    print(f"  Verified:       {verified_count}/{len(results['agreements'])}")
    print(f"  Disagreements:  {len(results['disagreements'])}")
    print(f"  Contrastive:    {contrastive_count} (from disagreements)")
    print(f"  New training:   {len(results['new_training_pairs'])}")
    print(f"  Saved to:       {out_path}")
    
    return results


# ---------------------------------------------------------------------------
# §IMP-10.10: Automatic Query Routing
# ---------------------------------------------------------------------------

def auto_route_query(question: str, system: str = None) -> dict:
    """§IMP-10.10: Route queries to the best model based on query type.

    Factual/definition → fine-tuned OpenAI (faster, precise)
    Creative/analytical → Gemini base (expansive reasoning)
    Complex/multi-part → both models + judge (dual-brain)
    """
    import re
    q = question.lower().strip()
    word_count = len(q.split())

    # Route 1: Factual lookups → OpenAI fine-tuned
    factual_patterns = [
        r"^(what is|define|who is|who was|when did|what year|how many|name the|list)",
        r"^(what does|what are the)\b",
    ]
    for pattern in factual_patterns:
        if re.search(pattern, q):
            answer = query_openai(question, system)
            return {
                "answer": answer,
                "model_used": "openai_finetuned",
                "route": "factual",
                "reason": "Factual query routed to fine-tuned model for precision",
            }

    # Route 2: Complex analysis → Gemini
    complex_patterns = [
        r"(analyze|evaluate|compare|contrast|argue|synthesize|critique)",
        r"(how does.*relate|what.*connection|implications of)",
        r"(explain the.*debate|theoretical|framework)",
    ]
    complexity = sum(1 for p in complex_patterns if re.search(p, q))
    if complexity >= 1 or word_count > 25:
        answer = query_gemini(question, system)
        return {
            "answer": answer,
            "model_used": "gemini_base",
            "route": "analytical",
            "reason": "Complex query routed to Gemini for expansive reasoning",
        }

    # Route 3: Multi-part or ambiguous → both + judge
    if "?" in q and q.count("?") >= 2:
        answer_o = query_openai(question, system)
        answer_g = query_gemini(question, system)
        verdict = judge_answers(question, answer_o, answer_g)
        return {
            "answer": verdict.get("best_answer", answer_g),
            "model_used": "dual_brain",
            "route": "dual",
            "reason": f"Multi-part query used both models (consensus: {verdict['confidence']:.0%})",
            "verdict": verdict,
        }

    # Default: Gemini for general queries
    answer = query_gemini(question, system)
    return {
        "answer": answer,
        "model_used": "gemini_base",
        "route": "default",
        "reason": "General query routed to Gemini base model",
    }


# ═══════════════════════════════════════════════════════════════════
# §CE-37: Cross-Model Consensus Scoring — Rolling agreement tracker
# ═══════════════════════════════════════════════════════════════════

class ConsensusTracker:
    """Track rolling consensus between the two brains over time.

    This tells you: are the models converging (training is working)
    or diverging (something is wrong)?
    """

    def __init__(self, window: int = 50):
        self._window = window
        self._scores: list[float] = []
        self._by_type: dict[str, int] = {}

    def record(self, confidence: float, consensus: bool, dtype: str = ""):
        self._scores.append(confidence)
        if len(self._scores) > self._window:
            self._scores = self._scores[-self._window:]
        if dtype:
            self._by_type[dtype] = self._by_type.get(dtype, 0) + 1

    @property
    def rolling_consensus(self) -> float:
        if not self._scores:
            return 0.0
        return round(sum(self._scores) / len(self._scores), 3)

    @property
    def trend(self) -> str:
        if len(self._scores) < 10:
            return "insufficient_data"
        first_half = sum(self._scores[:len(self._scores)//2]) / (len(self._scores)//2)
        second_half = sum(self._scores[len(self._scores)//2:]) / (len(self._scores) - len(self._scores)//2)
        if second_half > first_half + 0.05:
            return "converging"
        elif second_half < first_half - 0.05:
            return "diverging"
        return "stable"

    @property
    def status(self) -> dict:
        return {
            "rolling_consensus": self.rolling_consensus,
            "trend": self.trend,
            "samples": len(self._scores),
            "disagreement_types": self._by_type,
        }


# §CE-38: Disagreement Pattern Analysis
def analyze_disagreement_patterns(results_path: str = "") -> dict:
    """Analyze patterns in model disagreements to guide training.

    Reads the disagreement log and identifies:
    - Topics where models consistently disagree
    - Disagreement types (factual vs framing vs hallucination)
    - Actionable training recommendations
    """
    log_path = Path(results_path or "eval/out/disagreement_topics.jsonl")
    if not log_path.exists():
        return {"error": "No disagreement log found"}

    entries = []
    try:
        for line in log_path.read_text().splitlines():
            if line.strip():
                entries.append(json.loads(line))
    except Exception:
        return {"error": "Failed to parse disagreement log"}

    if not entries:
        return {"total": 0, "patterns": {}}

    # Classify by type
    type_counts = {}
    for e in entries:
        dtype = e.get("type", "unknown")
        type_counts[dtype] = type_counts.get(dtype, 0) + 1

    # Find winner patterns
    openai_wins = sum(1 for e in entries if e.get("chosen") == "openai")
    gemini_wins = sum(1 for e in entries if e.get("chosen") == "gemini")
    ties = len(entries) - openai_wins - gemini_wins

    return {
        "total_disagreements": len(entries),
        "type_breakdown": type_counts,
        "winner_breakdown": {
            "openai": openai_wins,
            "gemini": gemini_wins,
            "tie": ties,
        },
        "dominant_model": (
            "openai" if openai_wins > gemini_wins * 1.5 else
            "gemini" if gemini_wins > openai_wins * 1.5 else
            "balanced"
        ),
        "training_recommendation": (
            "Focus fine-tuning on factual accuracy"
            if type_counts.get("factual", 0) > type_counts.get("framing", 0) else
            "Focus fine-tuning on analytical framing"
            if type_counts.get("framing", 0) > 0 else
            "Add more verified training pairs"
        ),
    }


# Global consensus tracker
consensus_tracker = ConsensusTracker()


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Dual Brain: Winnie-O ↔ Winnie-G")
    parser.add_argument("--test", action="store_true", help="Run a quick test with sample questions")
    parser.add_argument("--sharpen", type=str, help="Path to a file with one question per line")
    args = parser.parse_args()
    
    if args.test:
        test_questions = [
            "What are the three branches of the U.S. federal government and what does each do?",
            "How many Supreme Court justices are there and who decides the number?",
            "What is the difference between 535 and 541 members of Congress?",
            "Explain the impeachment process: who impeaches and who tries?",
            "What are checks and balances? Give 3 examples.",
        ]
        print("=== Dual Brain Test Run ===")
        sharpen_cycle(test_questions)
        
    elif args.sharpen:
        questions = Path(args.sharpen).read_text().splitlines()
        questions = [q.strip() for q in questions if q.strip()]
        print(f"=== Sharpening with {len(questions)} questions ===")
        sharpen_cycle(questions)
    else:
        parser.print_help()
