#!/usr/bin/env python3
"""
Edith Reading Gaps Report — Find readings you're missing.

Scans syllabus PDFs for reading lists (author-year patterns),
cross-references against indexed files, and reports what's missing.

Usage:
    python scripts/find_reading_gaps.py
    python scripts/find_reading_gaps.py --syllabus-dir "path/to/syllabi"
"""

import os
import re
import sys
import json
from pathlib import Path
from difflib import SequenceMatcher

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env", override=False)
except ImportError:
    pass


# Patterns to extract reading references from syllabus text
READING_PATTERNS = [
    # Author (Year). Title
    re.compile(r"([A-Z][a-z]+(?:\s+(?:&|and)\s+[A-Z][a-z]+)*)\s*\((\d{4})\)\.\s*(.+?)(?:\.|$)", re.M),
    # Author, Year, "Title"
    re.compile(r'([A-Z][a-z]+(?:,?\s+(?:&|and)\s+[A-Z][a-z]+)*),?\s+(\d{4}),?\s+["“](.+?)["”]', re.M),
    # Author Year — just author+year pairing
    re.compile(r"([A-Z][a-z]+(?:\s+(?:&|and)\s+[A-Z][a-z]+)*)\s+\((\d{4})\)", re.M),
]

SYLLABUS_KEYWORDS = {"syllabus", "schedule", "reading", "course", "assigned", "required"}


def is_syllabus(path: Path) -> bool:
    """Heuristic: does this file look like a syllabus?"""
    name_lower = path.stem.lower()
    return any(kw in name_lower for kw in SYLLABUS_KEYWORDS)


def extract_text(path: Path) -> str:
    """Extract text from a file."""
    ext = path.suffix.lower()
    if ext == ".pdf":
        try:
            import fitz
            doc = fitz.open(str(path))
            text = "\n".join(page.get_text("text") for page in doc)
            doc.close()
            return text
        except Exception:
            pass
        try:
            from pypdf import PdfReader
            reader = PdfReader(str(path))
            return "\n".join(p.extract_text() or "" for p in reader.pages)
        except Exception:
            return ""
    elif ext == ".docx":
        try:
            from docx import Document
            doc = Document(str(path))
            return "\n".join(p.text for p in doc.paragraphs)
        except Exception:
            return ""
    elif ext in {".txt", ".md"}:
        try:
            return path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            return ""
    return ""


def extract_readings(text: str) -> list:
    """Extract reading references from syllabus text."""
    readings = []
    seen = set()
    for pattern in READING_PATTERNS:
        for match in pattern.finditer(text):
            groups = match.groups()
            author = groups[0].strip()
            year = groups[1].strip()
            title = groups[2].strip() if len(groups) > 2 else ""
            key = f"{author.lower()}_{year}"
            if key not in seen:
                seen.add(key)
                readings.append({
                    "author": author,
                    "year": year,
                    "title": title,
                })
    return readings


def fuzzy_match(needle: str, haystack: str) -> float:
    """Calculate fuzzy match ratio."""
    return SequenceMatcher(None, needle.lower(), haystack.lower()).ratio()


def find_best_match(reading: dict, filenames: list) -> tuple:
    """Find the best matching file for a reading reference.

    Returns: (best_filename, confidence)
    """
    author = reading["author"].lower()
    year = reading.get("year", "")
    title = reading.get("title", "").lower()

    best_score = 0.0
    best_file = None

    for fname in filenames:
        fname_lower = fname.lower()
        score = 0.0

        # Author name match
        if author.split()[0] in fname_lower:
            score += 0.4

        # Year match
        if year and year in fname_lower:
            score += 0.3

        # Title fuzzy match
        if title:
            stem = Path(fname).stem.lower().replace("_", " ").replace("-", " ")
            title_sim = fuzzy_match(title[:50], stem)
            score += title_sim * 0.3

        if score > best_score:
            best_score = score
            best_file = fname

    return best_file, best_score


def scan_indexed_files(data_root: Path) -> list:
    """Get list of all indexable files."""
    exts = {".pdf", ".docx", ".txt", ".md"}
    files = []
    for root, dirs, fnames in os.walk(str(data_root), followlinks=True):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for f in fnames:
            if Path(f).suffix.lower() in exts:
                files.append(f)
    return files


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Find missing readings")
    parser.add_argument("--syllabus-dir", default="", help="Directory containing syllabi")
    parser.add_argument("--output", default="", help="Output JSON file")
    args = parser.parse_args()

    data_root = Path(os.environ.get("EDITH_DATA_ROOT", "")).expanduser().resolve()
    if not data_root.exists():
        print(f"EDITH_DATA_ROOT not found: {data_root}")
        sys.exit(1)

    syllabus_dir = Path(args.syllabus_dir).expanduser() if args.syllabus_dir else data_root

    # Find all indexed files
    print(f"Scanning indexed files in {data_root}...")
    indexed_files = scan_indexed_files(data_root)
    print(f"Found {len(indexed_files)} files in library")

    # Find syllabi
    syllabi = []
    for root, dirs, fnames in os.walk(str(syllabus_dir), followlinks=True):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for f in fnames:
            p = Path(root) / f
            if p.suffix.lower() in {".pdf", ".docx", ".txt", ".md"} and is_syllabus(p):
                syllabi.append(p)

    if not syllabi:
        # Fall back: scan ALL PDFs for reading list patterns
        print("No files with 'syllabus' in name found. Scanning all PDFs for reading lists...")
        for root, dirs, fnames in os.walk(str(data_root), followlinks=True):
            dirs[:] = [d for d in dirs if not d.startswith(".")]
            for f in fnames:
                if f.lower().endswith(".pdf"):
                    syllabi.append(Path(root) / f)
        syllabi = syllabi[:50]  # Cap to avoid processing too many

    print(f"Scanning {len(syllabi)} files for reading lists...")

    all_readings = []
    for syl in syllabi:
        text = extract_text(syl)
        readings = extract_readings(text)
        if readings:
            print(f"  {syl.name}: {len(readings)} readings found")
            for r in readings:
                r["from_syllabus"] = syl.name
                best_file, confidence = find_best_match(r, indexed_files)
                r["best_match"] = best_file
                r["confidence"] = round(confidence, 2)
                r["status"] = "found" if confidence >= 0.5 else "missing"
                all_readings.append(r)

    # Report
    found = [r for r in all_readings if r["status"] == "found"]
    missing = [r for r in all_readings if r["status"] == "missing"]

    print(f"\n{'='*60}")
    print(f"READING GAPS REPORT")
    print(f"{'='*60}")
    print(f"Total references extracted: {len(all_readings)}")
    print(f"Found in library:           {len(found)} ✅")
    print(f"Missing/uncertain:          {len(missing)} ❌")
    print()

    if missing:
        print("MISSING READINGS:")
        print("-" * 40)
        for r in sorted(missing, key=lambda x: x.get("from_syllabus", "")):
            author = r["author"]
            year = r.get("year", "")
            title = r.get("title", "")[:60]
            syl = r.get("from_syllabus", "")
            if title:
                print(f"  [{syl}] {author} ({year}). {title}")
            else:
                print(f"  [{syl}] {author} ({year})")

    output_path = Path(args.output) if args.output else data_root.parent / "reading_gaps_report.json"
    output_path.write_text(json.dumps(all_readings, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nFull report saved to: {output_path}")


if __name__ == "__main__":
    main()
