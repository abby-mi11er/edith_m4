#!/usr/bin/env python3
"""
Edith File Watcher — Auto-indexes new/modified files in EDITH_DATA_ROOT.

Runs as a background daemon. Detects file changes via macOS FSEvents (watchdog),
debounces rapid changes, and incrementally upserts to Chroma.

Usage:
    python scripts/file_watcher.py            # Run in foreground
    python scripts/file_watcher.py --daemon    # Run as background daemon
    python scripts/file_watcher.py --stop      # Stop the daemon
"""

import os
import sys
import time
import signal
import hashlib
import logging
from pathlib import Path
from datetime import datetime

# -- Setup paths --
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from dotenv import load_dotenv
    load_dotenv(ROOT / ".env", override=False)
except ImportError:
    pass

APP_STATE = Path(os.environ.get("EDITH_APP_DATA_DIR", str(ROOT))).expanduser().resolve()
PID_FILE = APP_STATE / ".edith_watch.pid"
LOG_FILE = APP_STATE / ".edith_watch.log"

INDEXABLE_EXTS = {
    ".pdf", ".docx", ".doc", ".txt", ".md", ".csv", ".tsv",
    ".r", ".py", ".do", ".sql", ".js", ".ts", ".json", ".jsonl",
    ".pptx", ".xlsx",
}

DEBOUNCE_SECONDS = 5.0  # Wait this long after last change before indexing

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [watcher] %(message)s",
    datefmt="%H:%M:%S",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(str(LOG_FILE), encoding="utf-8"),
    ],
)
log = logging.getLogger("edith_watcher")


def is_indexable(path: Path) -> bool:
    """Check if a file should be indexed."""
    if path.name.startswith("."):
        return False
    if any(part.startswith(".") for part in path.parts):
        return False
    return path.suffix.lower() in INDEXABLE_EXTS


def load_indexer():
    """Lazy-load the chroma_index module and return key functions."""
    # Import from the project root
    chroma_mod_path = ROOT / "chroma_index.py"
    if not chroma_mod_path.exists():
        chroma_mod_path = ROOT / "scripts" / "chroma_index.py"

    import importlib.util
    spec = importlib.util.spec_from_file_location("chroma_index", str(chroma_mod_path))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def index_single_file(file_path: Path, indexer_mod, collection, section_collection, ef, chunk_size, overlap):
    """Index one file into Chroma."""
    from chroma_index import extract_text_blocks, chunk_text, clean_text

    blocks = extract_text_blocks(file_path)
    if not blocks:
        log.info(f"  No text extracted from {file_path.name}")
        return 0

    rel = str(file_path)
    sha = hashlib.sha256(file_path.read_bytes()).hexdigest()
    chunks_added = 0

    all_texts = []
    all_ids = []
    all_metas = []

    for block in blocks:
        text = block.get("text", "")
        if not text:
            continue
        section = block.get("section_heading", "")
        chunks = chunk_text(text, chunk_size, overlap)
        for ci, chunk in enumerate(chunks):
            chunk_id = hashlib.sha256(f"{rel}:{section}:{ci}".encode()).hexdigest()
            all_ids.append(chunk_id)
            all_texts.append(chunk)
            all_metas.append({
                "source": rel,
                "filename": file_path.name,
                "section": section,
                "chunk_index": ci,
                "sha256": sha,
            })

    if all_texts:
        # Batch upsert
        for i in range(0, len(all_texts), 500):
            collection.upsert(
                ids=all_ids[i:i+500],
                documents=all_texts[i:i+500],
                metadatas=all_metas[i:i+500],
            )
        chunks_added = len(all_texts)

    return chunks_added


def remove_file_from_index(file_path: str, collection):
    """Remove all chunks for a given file path from Chroma."""
    try:
        results = collection.get(where={"source": file_path})
        if results and results.get("ids"):
            collection.delete(ids=results["ids"])
            return len(results["ids"])
    except Exception:
        pass
    return 0


def run_watcher():
    """Main watcher loop using watchdog."""
    from watchdog.observers import Observer
    from watchdog.events import FileSystemEventHandler

    docs_root = Path(os.environ.get("EDITH_DATA_ROOT", "")).expanduser().resolve()
    if not docs_root.exists():
        log.error(f"EDITH_DATA_ROOT not found: {docs_root}")
        sys.exit(1)

    chroma_dir = Path(os.environ.get("EDITH_CHROMA_DIR", str(APP_STATE / "chroma"))).expanduser().resolve()
    collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")
    chunk_size = int(os.environ.get("EDITH_CHROMA_CHUNK_CHARS", "1800"))
    overlap = int(os.environ.get("EDITH_CHROMA_CHUNK_OVERLAP_CHARS", "250"))

    import chromadb
    client = chromadb.PersistentClient(path=str(chroma_dir))
    collection = client.get_or_create_collection(name=collection_name)

    section_name = f"{collection_name}_sections"
    section_collection = client.get_or_create_collection(name=section_name)

    log.info(f"Watching: {docs_root}")
    log.info(f"Chroma:   {chroma_dir} / {collection_name}")
    log.info(f"Index currently has {collection.count()} chunks")

    # Debounce queue: path -> timestamp of last change
    pending = {}

    class EdithHandler(FileSystemEventHandler):
        def on_created(self, event):
            if not event.is_directory:
                p = Path(event.src_path)
                if is_indexable(p):
                    pending[str(p)] = ("add", time.time())

        def on_modified(self, event):
            if not event.is_directory:
                p = Path(event.src_path)
                if is_indexable(p):
                    pending[str(p)] = ("add", time.time())

        def on_deleted(self, event):
            if not event.is_directory:
                p = Path(event.src_path)
                if is_indexable(p):
                    pending[str(p)] = ("delete", time.time())

    handler = EdithHandler()
    observer = Observer()
    observer.schedule(handler, str(docs_root), recursive=True)
    observer.start()

    log.info("File watcher started. Press Ctrl+C to stop.")

    try:
        while True:
            time.sleep(1)
            now = time.time()
            ready = {p: action for p, (action, ts) in pending.items() if now - ts >= DEBOUNCE_SECONDS}

            if ready:
                for path_str, action in ready.items():
                    del pending[path_str]
                    p = Path(path_str)
                    if action == "delete":
                        removed = remove_file_from_index(path_str, collection)
                        log.info(f"🗑 Removed {removed} chunks: {p.name}")
                    elif action == "add" and p.exists():
                        # Prefer API trigger (goes through auth + audit)
                        try:
                            import requests
                            port = os.environ.get("EDITH_PORT", "8001")
                            resp = requests.post(
                                f"http://127.0.0.1:{port}/index/run",
                                json={"force": False}, timeout=10,
                            )
                            if resp.ok:
                                log.info(f"✅ Triggered API re-index for: {p.name}")
                            else:
                                raise RuntimeError(f"API returned {resp.status_code}")
                        except Exception as api_err:
                            # Fallback: direct indexing if server offline
                            log.warning(f"API trigger failed ({api_err}), using direct index")
                            remove_file_from_index(path_str, collection)
                            try:
                                added = index_single_file(p, None, collection, section_collection, None, chunk_size, overlap)
                                log.info(f"✅ Indexed {added} chunks: {p.name}")
                            except Exception as e:
                                log.error(f"❌ Failed to index {p.name}: {e}")

    except KeyboardInterrupt:
        log.info("Stopping watcher...")
    finally:
        observer.stop()
        observer.join()
        if PID_FILE.exists():
            PID_FILE.unlink(missing_ok=True)


def stop_daemon():
    """Stop a running daemon."""
    if not PID_FILE.exists():
        print("No watcher daemon running.")
        return
    try:
        pid = int(PID_FILE.read_text().strip())
        os.kill(pid, signal.SIGTERM)
        print(f"Stopped watcher daemon (PID {pid}).")
        PID_FILE.unlink(missing_ok=True)
    except ProcessLookupError:
        print("Stale PID file, removing.")
        PID_FILE.unlink(missing_ok=True)
    except Exception as e:
        print(f"Error stopping daemon: {e}")


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Edith File Watcher")
    parser.add_argument("--daemon", action="store_true", help="Run as background daemon")
    parser.add_argument("--stop", action="store_true", help="Stop the daemon")
    args = parser.parse_args()

    if args.stop:
        stop_daemon()
        return

    if args.daemon:
        # Fork and run in background
        pid = os.fork()
        if pid > 0:
            # Parent
            PID_FILE.write_text(str(pid))
            print(f"Watcher daemon started (PID {pid})")
            print(f"Log: {LOG_FILE}")
            return
        # Child — continue to run_watcher
        os.setsid()

    PID_FILE.write_text(str(os.getpid()))
    run_watcher()


if __name__ == "__main__":
    main()
