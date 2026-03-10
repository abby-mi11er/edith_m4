"""
Edith Retrieval — Chroma queries, BM25 reranking, and source management.

Extracts the retrieval pipeline from app.py into a testable module.
app.py can import this for all search operations.

Usage:
    from edith.retrieval import query_chroma, augment_with_graph
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from datetime import datetime
from pathlib import Path


# ---------------------------------------------------------------------------
# Retrieval Profile management
# ---------------------------------------------------------------------------

def default_retrieval_profile(
    top_k: int = 8,
    bm25_weight: float = 0.35,
    diversity_lambda: float = 0.5,
    rerank_top_n: int = 14,
    rerank_on: bool = True,
) -> dict:
    return {
        "top_k": max(4, min(top_k, 20)),
        "bm25_weight": max(0.05, min(bm25_weight, 0.95)),
        "diversity_lambda": max(0.1, min(diversity_lambda, 0.95)),
        "rerank_top_n": max(6, min(rerank_top_n, 40)),
        "rerank_on": rerank_on,
        "updated_at": datetime.utcnow().isoformat() + "Z",
    }


def normalize_retrieval_profile(raw: dict | None) -> dict:
    base = default_retrieval_profile()
    if not isinstance(raw, dict):
        return base
    base["top_k"] = max(4, min(int(raw.get("top_k", base["top_k"])), 20))
    base["bm25_weight"] = round(max(0.05, min(float(raw.get("bm25_weight", base["bm25_weight"])), 0.95)), 3)
    base["diversity_lambda"] = round(max(0.1, min(float(raw.get("diversity_lambda", base["diversity_lambda"])), 0.95)), 3)
    base["rerank_top_n"] = max(6, min(int(raw.get("rerank_top_n", base["rerank_top_n"])), 40))
    if base["rerank_top_n"] < base["top_k"]:
        base["rerank_top_n"] = max(base["top_k"], 6)
    base["rerank_on"] = bool(raw.get("rerank_on", base["rerank_on"]))
    base["updated_at"] = str(raw.get("updated_at") or base["updated_at"])
    return base


def load_retrieval_profile(path: Path) -> dict:
    if not path.exists():
        return default_retrieval_profile()
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default_retrieval_profile()
    return normalize_retrieval_profile(payload)


def save_retrieval_profile(path: Path, profile: dict) -> dict:
    data = normalize_retrieval_profile(profile)
    data["updated_at"] = datetime.utcnow().isoformat() + "Z"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return data


# ---------------------------------------------------------------------------
# Source Utilities
# ---------------------------------------------------------------------------

def source_key(source: dict) -> str:
    """Compute a stable identifier for a source dict."""
    if isinstance(source, dict):
        parts = []
        for k in ("source", "sha256", "title", "file_name"):
            v = source.get(k)
            if v:
                parts.append(str(v)[:80])
        if parts:
            return hashlib.md5("|".join(parts).encode()).hexdigest()[:12]
    return hashlib.md5(str(source).encode()).hexdigest()[:12]


def safe_rel_to_data_root(rel_path: str, data_root: Path | None = None) -> Path | None:
    """Resolve a relative path safely within data_root."""
    if not data_root:
        raw = (os.getenv("EDITH_DATA_ROOT") or "").strip()
        if not raw:
            return None
        data_root = Path(raw).expanduser().resolve()

    try:
        resolved = (data_root / rel_path).resolve()
        if str(resolved).startswith(str(data_root)):
            return resolved
    except Exception:
        pass
    return None


def classify_query_intent(text: str) -> str:
    """Classify a user query into retrieval intent categories."""
    low = text.lower().strip()

    compare_pats = [
        r"\bcompare\b", r"\bdifference\b", r"\bdistinction\b",
        r"\bvs\.?\b", r"\bversus\b", r"\bcontrast\b",
    ]
    for p in compare_pats:
        if re.search(p, low):
            return "compare"

    define_pats = [
        r"\bdefin[ei]", r"\bwhat is\b", r"\bwhat are\b",
        r"\bexplain\b", r"\bmeaning of\b",
    ]
    for p in define_pats:
        if re.search(p, low):
            return "define"

    evidence_pats = [
        r"\bevidence\b", r"\bstudy\b", r"\bstudies\b",
        r"\bfindings?\b", r"\bshow(?:s|n)?\b", r"\bdemonstrate\b",
    ]
    for p in evidence_pats:
        if re.search(p, low):
            return "evidence"

    return "general"
