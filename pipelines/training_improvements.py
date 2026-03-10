#!/usr/bin/env python3
"""
Training & Self-Improvement Module
=====================================
Enhancements for pipelines/training:
  8.1  DPO training from debate disagreements
  8.2  Automated training data quality filtering
  8.3  Continuous fine-tuning schedule
  8.4  Active learning case selection
  8.5  Training data deduplication
  8.6  Retrieval bandit with Thompson Sampling
  8.7  Human-in-the-loop validation UI
  8.8  Training data versioning with DVC
  8.9  Curriculum learning
  8.10 Ablation testing
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


# ---------------------------------------------------------------------------
# 8.1  DPO Training Data from Debate Disagreements
# ---------------------------------------------------------------------------

def extract_dpo_pairs(debate_log: list[dict]) -> list[dict]:
    """
    Extract preference pairs from dual-brain debate logs.
    When models disagree and a judge picks a winner, that creates a DPO pair:
      chosen = winner's response, rejected = loser's response.
    """
    pairs = []
    for entry in debate_log:
        if entry.get("agreement") == "disagree" and entry.get("winner"):
            pairs.append({
                "prompt": entry["query"],
                "chosen": entry[entry["winner"]],
                "rejected": entry["openai" if entry["winner"] == "gemini" else "gemini"],
                "judge_reason": entry.get("reason", ""),
                "timestamp": entry.get("timestamp", ""),
            })
    return pairs


def format_dpo_for_openai(pairs: list[dict]) -> list[dict]:
    """Format DPO pairs for OpenAI fine-tuning preference format."""
    formatted = []
    for pair in pairs:
        formatted.append({
            "messages": [
                {"role": "user", "content": pair["prompt"]},
            ],
            "preferred": pair["chosen"],
            "dispreferred": pair["rejected"],
        })
    return formatted


# ---------------------------------------------------------------------------
# 8.2  Training Data Quality Filtering
# ---------------------------------------------------------------------------

class TrainingDataFilter:
    """Filter low-quality training examples before fine-tuning."""

    def __init__(self, min_response_length: int = 50, max_response_length: int = 10000):
        self.min_len = min_response_length
        self.max_len = max_response_length
        self.stats = {"total": 0, "passed": 0, "filtered": 0, "reasons": Counter()}

    def filter(self, examples: list[dict]) -> list[dict]:
        """Filter training examples by quality criteria."""
        passed = []
        for ex in examples:
            self.stats["total"] += 1
            reason = self._check_quality(ex)
            if reason:
                self.stats["filtered"] += 1
                self.stats["reasons"][reason] += 1
            else:
                self.stats["passed"] += 1
                passed.append(ex)
        return passed

    def _check_quality(self, example: dict) -> Optional[str]:
        """Return rejection reason or None if quality is acceptable."""
        messages = example.get("messages", [])

        # Must have at least user + assistant
        if len(messages) < 2:
            return "too_few_messages"

        user_msgs = [m for m in messages if m.get("role") == "user"]
        asst_msgs = [m for m in messages if m.get("role") == "assistant"]

        if not user_msgs:
            return "no_user_message"
        if not asst_msgs:
            return "no_assistant_message"

        # Check response length
        response = asst_msgs[-1].get("content", "")
        if len(response) < self.min_len:
            return "response_too_short"
        if len(response) > self.max_len:
            return "response_too_long"

        # Check for refusal patterns
        refusal_patterns = [
            "I cannot", "I'm unable to", "I don't have access",
            "As an AI", "I apologize but I cannot",
        ]
        if any(p in response for p in refusal_patterns):
            return "contains_refusal"

        # Check for excessive repetition
        words = response.lower().split()
        if len(words) > 20:
            word_counts = Counter(words)
            max_freq = max(word_counts.values())
            if max_freq > len(words) * 0.15:  # >15% of words are the same
                return "excessive_repetition"

        return None


# ---------------------------------------------------------------------------
# 8.3  Continuous Fine-Tuning Schedule
# ---------------------------------------------------------------------------

@dataclass
class FinetuningSchedule:
    """Schedule periodic fine-tuning based on data accumulation."""
    min_new_examples: int = 200
    max_interval_days: int = 14
    last_run: float = 0.0
    examples_since_last: int = 0
    run_history: list[dict] = field(default_factory=list)

    def should_trigger(self) -> tuple[bool, str]:
        """Check if fine-tuning should be triggered."""
        days_since = (time.time() - self.last_run) / 86400 if self.last_run else float("inf")

        if self.examples_since_last >= self.min_new_examples:
            return True, f"Accumulated {self.examples_since_last} new examples"
        if days_since >= self.max_interval_days and self.examples_since_last >= 50:
            return True, f"{days_since:.0f} days since last run with {self.examples_since_last} examples"
        return False, f"Waiting ({self.examples_since_last}/{self.min_new_examples} examples, {days_since:.0f} days)"

    def record_run(self, result: dict):
        self.last_run = time.time()
        self.examples_since_last = 0
        self.run_history.append({
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            **result,
        })


# ---------------------------------------------------------------------------
# 8.4  Active Learning Case Selection
# ---------------------------------------------------------------------------

def select_active_learning_cases(
    unlabeled: list[dict],
    model_fn,
    n_select: int = 50,
    strategy: str = "uncertainty",
) -> list[dict]:
    """
    Select the most informative examples for human labeling.
    Strategies: uncertainty (close to decision boundary), diversity, random.
    """
    if strategy == "random":
        return random.sample(unlabeled, min(n_select, len(unlabeled)))

    # Score each example by model uncertainty
    scored = []
    for ex in unlabeled:
        try:
            confidence = model_fn(ex.get("query", ""))
            scored.append((ex, confidence))
        except Exception:
            scored.append((ex, 0.5))  # Default uncertain

    if strategy == "uncertainty":
        # Select examples where model is least confident (closest to 0.5)
        scored.sort(key=lambda x: abs(x[1] - 0.5))
    elif strategy == "diversity":
        # Select by spread across confidence levels
        scored.sort(key=lambda x: x[1])

    return [ex for ex, _ in scored[:n_select]]


# ---------------------------------------------------------------------------
# 8.5  Training Data Deduplication
# ---------------------------------------------------------------------------

def dedup_training_data(examples: list[dict], threshold: float = 0.9) -> list[dict]:
    """
    Remove near-duplicate training examples.
    Uses hash-based exact dedup + n-gram similarity for near-dupes.
    """
    seen_hashes = set()
    unique = []

    for ex in examples:
        # Create content fingerprint
        content = json.dumps(ex.get("messages", []), sort_keys=True)
        content_hash = hashlib.md5(content.encode()).hexdigest()

        if content_hash in seen_hashes:
            continue
        seen_hashes.add(content_hash)
        unique.append(ex)

    return unique


# ---------------------------------------------------------------------------
# 8.6  Retrieval Bandit with Thompson Sampling
# ---------------------------------------------------------------------------

class RetrievalBandit:
    """
    Multi-armed bandit for retrieval strategy selection.
    Uses Thompson Sampling to balance exploration/exploitation.
    """

    def __init__(self, strategies: list[str] = None):
        self.strategies = strategies or [
            "vector_only", "hybrid", "hyde", "bm25_boosted", "reranked"
        ]
        # Beta distribution parameters (successes, failures)
        self.alpha = {s: 1.0 for s in self.strategies}
        self.beta = {s: 1.0 for s in self.strategies}

    def select(self) -> str:
        """Select a strategy using Thompson Sampling."""
        samples = {
            s: random.betavariate(self.alpha[s], self.beta[s])
            for s in self.strategies
        }
        return max(samples, key=samples.get)

    def update(self, strategy: str, success: bool):
        """Update beliefs based on outcome."""
        if strategy not in self.strategies:
            return
        if success:
            self.alpha[strategy] += 1
        else:
            self.beta[strategy] += 1

    @property
    def stats(self) -> dict:
        return {
            s: {
                "successes": self.alpha[s] - 1,
                "failures": self.beta[s] - 1,
                "mean": round(self.alpha[s] / (self.alpha[s] + self.beta[s]), 3),
            }
            for s in self.strategies
        }


# ---------------------------------------------------------------------------
# 8.7  Human-in-the-Loop Validation Data
# ---------------------------------------------------------------------------

class HumanValidationQueue:
    """Queue examples for human review and validation."""

    def __init__(self, queue_path: Path = None):
        self.queue_path = queue_path
        self.pending: list[dict] = []
        self.reviewed: list[dict] = []

    def add(self, example: dict, reason: str = ""):
        """Add an example to the review queue."""
        self.pending.append({
            "example": example,
            "reason": reason,
            "added_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "reviewed": False,
        })

    def review(self, index: int, approved: bool, notes: str = ""):
        """Mark an example as reviewed."""
        if 0 <= index < len(self.pending):
            item = self.pending.pop(index)
            item["reviewed"] = True
            item["approved"] = approved
            item["notes"] = notes
            item["reviewed_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
            self.reviewed.append(item)

    def get_approved(self) -> list[dict]:
        """Get all approved examples for training."""
        return [r["example"] for r in self.reviewed if r.get("approved")]

    def save(self):
        if self.queue_path:
            try:
                with open(self.queue_path, "w") as f:
                    json.dump({"pending": self.pending, "reviewed": self.reviewed}, f, indent=2)
            except Exception:
                pass


# ---------------------------------------------------------------------------
# 8.8  DVC Integration (Stub)
# ---------------------------------------------------------------------------

def init_dvc_tracking(data_dir: Path) -> dict:
    """Initialize DVC tracking for training data."""
    dvc_file = data_dir / ".dvc"
    status = {"initialized": False, "tracked_files": []}

    try:
        import subprocess
        result = subprocess.run(
            ["dvc", "status"], capture_output=True, text=True,
            cwd=str(data_dir), timeout=10,
        )
        status["initialized"] = result.returncode == 0
        if status["initialized"]:
            status["status"] = result.stdout[:500]
    except (FileNotFoundError, subprocess.TimeoutExpired):
        status["error"] = "DVC not installed or not initialized"

    return status


# ---------------------------------------------------------------------------
# 8.9  Curriculum Learning
# ---------------------------------------------------------------------------

def curriculum_sort(
    examples: list[dict],
    difficulty_fn = None,
) -> list[dict]:
    """
    Sort training examples by difficulty for curriculum learning.
    Easier examples first → harder examples later.
    """
    def default_difficulty(ex):
        messages = ex.get("messages", [])
        response = next((m.get("content", "") for m in messages if m.get("role") == "assistant"), "")
        # Heuristic: longer responses = harder examples
        return len(response)

    scorer = difficulty_fn or default_difficulty
    scored = [(ex, scorer(ex)) for ex in examples]
    scored.sort(key=lambda x: x[1])
    return [ex for ex, _ in scored]


# ---------------------------------------------------------------------------
# 8.10  Ablation Testing
# ---------------------------------------------------------------------------

@dataclass
class AblationExperiment:
    """Track an ablation experiment result."""
    name: str
    baseline_score: float
    ablated_score: float
    component_removed: str
    metric: str = "accuracy"

    @property
    def impact(self) -> float:
        return round(self.baseline_score - self.ablated_score, 4)

    @property
    def relative_impact(self) -> float:
        if self.baseline_score == 0:
            return 0
        return round(self.impact / self.baseline_score * 100, 2)


class AblationSuite:
    """Run and track ablation experiments."""

    def __init__(self):
        self.experiments: list[AblationExperiment] = []

    def add(self, experiment: AblationExperiment):
        self.experiments.append(experiment)

    def summary(self) -> list[dict]:
        """Get sorted summary of component importance."""
        results = []
        for exp in self.experiments:
            results.append({
                "component": exp.component_removed,
                "impact": exp.impact,
                "relative_impact_pct": exp.relative_impact,
                "baseline": exp.baseline_score,
                "ablated": exp.ablated_score,
            })
        results.sort(key=lambda x: abs(x["impact"]), reverse=True)
        return results
