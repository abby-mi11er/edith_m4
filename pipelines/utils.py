
import os
import re
from pathlib import Path
from dotenv import load_dotenv

try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None

try:
    from docx import Document
except ImportError:
    Document = None

SUPPORTED_EXTS = {".pdf", ".txt", ".md", ".docx", ".bib", ".tex"}
IGNORE_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__"}

def load_env():
    candidates = [
        Path.cwd() / ".env",
        Path(__file__).parent.parent / ".env",
        Path.home() / "Library" / "Application Support" / "Edith" / ".env",
    ]
    for p in candidates:
        if p.exists():
            load_dotenv(dotenv_path=p, override=True)
            return

def clean_text(text: str):
    s = str(text or "")
    s = s.replace("\x00", " ")
    s = re.sub(r"\s+", " ", s)
    return s.strip()

def iter_docs(root: Path):
    if not root.exists():
        return
    for base, dirs, files in os.walk(root, followlinks=True):
        dirs[:] = [d for d in dirs if d not in IGNORE_DIRS and not d.startswith(".")]
        for fn in files:
            if fn.startswith("."):
                continue
            p = Path(base) / fn
            if p.suffix.lower() in SUPPORTED_EXTS:
                yield p

def read_doc_text(path: Path, max_chars: int = 200000) -> str:
    ext = path.suffix.lower()
    text = ""
    try:
        if ext in {".txt", ".md", ".bib", ".tex"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
        elif ext == ".pdf" and PdfReader:
            reader = PdfReader(str(path))
            parts = []
            # heuristics: limit pages to avoid massive docs crashing
            for p in reader.pages[:150]:
                parts.append(p.extract_text() or "")
            text = "\n".join(parts)
        elif ext == ".docx" and Document:
            doc = Document(str(path))
            text = "\n".join([p.text for p in doc.paragraphs])
    except Exception as e:
        print(f"Error reading {path}: {e}")
        return ""
    
    return text[:max_chars]
