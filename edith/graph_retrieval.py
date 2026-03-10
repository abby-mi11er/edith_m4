"""
Graph-Augmented Retrieval — Walk citation graph after vector search.

When Chroma returns top-K results, this module walks the citation graph
1-hop from those documents to find closely-cited papers that didn't make
the vector top-K but are conceptually related.

Usage:
    from edith.graph_retrieval import augment_with_citation_graph
    augmented = augment_with_citation_graph(chroma_results, max_hops=1)
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from collections import Counter


def _load_citation_graph(app_data: Path | None = None) -> dict:
    """Load the citation graph edges from PhD-OS artifacts.

    Returns a dict mapping source_doc -> list of cited docs.
    """
    if app_data is None:
        raw = (os.getenv("EDITH_APP_DATA_DIR") or "").strip()
        app_data = Path(raw).expanduser().resolve() if raw else (
            Path.home() / "Library" / "Application Support" / "Edith"
        )

    graph_path = app_data / "ontology" / "objects" / "citation_graph.json"
    if not graph_path.exists():
        return {}

    try:
        data = json.loads(graph_path.read_text(encoding="utf-8"))
    except Exception:
        return {}

    # Build adjacency list
    # The citation graph can be stored as:
    #   1. A dict of {source_doc: [cited_docs, ...]}
    #   2. A list of {source, target, ...} edge objects
    adjacency: dict[str, list[str]] = {}

    if isinstance(data, dict):
        # Format 1: already keyed by source
        for src, targets in data.items():
            if isinstance(targets, list):
                adjacency[src] = [str(t) for t in targets]
    elif isinstance(data, list):
        # Format 2: edge list
        for edge in data:
            src = edge.get("source") or edge.get("source_doc") or ""
            tgt = edge.get("target") or edge.get("cited_doc") or ""
            if src and tgt:
                adjacency.setdefault(src, []).append(tgt)

    return adjacency


def _normalize_source(source: str) -> str:
    """Normalize a source path/name for matching."""
    return Path(source).stem.lower().replace("_", " ").replace("-", " ")


def augment_with_citation_graph(
    retrieved_sources: list[str],
    app_data: Path | None = None,
    max_hops: int = 1,
    max_extra: int = 5,
) -> list[str]:
    """Walk the citation graph from retrieved docs and return additional sources.

    Args:
        retrieved_sources: List of source file paths/names from Chroma results.
        app_data: Optional path to EDITH_APP_DATA_DIR.
        max_hops: Number of citation hops to walk (default 1).
        max_extra: Maximum number of extra sources to add.

    Returns:
        List of additional source paths that were cited by (or citing)
        the retrieved documents but weren't in the original results.
    """
    adjacency = _load_citation_graph(app_data)
    if not adjacency:
        return []

    # Normalize retrieved sources for matching
    retrieved_normalized = {_normalize_source(s) for s in retrieved_sources}

    # Also build a reverse mapping: normalized_source -> original key
    norm_to_key: dict[str, str] = {}
    for key in adjacency:
        norm_to_key[_normalize_source(key)] = key

    # BFS from retrieved docs
    frontier: set[str] = set()
    for src in retrieved_sources:
        norm = _normalize_source(src)
        # Direct key match
        if src in adjacency:
            frontier.update(adjacency[src])
        # Normalized match
        elif norm in norm_to_key:
            key = norm_to_key[norm]
            frontier.update(adjacency.get(key, []))

    # For max_hops > 1, keep expanding
    for _ in range(max_hops - 1):
        next_frontier: set[str] = set()
        for doc in frontier:
            if doc in adjacency:
                next_frontier.update(adjacency[doc])
        frontier.update(next_frontier)

    # Filter out docs already in retrieved set
    candidates: list[str] = []
    for doc in frontier:
        if _normalize_source(doc) not in retrieved_normalized:
            candidates.append(doc)

    # Score by citation frequency (more citations from retrieved docs = higher rank)
    citation_counts: Counter = Counter()
    for src in retrieved_sources:
        norm = _normalize_source(src)
        key = norm_to_key.get(norm, src)
        for cited in adjacency.get(key, []):
            if _normalize_source(cited) not in retrieved_normalized:
                citation_counts[cited] += 1

    # Sort by frequency, then just return unique candidates
    if citation_counts:
        ranked = sorted(citation_counts.keys(), key=lambda x: -citation_counts[x])
        return ranked[:max_extra]

    return candidates[:max_extra]


def format_graph_context(extra_sources: list[str]) -> str:
    """Format the graph-augmented sources for inclusion in the prompt."""
    if not extra_sources:
        return ""
    lines = ["## Related documents (via citation network):"]
    for s in extra_sources:
        lines.append(f"- {Path(s).name}")
    return "\n".join(lines)
