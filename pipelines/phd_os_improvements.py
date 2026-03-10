#!/usr/bin/env python3
"""
PhD-OS Knowledge Artifacts Improvements Module
=================================================
Enhancements for PhD-OS knowledge artifacts:
  10.1  Incremental artifact updates
  10.2  Concept linking across artifacts
  10.3  Quality scoring per artifact entry
  10.4  Contradiction detection
  10.5  Temporal decay
  10.6  LLM-assisted term enrichment
  10.7  Export to standard formats
  10.8  Atlas visualization filtering
  10.9  Provenance tracking
  10.10 User-contributed annotations
"""

from __future__ import annotations

import hashlib
import json
import re
import time
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


# ---------------------------------------------------------------------------
# 10.1  Incremental Artifact Updates
# ---------------------------------------------------------------------------

class IncrementalArtifactManager:
    """Track and apply incremental updates to knowledge artifacts."""

    def __init__(self, artifacts_dir: Path):
        self.dir = artifacts_dir
        self.changelog: list[dict] = []

    def update_entry(self, artifact_name: str, entry_id: str, updates: dict) -> bool:
        """Apply incremental update to a single artifact entry."""
        artifact_path = self.dir / f"{artifact_name}.json"
        if not artifact_path.exists():
            return False

        try:
            data = json.loads(artifact_path.read_text())
            entries = data.get("entries", [])

            for entry in entries:
                if entry.get("id") == entry_id:
                    old_version = dict(entry)
                    entry.update(updates)
                    entry["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%S")
                    entry["version"] = entry.get("version", 0) + 1

                    self.changelog.append({
                        "artifact": artifact_name,
                        "entry_id": entry_id,
                        "timestamp": entry["updated_at"],
                        "changes": {k: {"old": old_version.get(k), "new": v}
                                    for k, v in updates.items() if old_version.get(k) != v},
                    })

                    artifact_path.write_text(json.dumps(data, indent=2))
                    return True
        except Exception:
            pass
        return False

    def diff(self, artifact_name: str, since: str = "") -> list[dict]:
        """Get changes since a given timestamp."""
        return [
            c for c in self.changelog
            if c["artifact"] == artifact_name
            and (not since or c["timestamp"] > since)
        ]


# ---------------------------------------------------------------------------
# 10.2  Concept Linking Across Artifacts
# ---------------------------------------------------------------------------

class ConceptLinker:
    """Link related concepts across different knowledge artifacts."""

    def __init__(self):
        self.concepts: dict[str, list[dict]] = defaultdict(list)
        self.links: list[dict] = []

    def index_artifact(self, artifact_name: str, entries: list[dict]):
        """Index concepts from an artifact for linking."""
        for entry in entries:
            terms = entry.get("terms", []) + [entry.get("title", "")]
            for term in terms:
                if term:
                    self.concepts[term.lower()].append({
                        "artifact": artifact_name,
                        "entry_id": entry.get("id", ""),
                        "title": entry.get("title", ""),
                    })

    def find_links(self, term: str) -> list[dict]:
        """Find all artifacts containing a concept."""
        return self.concepts.get(term.lower(), [])

    def auto_link(self, min_overlap: int = 2) -> list[dict]:
        """Automatically find cross-artifact links based on shared terms."""
        artifact_terms: dict[str, set] = defaultdict(set)
        for term, locations in self.concepts.items():
            for loc in locations:
                artifact_terms[loc["artifact"]].add(term)

        artifacts = list(artifact_terms.keys())
        links = []
        for i in range(len(artifacts)):
            for j in range(i + 1, len(artifacts)):
                shared = artifact_terms[artifacts[i]] & artifact_terms[artifacts[j]]
                if len(shared) >= min_overlap:
                    links.append({
                        "from": artifacts[i],
                        "to": artifacts[j],
                        "shared_terms": list(shared)[:20],
                        "overlap_count": len(shared),
                    })

        self.links = sorted(links, key=lambda x: x["overlap_count"], reverse=True)
        return self.links


# ---------------------------------------------------------------------------
# 10.3  Quality Scoring
# ---------------------------------------------------------------------------

def score_artifact_quality(entry: dict) -> dict:
    """Score the quality of a knowledge artifact entry."""
    score = 0.0
    reasons = []

    # Completeness
    has_title = bool(entry.get("title"))
    has_content = bool(entry.get("content") or entry.get("definition"))
    has_sources = bool(entry.get("sources") or entry.get("references"))
    has_examples = bool(entry.get("examples"))

    if has_title:
        score += 20
    else:
        reasons.append("missing_title")

    if has_content:
        content_len = len(entry.get("content", "") or entry.get("definition", ""))
        if content_len > 200:
            score += 30
        elif content_len > 50:
            score += 15
        else:
            score += 5
            reasons.append("short_content")
    else:
        reasons.append("missing_content")

    if has_sources:
        score += 20
    else:
        reasons.append("no_sources")

    if has_examples:
        score += 15
    else:
        reasons.append("no_examples")

    # Recency
    updated = entry.get("updated_at", entry.get("created_at", ""))
    if updated:
        score += 15
    else:
        reasons.append("no_timestamp")

    return {
        "score": round(score, 1),
        "grade": "A" if score >= 80 else "B" if score >= 60 else "C" if score >= 40 else "D",
        "issues": reasons,
    }


# ---------------------------------------------------------------------------
# 10.4  Contradiction Detection
# ---------------------------------------------------------------------------

class ContradictionDetector:
    """Detect potential contradictions between artifact entries."""

    def __init__(self):
        self.contradictions: list[dict] = []

    def check(self, entries: list[dict]) -> list[dict]:
        """Find potential contradictions among entries about similar topics."""
        # Group by topic/title similarity
        topic_groups: dict[str, list[dict]] = defaultdict(list)
        for entry in entries:
            key_terms = set(entry.get("title", "").lower().split())
            # Group by first significant word
            for term in key_terms:
                if len(term) > 3:
                    topic_groups[term].append(entry)

        contradictions = []
        for term, group in topic_groups.items():
            if len(group) < 2:
                continue
            for i in range(len(group)):
                for j in range(i + 1, len(group)):
                    conflict = self._detect_conflict(group[i], group[j])
                    if conflict:
                        contradictions.append(conflict)

        self.contradictions = contradictions
        return contradictions

    def _detect_conflict(self, entry_a: dict, entry_b: dict) -> Optional[dict]:
        """Check two entries for potential conflicts."""
        content_a = (entry_a.get("content", "") or entry_a.get("definition", "")).lower()
        content_b = (entry_b.get("content", "") or entry_b.get("definition", "")).lower()

        # Look for opposing statements
        negation_pairs = [
            ("increases", "decreases"), ("better", "worse"),
            ("positive", "negative"), ("supports", "contradicts"),
            ("true", "false"), ("confirmed", "refuted"),
        ]

        for pos, neg in negation_pairs:
            if (pos in content_a and neg in content_b) or (neg in content_a and pos in content_b):
                return {
                    "entry_a": entry_a.get("title", entry_a.get("id", "")),
                    "entry_b": entry_b.get("title", entry_b.get("id", "")),
                    "type": "opposing_claim",
                    "indicators": [pos, neg],
                }

        return None


# ---------------------------------------------------------------------------
# 10.5  Temporal Decay
# ---------------------------------------------------------------------------

def apply_temporal_decay(entries: list[dict], half_life_days: int = 180) -> list[dict]:
    """Apply temporal decay to artifact relevance scores."""
    now = time.time()
    decayed = []

    for entry in entries:
        e = dict(entry)
        timestamp = entry.get("updated_at") or entry.get("created_at", "")
        try:
            # Parse ISO timestamp
            entry_time = time.mktime(time.strptime(timestamp[:19], "%Y-%m-%dT%H:%M:%S"))
        except (ValueError, TypeError):
            entry_time = now  # No timestamp = no decay

        age_days = (now - entry_time) / 86400
        decay_factor = 0.5 ** (age_days / half_life_days)

        e["relevance_decay"] = round(decay_factor, 4)
        e["age_days"] = round(age_days, 1)
        decayed.append(e)

    return decayed


# ---------------------------------------------------------------------------
# 10.6  Term Enrichment (Stub — uses LLM in production)
# ---------------------------------------------------------------------------

def enrich_terms(entry: dict, existing_terms: list[str]) -> list[str]:
    """
    Suggest additional related terms for an artifact entry.
    Basic heuristic version; production version uses LLM.
    """
    content = (entry.get("content", "") or entry.get("definition", "")).lower()
    title = entry.get("title", "").lower()
    all_text = f"{title} {content}"

    # Extract candidate terms (capitalized words, multi-word phrases)
    words = all_text.split()
    candidates = set()

    for i, word in enumerate(words):
        clean = re.sub(r"[^a-z0-9]", "", word)
        if len(clean) > 4 and clean not in existing_terms:
            candidates.add(clean)

    return list(candidates)[:10]


# ---------------------------------------------------------------------------
# 10.7  Export to Standard Formats
# ---------------------------------------------------------------------------

def export_to_bibtex(entries: list[dict]) -> str:
    """Export knowledge entries with references to BibTeX format."""
    bibtex = []
    for entry in entries:
        refs = entry.get("references", []) or entry.get("sources", [])
        for i, ref in enumerate(refs):
            author = ref.get("author", "Unknown")
            year = ref.get("year", "2024")
            title = ref.get("title", entry.get("title", "Untitled"))
            key = f"{author.split()[0].lower()}{year}_{i}"
            bibtex.append(
                f"@article{{{key},\n"
                f"  author = {{{author}}},\n"
                f"  title = {{{title}}},\n"
                f"  year = {{{year}}},\n"
                f"}}\n"
            )
    return "\n".join(bibtex)


def export_to_markdown(entries: list[dict]) -> str:
    """Export knowledge entries to a formatted Markdown document."""
    md = "# Knowledge Artifacts Export\n\n"
    md += f"_Exported: {time.strftime('%Y-%m-%d %H:%M:%S')}_\n\n---\n\n"

    for entry in entries:
        title = entry.get("title", "Untitled")
        content = entry.get("content", "") or entry.get("definition", "")
        md += f"## {title}\n\n{content}\n\n"

        if entry.get("examples"):
            md += "**Examples:**\n"
            for ex in entry["examples"]:
                md += f"- {ex}\n"
            md += "\n"

        quality = score_artifact_quality(entry)
        md += f"_Quality: {quality['grade']} ({quality['score']}/100)_\n\n---\n\n"

    return md


def export_to_csv(entries: list[dict]) -> str:
    """Export knowledge entries to CSV."""
    import csv
    from io import StringIO
    output = StringIO()
    writer = csv.DictWriter(output, fieldnames=["title", "content", "terms", "quality_score", "updated_at"])
    writer.writeheader()
    for entry in entries:
        quality = score_artifact_quality(entry)
        writer.writerow({
            "title": entry.get("title", ""),
            "content": (entry.get("content", "") or entry.get("definition", ""))[:500],
            "terms": ", ".join(entry.get("terms", [])),
            "quality_score": quality["score"],
            "updated_at": entry.get("updated_at", ""),
        })
    return output.getvalue()


# ---------------------------------------------------------------------------
# 10.8  Atlas Visualization Filtering
# ---------------------------------------------------------------------------

def filter_for_atlas(entries: list[dict], filters: dict = None) -> list[dict]:
    """Filter artifact entries for atlas visualization."""
    if not filters:
        return entries

    result = entries
    if "min_quality" in filters:
        result = [e for e in result if score_artifact_quality(e)["score"] >= filters["min_quality"]]
    if "topic" in filters:
        topic = filters["topic"].lower()
        result = [e for e in result if topic in (e.get("title", "") + " " + str(e.get("terms", ""))).lower()]
    if "max_age_days" in filters:
        result = apply_temporal_decay(result)
        result = [e for e in result if e.get("age_days", 0) <= filters["max_age_days"]]

    return result


# ---------------------------------------------------------------------------
# 10.9  Provenance Tracking
# ---------------------------------------------------------------------------

@dataclass
class ProvenanceRecord:
    """Track the origin and modification history of an artifact entry."""
    entry_id: str
    source_type: str  # "paper", "manual", "llm_generated", "imported"
    source_ref: str = ""
    created_by: str = ""
    created_at: str = ""
    modifications: list[dict] = field(default_factory=list)

    def add_modification(self, modifier: str, change_type: str, details: str = ""):
        self.modifications.append({
            "modifier": modifier,
            "change_type": change_type,
            "details": details,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        })


class ProvenanceTracker:
    """Track provenance for all artifact entries."""

    def __init__(self):
        self.records: dict[str, ProvenanceRecord] = {}

    def register(self, entry_id: str, source_type: str, **kwargs) -> ProvenanceRecord:
        record = ProvenanceRecord(
            entry_id=entry_id,
            source_type=source_type,
            created_at=time.strftime("%Y-%m-%dT%H:%M:%S"),
            **kwargs,
        )
        self.records[entry_id] = record
        return record

    def get(self, entry_id: str) -> Optional[ProvenanceRecord]:
        return self.records.get(entry_id)


# ---------------------------------------------------------------------------
# 10.10  User Annotations
# ---------------------------------------------------------------------------

class AnnotationManager:
    """Manage user-contributed annotations on artifact entries."""

    def __init__(self, store_path: Optional[Path] = None):
        self.store_path = store_path
        self.annotations: dict[str, list[dict]] = defaultdict(list)

    def add(self, entry_id: str, text: str, author: str = "user", annotation_type: str = "note"):
        """Add an annotation to an entry."""
        self.annotations[entry_id].append({
            "text": text,
            "author": author,
            "type": annotation_type,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        })

    def get(self, entry_id: str) -> list[dict]:
        return self.annotations.get(entry_id, [])

    def save(self):
        if self.store_path:
            try:
                with open(self.store_path, "w") as f:
                    json.dump(dict(self.annotations), f, indent=2)
            except Exception:
                pass
