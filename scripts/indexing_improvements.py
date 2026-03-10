#!/usr/bin/env python3
"""
Indexing Engine Improvements Module
====================================
Provides enhanced capabilities for chroma_index.py:
  1.1  OCR pipeline for scanned PDFs (enhanced)
  1.2  Parallel batch embedding
  1.3  Resumable indexing with checkpoint
  1.4  Content-aware chunk sizing
  1.5  Duplicate / near-duplicate detection (SimHash)
  1.6  Structured table extraction
  1.7  Embedding model version tracking
  1.8  Progress SSE broadcasting
  1.9  Ingest validation report
  1.10 Multi-language support
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import re
import time as _time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Optional

# ---------------------------------------------------------------------------
# 1.1  Enhanced OCR Pipeline
# ---------------------------------------------------------------------------

def ocr_pdf_page(path: str, page_num: int, dpi: int = 200, lang: str = "eng") -> str:
    """OCR a single PDF page using Tesseract. Returns extracted text or ''."""
    try:
        from pdf2image import convert_from_path  # type: ignore
        import pytesseract  # type: ignore
    except ImportError:
        return ""
    try:
        images = convert_from_path(
            path, dpi=dpi, first_page=page_num, last_page=page_num
        )
        if not images:
            return ""
        text = pytesseract.image_to_string(images[0], lang=lang)
        return (text or "").strip()
    except Exception:
        return ""


def enhanced_ocr_extract(
    path: Path,
    ocr_max_pages: int = 50,
    dpi: int = 200,
    lang: str = "eng",
    min_text_chars: int = 30,
    parallel_workers: int = 4,
) -> list[dict]:
    """
    Enhanced OCR: parallel Tesseract on pages with insufficient text.
    Falls back gracefully if dependencies are missing.
    """
    try:
        from pypdf import PdfReader  # type: ignore
    except ImportError:
        return []

    try:
        reader = PdfReader(str(path))
    except Exception:
        return []

    # Phase 1: try text extraction, flag pages that need OCR
    pages_needing_ocr: list[int] = []
    extracted: dict[int, str] = {}

    for idx, page in enumerate(reader.pages, start=1):
        try:
            text = (page.extract_text() or "").strip()
        except Exception:
            text = ""
        if len(text) >= min_text_chars:
            extracted[idx] = text
        else:
            pages_needing_ocr.append(idx)

    # Phase 2: parallel OCR on pages that need it
    if pages_needing_ocr:
        ocr_pages = pages_needing_ocr[:ocr_max_pages]
        with ThreadPoolExecutor(max_workers=parallel_workers) as pool:
            futures = {
                pool.submit(ocr_pdf_page, str(path), p, dpi, lang): p
                for p in ocr_pages
            }
            for future in as_completed(futures):
                page_num = futures[future]
                try:
                    text = future.result()
                    if text and len(text) >= min_text_chars:
                        extracted[page_num] = text
                except Exception:
                    pass

    # Assemble blocks
    blocks = []
    for page_num in sorted(extracted.keys()):
        text = extracted[page_num]
        ocr_used = page_num in pages_needing_ocr
        blocks.append({
            "page": page_num,
            "section_heading": "",
            "text": text,
            "ocr_used": ocr_used,
        })
    return blocks


# ---------------------------------------------------------------------------
# 1.2  Parallel Batch Embedding
# ---------------------------------------------------------------------------

def parallel_gemini_embed(
    texts: list[str],
    model: str = "gemini-embedding-001",
    task_type: str = "RETRIEVAL_DOCUMENT",
    max_concurrent: int = 3,
    batch_size: int = 20,
) -> list[list[float]]:
    """
    Embed texts using Gemini API with concurrent batch requests.
    Sends up to `max_concurrent` batches in parallel for ~3x speedup.
    """
    api_key = os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY") or ""
    if not api_key:
        return []
    try:
        import requests  # type: ignore
    except ImportError:
        return []

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:batchEmbedContents?key={api_key}"

    # Split into sub-batches
    sub_batches = []
    for i in range(0, len(texts), batch_size):
        sub_batches.append(texts[i : i + batch_size])

    all_vectors: list[list[float] | None] = [None] * len(sub_batches)

    def embed_batch(batch_idx: int, batch: list[str]) -> tuple[int, list]:
        requests_body = [
            {
                "model": f"models/{model}",
                "content": {"parts": [{"text": t[:8192]}]},
                "taskType": task_type,
            }
            for t in batch
        ]
        for retry in range(4):
            try:
                resp = requests.post(url, json={"requests": requests_body}, timeout=120)
                if resp.status_code == 429:
                    wait = 60 * (retry + 1)
                    _time.sleep(wait)
                    continue
                if resp.status_code != 200:
                    return batch_idx, []
                data = resp.json()
                vectors = [e.get("values", []) for e in data.get("embeddings", [])]
                return batch_idx, vectors
            except Exception:
                return batch_idx, []
        return batch_idx, []

    with ThreadPoolExecutor(max_workers=max_concurrent) as pool:
        futures = {
            pool.submit(embed_batch, i, batch): i
            for i, batch in enumerate(sub_batches)
        }
        for future in as_completed(futures):
            batch_idx, vectors = future.result()
            all_vectors[batch_idx] = vectors

    # Flatten
    result = []
    for batch_vecs in all_vectors:
        if batch_vecs is None:
            return []  # A batch failed
        result.extend(batch_vecs)

    return result if len(result) == len(texts) else []


# ---------------------------------------------------------------------------
# 1.3  Resumable Indexing with Checkpoint
# ---------------------------------------------------------------------------

class IndexCheckpoint:
    """Saves/loads indexing progress for crash recovery."""

    def __init__(self, checkpoint_path: Path):
        self.path = checkpoint_path
        self.data: dict = {
            "processed_files": [],
            "last_folder": "",
            "files_seen": 0,
            "chunks_added": 0,
            "started_at": "",
            "last_updated": "",
        }
        self._load()

    def _load(self):
        if self.path.exists():
            try:
                self.data = json.loads(self.path.read_text(encoding="utf-8"))
            except Exception:
                pass

    def save(self):
        self.data["last_updated"] = _time.strftime("%Y-%m-%dT%H:%M:%S")
        try:
            self.path.write_text(json.dumps(self.data, indent=1), encoding="utf-8")
        except Exception:
            pass

    def is_processed(self, file_sha: str) -> bool:
        return file_sha in set(self.data.get("processed_files", []))

    def mark_processed(self, file_sha: str):
        if file_sha not in self.data.get("processed_files", []):
            self.data.setdefault("processed_files", []).append(file_sha)

    def update_progress(self, folder: str, files_seen: int, chunks_added: int):
        self.data["last_folder"] = folder
        self.data["files_seen"] = files_seen
        self.data["chunks_added"] = chunks_added

    def clear(self):
        """Clear checkpoint after successful completion."""
        if self.path.exists():
            try:
                self.path.unlink()
            except Exception:
                pass

    @property
    def resumed(self) -> bool:
        return bool(self.data.get("processed_files"))

    @property
    def stats(self) -> dict:
        return {
            "files_checkpointed": len(self.data.get("processed_files", [])),
            "last_folder": self.data.get("last_folder", ""),
            "last_updated": self.data.get("last_updated", ""),
        }


# ---------------------------------------------------------------------------
# 1.4  Content-Aware Chunk Sizing
# ---------------------------------------------------------------------------

def content_aware_chunk_params(
    doc_type: str, ext: str, total_words: int
) -> tuple[int, int]:
    """
    Return (chunk_size, overlap) tailored to the document type.
    Longer chunks for narrative text, shorter for tabular/data.
    """
    # Data files — short chunks, low overlap
    if doc_type in ("data_table", "dataset") or ext in (".csv", ".tsv", ".xlsx", ".xls", ".dta"):
        return 800, 50
    # Code files — medium chunks, low overlap (preserve function blocks)
    if doc_type == "code" or ext in (".py", ".r", ".sql", ".do", ".js", ".ts"):
        return 1200, 100
    # Thesis chapters, long narrative — large chunks, generous overlap
    if doc_type in ("thesis_chapter",) or total_words > 8000:
        return 2400, 350
    # Academic papers — standard academic chunk
    if doc_type in ("paper", "journal_article") or ext == ".pdf":
        return 1800, 250
    # Slides — small chunks (one per slide usually)
    if doc_type == "slide" or ext == ".pptx":
        return 600, 50
    # Notes, markdown — medium
    if doc_type in ("note",) or ext in (".md", ".txt", ".docx"):
        return 1500, 200
    # BibTeX / bibliography — small
    if ext in (".bib", ".tex"):
        return 1000, 100
    # Default
    return 1800, 250


# ---------------------------------------------------------------------------
# 1.5  Duplicate / Near-Duplicate Detection (SimHash)
# ---------------------------------------------------------------------------

def _simhash(text: str, hash_bits: int = 64) -> int:
    """
    Compute a SimHash fingerprint for near-duplicate detection.
    Two documents with hamming distance < 3 are near-duplicates.
    """
    tokens = re.findall(r"\b\w{3,}\b", text.lower())
    v = [0] * hash_bits
    for token in tokens:
        token_hash = int(hashlib.md5(token.encode("utf-8")).hexdigest(), 16)
        for i in range(hash_bits):
            if token_hash & (1 << i):
                v[i] += 1
            else:
                v[i] -= 1
    fingerprint = 0
    for i in range(hash_bits):
        if v[i] > 0:
            fingerprint |= 1 << i
    return fingerprint


def _hamming_distance(a: int, b: int) -> int:
    """Count differing bits between two SimHash fingerprints."""
    return bin(a ^ b).count("1")


class DuplicateDetector:
    """Detect near-duplicate documents using SimHash."""

    def __init__(self, threshold: int = 3):
        self.threshold = threshold
        self.fingerprints: dict[str, int] = {}  # sha256 -> simhash
        self.duplicates: list[tuple[str, str, int]] = []  # (sha1, sha2, distance)

    def check(self, sha256: str, text: str) -> Optional[str]:
        """
        Check if text is a near-duplicate of an already-seen document.
        Returns the SHA256 of the duplicate if found, else None.
        """
        if len(text) < 100:
            return None
        # Sample first 10K chars for speed
        fp = _simhash(text[:10000])
        for existing_sha, existing_fp in self.fingerprints.items():
            dist = _hamming_distance(fp, existing_fp)
            if dist <= self.threshold:
                self.duplicates.append((sha256, existing_sha, dist))
                return existing_sha
        self.fingerprints[sha256] = fp
        return None

    @property
    def report(self) -> list[dict]:
        return [
            {"file_sha": d[0], "duplicate_of": d[1], "hamming_distance": d[2]}
            for d in self.duplicates
        ]


# ---------------------------------------------------------------------------
# 1.6  Structured Table Extraction
# ---------------------------------------------------------------------------

def extract_table_from_text(text: str) -> list[dict]:
    """
    Extract structured tables from text.
    Detects markdown tables, pipe-delimited tables, and tab-separated tables.
    Returns list of {headers: [...], rows: [[...], ...], format: str}.
    """
    tables = []

    # Markdown / pipe-delimited tables
    lines = text.split("\n")
    table_lines = []
    in_table = False

    for line in lines:
        stripped = line.strip()
        if "|" in stripped and len(stripped.split("|")) >= 3:
            # Skip separator lines (---|----|---)
            if re.match(r"^[\s|:-]+$", stripped):
                in_table = True
                continue
            table_lines.append(stripped)
            in_table = True
        elif in_table and table_lines:
            # End of table
            if len(table_lines) >= 2:
                headers = [c.strip() for c in table_lines[0].split("|") if c.strip()]
                rows = []
                for tl in table_lines[1:]:
                    cells = [c.strip() for c in tl.split("|") if c.strip()]
                    if cells:
                        rows.append(cells)
                if headers and rows:
                    tables.append({
                        "headers": headers,
                        "rows": rows[:50],  # Cap at 50 rows
                        "format": "markdown_pipe",
                    })
            table_lines = []
            in_table = False

    # Flush trailing table
    if table_lines and len(table_lines) >= 2:
        headers = [c.strip() for c in table_lines[0].split("|") if c.strip()]
        rows = []
        for tl in table_lines[1:]:
            cells = [c.strip() for c in tl.split("|") if c.strip()]
            if cells:
                rows.append(cells)
        if headers and rows:
            tables.append({
                "headers": headers,
                "rows": rows[:50],
                "format": "markdown_pipe",
            })

    # Tab-separated tables (common in Stata output)
    tab_lines = [l for l in lines if "\t" in l and len(l.split("\t")) >= 3]
    if len(tab_lines) >= 3:
        headers = [c.strip() for c in tab_lines[0].split("\t") if c.strip()]
        rows = []
        for tl in tab_lines[1:50]:
            cells = [c.strip() for c in tl.split("\t")]
            rows.append(cells)
        if headers:
            tables.append({
                "headers": headers,
                "rows": rows,
                "format": "tab_separated",
            })

    return tables


def tables_to_searchable_text(tables: list[dict]) -> list[str]:
    """Convert extracted tables to searchable text blocks."""
    blocks = []
    for i, table in enumerate(tables):
        parts = [f"Table {i + 1}:"]
        parts.append("Columns: " + " | ".join(table.get("headers", [])))
        for row in table.get("rows", [])[:20]:
            row_text = " | ".join(str(c) for c in row)
            parts.append(row_text)
        if len(table.get("rows", [])) > 20:
            parts.append(f"... ({len(table['rows'])} rows total)")
        blocks.append("\n".join(parts))
    return blocks


# ---------------------------------------------------------------------------
# 1.7  Embedding Model Version Tracking
# ---------------------------------------------------------------------------

def get_embed_version_info(
    use_gemini: bool, gemini_model: str = "", local_model: str = ""
) -> dict:
    """Return version info to stamp on every chunk for migration tracking."""
    return {
        "embed_model": gemini_model if use_gemini else local_model,
        "embed_source": "gemini_api" if use_gemini else "local_sentence_transformer",
        "embed_dim": 3072 if use_gemini else 384,
        "embed_version": _time.strftime("%Y-%m-%d"),
    }


def check_embedding_migration_needed(
    collection, target_dim: int
) -> dict:
    """Check if existing collection has a different embedding dimension."""
    try:
        count = collection.count()
        if count == 0:
            return {"migration_needed": False, "reason": "empty_collection"}
        sample = collection.get(limit=1, include=["embeddings"])
        existing = (sample.get("embeddings") or [[]])[0]
        existing_dim = len(existing) if existing else 0
        if existing_dim > 0 and existing_dim != target_dim:
            return {
                "migration_needed": True,
                "existing_dim": existing_dim,
                "target_dim": target_dim,
                "existing_count": count,
            }
        return {"migration_needed": False, "current_dim": existing_dim}
    except Exception as e:
        return {"migration_needed": False, "error": str(e)}


# ---------------------------------------------------------------------------
# 1.8  Progress SSE Broadcasting
# ---------------------------------------------------------------------------

class IndexProgressBroadcaster:
    """
    Publishes indexing progress that can be consumed by SSE endpoints.
    Writes to a JSON file that the server can poll or stream.
    """

    def __init__(self, progress_file: Path):
        self.path = progress_file
        self.state: dict = {
            "status": "idle",
            "phase": "",
            "current_file": "",
            "current_folder": "",
            "files_total": 0,
            "files_processed": 0,
            "files_skipped": 0,
            "chunks_added": 0,
            "errors": 0,
            "eta_minutes": None,
            "started_at": "",
            "last_updated": "",
            "rate_files_per_min": 0.0,
        }
        self._start_time: float = 0

    def start(self, total_estimate: int = 0):
        self._start_time = _time.time()
        self.state.update({
            "status": "running",
            "phase": "scanning",
            "files_total": total_estimate,
            "files_processed": 0,
            "started_at": _time.strftime("%Y-%m-%dT%H:%M:%S"),
        })
        self._write()

    def update(
        self,
        file_name: str = "",
        folder: str = "",
        processed: int = 0,
        skipped: int = 0,
        chunks: int = 0,
        errors: int = 0,
        phase: str = "",
    ):
        elapsed = _time.time() - self._start_time if self._start_time else 0
        rate = processed / (elapsed / 60) if elapsed > 60 else 0
        remaining = self.state["files_total"] - processed
        eta = remaining / rate if rate > 0 else None

        self.state.update({
            "current_file": file_name,
            "current_folder": folder,
            "files_processed": processed,
            "files_skipped": skipped,
            "chunks_added": chunks,
            "errors": errors,
            "rate_files_per_min": round(rate, 1),
            "eta_minutes": round(eta, 1) if eta else None,
            "last_updated": _time.strftime("%Y-%m-%dT%H:%M:%S"),
        })
        if phase:
            self.state["phase"] = phase
        self._write()

    def complete(self, summary: dict):
        self.state.update({
            "status": "complete",
            "phase": "done",
            "last_updated": _time.strftime("%Y-%m-%dT%H:%M:%S"),
            **summary,
        })
        self._write()

    def error(self, message: str):
        self.state.update({
            "status": "error",
            "error_message": message,
            "last_updated": _time.strftime("%Y-%m-%dT%H:%M:%S"),
        })
        self._write()

    def _write(self):
        try:
            self.path.write_text(json.dumps(self.state, indent=2), encoding="utf-8")
        except Exception:
            pass


# ---------------------------------------------------------------------------
# 1.9  Ingest Validation Report
# ---------------------------------------------------------------------------

class IngestValidator:
    """Tracks extraction failures and generates a validation report."""

    def __init__(self):
        self.successes: list[dict] = []
        self.failures: list[dict] = []
        self.warnings: list[dict] = []
        self.stats: dict = {
            "total_files": 0,
            "successful": 0,
            "failed": 0,
            "warnings": 0,
            "ocr_used": 0,
            "empty_text": 0,
            "password_protected": 0,
            "corrupt": 0,
            "unsupported_encoding": 0,
        }

    def record_success(self, path: str, chunks: int, ocr_used: bool = False):
        self.stats["total_files"] += 1
        self.stats["successful"] += 1
        if ocr_used:
            self.stats["ocr_used"] += 1
        self.successes.append({
            "path": path, "chunks": chunks, "ocr_used": ocr_used,
        })

    def record_failure(self, path: str, reason: str, error: str = ""):
        self.stats["total_files"] += 1
        self.stats["failed"] += 1
        category = "unknown"
        if "password" in error.lower() or "encrypted" in error.lower():
            category = "password_protected"
            self.stats["password_protected"] += 1
        elif "corrupt" in error.lower() or "invalid" in error.lower():
            category = "corrupt"
            self.stats["corrupt"] += 1
        elif "encoding" in error.lower() or "codec" in error.lower():
            category = "unsupported_encoding"
            self.stats["unsupported_encoding"] += 1
        elif "empty" in reason.lower() or "no text" in reason.lower():
            category = "empty_text"
            self.stats["empty_text"] += 1

        self.failures.append({
            "path": path, "reason": reason, "error": error, "category": category,
        })

    def record_warning(self, path: str, message: str):
        self.stats["warnings"] += 1
        self.warnings.append({"path": path, "message": message})

    def generate_report(self, output_path: Path):
        """Write a structured validation report."""
        report = {
            "generated_at": _time.strftime("%Y-%m-%dT%H:%M:%S"),
            "summary": self.stats,
            "failures": self.failures,
            "warnings": self.warnings[:100],  # Cap warnings
        }

        # Group failures by category
        by_category: dict[str, list] = {}
        for f in self.failures:
            cat = f.get("category", "unknown")
            by_category.setdefault(cat, []).append(f)
        report["failures_by_category"] = {
            cat: {"count": len(items), "files": [i["path"] for i in items[:20]]}
            for cat, items in by_category.items()
        }

        try:
            output_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        except Exception:
            pass

        return report


# ---------------------------------------------------------------------------
# 1.10  Multi-Language Support
# ---------------------------------------------------------------------------

# Common language patterns for detection
_LANG_PATTERNS = {
    "es": re.compile(r"\b(el|la|los|las|del|en|por|con|una|para|que|como|más|pero|también|esta|este|estos|estas)\b", re.I),
    "fr": re.compile(r"\b(le|la|les|des|une|dans|pour|avec|qui|que|sur|sont|cette|ces|aux|très|mais|aussi|entre)\b", re.I),
    "de": re.compile(r"\b(der|die|das|ein|eine|und|ist|von|mit|den|dem|auf|für|als|nach|sich|werden|oder|über)\b", re.I),
    "pt": re.compile(r"\b(de|da|do|dos|das|em|para|com|uma|que|como|mais|mas|também|esta|este|são|pelo|pela)\b", re.I),
    "it": re.compile(r"\b(il|lo|la|gli|una|del|nel|per|con|che|più|anche|questa|questo|sono|degli|dalla|alla)\b", re.I),
}


def detect_language(text: str, sample_size: int = 2000) -> str:
    """
    Lightweight language detection using stopword frequency.
    Returns ISO 639-1 code: 'en', 'es', 'fr', 'de', 'pt', 'it'.
    Default is 'en' for texts that don't strongly match another language.
    """
    sample = text[:sample_size].lower()
    words = re.findall(r"\b\w{2,}\b", sample)
    total = max(len(words), 1)

    scores: dict[str, float] = {}
    for lang_code, pattern in _LANG_PATTERNS.items():
        matches = pattern.findall(sample)
        scores[lang_code] = len(matches) / total

    # English detection — common English words
    en_words = {"the", "and", "is", "in", "to", "of", "a", "for", "that", "with",
                "on", "are", "by", "this", "from", "an", "be", "as", "or", "which"}
    en_count = sum(1 for w in words if w in en_words)
    scores["en"] = en_count / total

    if not scores:
        return "en"

    best_lang = max(scores, key=lambda k: scores[k])
    best_score = scores[best_lang]

    # Require a minimum confidence threshold
    if best_score < 0.03:
        return "en"
    return best_lang


def get_tesseract_lang(iso_code: str) -> str:
    """Map ISO 639-1 code to Tesseract language code."""
    mapping = {
        "en": "eng", "es": "spa", "fr": "fra", "de": "deu",
        "pt": "por", "it": "ita", "nl": "nld", "ru": "rus",
        "zh": "chi_sim", "ja": "jpn", "ko": "kor", "ar": "ara",
    }
    return mapping.get(iso_code, "eng")


# ---------------------------------------------------------------------------
# Integration helper: apply all improvements to an indexing run
# ---------------------------------------------------------------------------

def create_improvement_context(app_state: Path) -> dict:
    """
    Create all improvement objects for an indexing run.
    Returns a context dict to be merged into the main cfg.
    """
    checkpoint = IndexCheckpoint(app_state / "edith_index_checkpoint.json")
    progress = IndexProgressBroadcaster(app_state / "edith_index_progress.json")
    validator = IngestValidator()
    dedup = DuplicateDetector(threshold=3)

    return {
        "checkpoint": checkpoint,
        "progress": progress,
        "validator": validator,
        "dedup": dedup,
        "content_aware_chunk_params": content_aware_chunk_params,
        "detect_language": detect_language,
        "get_embed_version_info": get_embed_version_info,
        "enhanced_ocr_extract": enhanced_ocr_extract,
        "parallel_gemini_embed": parallel_gemini_embed,
        "extract_table_from_text": extract_table_from_text,
        "tables_to_searchable_text": tables_to_searchable_text,
    }
