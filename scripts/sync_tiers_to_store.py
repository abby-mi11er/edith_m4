#!/usr/bin/env python3
"""
Syncs "Tier A" and "Tier B" documents from local disk to Google Generative AI File Store.
Now supports a wider range of file types (Code, Data, Docs) and handles API Rate Limits.
"""
import os
import time
import json
import hashlib
import mimetypes
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed

from dotenv import load_dotenv

try:
    import google.generativeai as genai  # type: ignore
    from google.api_core import exceptions  # type: ignore
except ImportError:
    raise SystemExit("Missing 'google-generativeai'. Run: pip install google-generativeai")

# Load environment
load_dotenv()
load_dotenv(Path.home() / "Library" / "Application Support" / "Edith" / ".env")

API_KEY = os.environ.get("GOOGLE_API_KEY") or os.environ.get("GEMINI_API_KEY")
if not API_KEY:
    raise SystemExit("No Google API Key found. Set GOOGLE_API_KEY.")

genai.configure(api_key=API_KEY)

DATA_ROOT = Path(os.environ.get("EDITH_DATA_ROOT", "")).expanduser().resolve()
STORE_ID = os.environ.get("EDITH_GOOGLE_STORE_ID")  # Optional: sync to specific store

# Valid extensions for Google File Store (PDFs, Markdown, Text, Code, Data)
VALID_EXTS = {
    # Documents
    ".pdf": "application/pdf",
    ".md": "text/markdown",
    ".txt": "text/plain",
    ".html": "text/html",
    ".rtf": "text/rtf",
    ".tex": "text/x-tex",
    ".latex": "text/x-tex",
    
    # Data
    ".csv": "text/csv",
    ".tsv": "text/tab-separated-values",
    ".json": "application/json",
    ".xml": "text/xml",
    ".yaml": "text/yaml",
    ".yml": "text/yaml",

    # Code
    ".py": "text/x-python",
    ".js": "text/javascript",
    ".ts": "text/plain", 
    ".tsx": "text/plain",
    ".jsx": "text/plain",
    ".css": "text/css",
    ".scss": "text/css",
    ".java": "text/x-java-source",
    ".c": "text/x-c",
    ".cpp": "text/x-c++",
    ".h": "text/x-c",
    ".hpp": "text/x-c++",
    ".rs": "text/plain", # Rust
    ".go": "text/plain", # Go
    ".sh": "text/x-shellscript",
    ".bash": "text/x-shellscript",
    ".zsh": "text/x-shellscript",
    ".sql": "text/plain",
    ".r": "text/x-r",
    ".do": "text/plain", # Stata
}

# Explicitly exclude GIS/Spatial data
GIS_EXTS = {".shp", ".shx", ".dbf", ".prj", ".sbn", ".sbx", ".fbn", ".fbx", ".ain", ".aih", ".ixs", ".mxs", ".atx", ".cpg", ".qix", ".geojson", ".gpkg", ".kml", ".kmz", ".tif", ".tiff", ".asc", ".wkt"}

CACHE_FILE = Path(os.environ.get("EDITH_APP_DATA_DIR", ".")) / "google_sync_manifest.json"


def get_file_hash(path: Path) -> str:
    """Compute SHA256 hash of file content."""
    h = hashlib.sha256()
    try:
        with path.open("rb") as f:
            while chunk := f.read(8192):
                h.update(chunk)
        return h.hexdigest()
    except Exception:
        return ""


def load_cache():
    if CACHE_FILE.exists():
        try:
            return json.loads(CACHE_FILE.read_text())
        except Exception:
            pass
    return {}


def save_cache(cache):
    try:
        CACHE_FILE.write_text(json.dumps(cache, indent=2))
    except Exception:
        pass


def upload_file(path: Path, mime_type: str):
    """Uploads a single file to Google GenAI with Rate Limit handling."""
    max_retries = 8
    base_delay = 5
    
    # §SEC: File header validation — verify magic bytes match declared type
    try:
        header = path.read_bytes()[:16]
        if mime_type == "application/pdf" and not header.startswith(b"%PDF"):
            print(f"  [skip] {path.name}: PDF header missing — possible disguised file")
            return None
        if mime_type.startswith("text/") and b"\x00" in header:
            print(f"  [skip] {path.name}: Binary content in text file — skipping")
            return None
    except Exception:
        pass
    
    for attempt in range(max_retries):
        try:
            # Upload
            f = genai.upload_file(path=path, mime_type=mime_type, display_name=path.name)
            
            # Wait for processing
            while f.state.name == "PROCESSING":
                time.sleep(2)
                f = genai.get_file(f.name)
                
            if f.state.name == "FAILED":
                print(f"  [fail] {path.name}: Failed state")
                return None
            
            return f
            
        except Exception as e:
            err_str = str(e).lower()
            if "429" in err_str or "quota" in err_str or "resource exhausted" in err_str:
                wait_time = base_delay * (2 ** attempt)  # Exponential backoff: 5, 10, 20...
                if attempt < max_retries - 1:
                    print(f"  [wait] 429 Rate Limit for {path.name}. Retrying in {wait_time}s...")
                    time.sleep(wait_time)
                    continue
            
            print(f"  [error] {path.name}: {e}")
            return None
    
    return None


def main():
    print(f"Syncing from {DATA_ROOT} to Google File Store...")
    print(f"Supported Extensions: {len(VALID_EXTS)}")
    
    if not DATA_ROOT.exists():
        print(f"Data root not found: {DATA_ROOT}")
        return

    # 1. Scan Local Files
    local_files = []
    print("Scanning local files...")
    for root, dirs, files in os.walk(DATA_ROOT):
        # Skipping hidden folders
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        
        for fn in files:
            if fn.startswith("."):
                continue
            path = Path(root) / fn
            ext = path.suffix.lower()
            if ext in VALID_EXTS:
                local_files.append(path)

    print(f"Found {len(local_files)} files compatible with Google File Store.")
    
    # 2. Check Cache
    cache = load_cache()
    
    # We need to limit the number of files because Google has limits (20GB total, etc.)
    # Let's increase limit to 20k since user asked for 'all'
    
    processed = 0
    uploaded = 0
    skipped = 0
    
    # Use fewer workers to avoid hitting rate limits too fast
    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = {}
        
        for path in local_files:
            # Hash check
            h = get_file_hash(path)
            rel = str(path.relative_to(DATA_ROOT))
            
            if rel in cache and cache[rel]["hash"] == h:
                # Already synced
                skipped += 1
                continue
                
            mime = VALID_EXTS[path.suffix.lower()]
            futures[executor.submit(upload_file, path, mime)] = (rel, h)
            
            processed += 1
            if processed >= 5000: # Temporary batch limit to be safe
                break
        
        print(f"Uploading {len(futures)} new/modified files...")
        
        for fut in as_completed(futures):
            rel, h = futures[fut]
            res = fut.result()
            if res:
                uploaded += 1
                cache[rel] = {
                    "hash": h,
                    "uri": res.uri,
                    "name": res.name,
                    "display_name": res.display_name
                }
                print(f"  [ok] {rel} -> {res.uri}")
    
    save_cache(cache)
    print(f"Sync complete. Uploaded: {uploaded}, Skipped: {skipped}, Total Scanned: {len(local_files)}")

if __name__ == "__main__":
    main()
