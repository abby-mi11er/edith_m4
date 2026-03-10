"""
Edith Environment Utilities — Single source of truth.

Consolidates environment loading, path resolution, and .env file management
that was previously duplicated across 10+ files.

Usage:
    from edith.env import load_env, get_app_data_dir, get_data_root, get_chroma_dir
"""

from __future__ import annotations

import os
from pathlib import Path


def project_root() -> Path:
    """Return the Edith project root (parent of this package)."""
    return Path(__file__).resolve().parent.parent


def load_env(override: bool = False) -> None:
    """Load .env from project root and standard locations.

    Searches (in order):
    1. <project_root>/.env
    2. ~/Library/Application Support/Edith/.env
    3. Current working directory .env

    Only the first existing file is loaded (unless override=True loads all).
    """
    try:
        from dotenv import load_dotenv as _load
    except ImportError:
        return

    candidates = [
        project_root() / ".env",
        Path.home() / "Library" / "Application Support" / "Edith" / ".env",
        Path.cwd() / ".env",
    ]
    seen: set[str] = set()
    for path in candidates:
        key = str(path.resolve())
        if key in seen:
            continue
        seen.add(key)
        if path.exists():
            _load(dotenv_path=path, override=override)
            if not override:
                return  # First hit is enough


def get_app_data_dir(override: str = "") -> Path:
    """Resolve the Edith application data directory."""
    if override:
        return Path(override).expanduser().resolve()
    raw = (os.getenv("EDITH_APP_DATA_DIR") or "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return (Path.home() / "Library" / "Application Support" / "Edith").resolve()


def get_data_root(override: str = "") -> Path:
    """Resolve EDITH_DATA_ROOT (the document library)."""
    if override:
        return Path(override).expanduser().resolve()
    raw = (os.getenv("EDITH_DATA_ROOT") or "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return Path.home() / ".edith_missing_data_root"


def get_chroma_dir(override: str = "", app_data: Path | None = None) -> Path:
    """Resolve the Chroma database directory."""
    if override:
        return Path(override).expanduser().resolve()
    raw = (os.getenv("EDITH_CHROMA_DIR") or "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    if app_data is None:
        app_data = get_app_data_dir()
    return (app_data / "chroma").resolve()


def upsert_env_values(path: Path, updates: dict[str, str]) -> None:
    """Write or update key=value pairs in a .env file.

    - Preserves comments and ordering.
    - Removes old lines for updated keys, appends new values at the end.
    - Sets file permissions to 0o600 for safety.
    """
    existing_lines: list[str] = []
    if path.exists():
        existing_lines = path.read_text(encoding="utf-8").splitlines(keepends=True)

    keys = set(updates.keys())
    kept: list[str] = []
    for line in existing_lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            kept.append(line)
            continue
        key = stripped.split("=", 1)[0].strip()
        if key in keys:
            continue  # Will be re-appended below
        kept.append(line)

    if kept and not kept[-1].endswith("\n"):
        kept[-1] = kept[-1] + "\n"

    for k, v in updates.items():
        kept.append(f"{k}={v}\n")

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(kept), encoding="utf-8")
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def read_doc_text(path: Path, max_chars: int = 120_000) -> str:
    """Extract text from common document formats (PDF, DOCX, TXT, MD).

    This is the canonical text extraction for pipelines that just need
    raw text, not chunked blocks.
    """
    ext = path.suffix.lower()
    text = ""

    if ext == ".pdf":
        # Try PyMuPDF first (better quality)
        try:
            import fitz
            doc = fitz.open(str(path))
            pages = []
            for page in doc:
                pages.append(page.get_text("text") or "")
            doc.close()
            text = "\n".join(pages)
        except Exception:
            # Fallback to pypdf
            try:
                from pypdf import PdfReader
                reader = PdfReader(str(path))
                text = "\n".join(p.extract_text() or "" for p in reader.pages)
            except Exception:
                text = ""
    elif ext == ".docx":
        try:
            from docx import Document
            doc = Document(str(path))
            text = "\n".join(p.text for p in doc.paragraphs)
        except Exception:
            text = ""
    elif ext in {".txt", ".md", ".json", ".jsonl", ".csv", ".tsv"}:
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            text = ""

    return text[:max_chars].strip()
