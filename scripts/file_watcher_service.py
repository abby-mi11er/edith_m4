#!/usr/bin/env python3
"""
§4.17 File Watcher — Auto-reindex when documents change.

Watches your docs folder for file changes and triggers incremental re-indexing.
Uses watchdog for filesystem monitoring with debounced batch processing.

Usage:
    python scripts/file_watcher_service.py              # Watch default docs folder
    python scripts/file_watcher_service.py /path/to/docs # Watch specific folder
    python scripts/file_watcher_service.py --debounce 30 # Wait 30s after last change
"""
import os
import sys
import time
import subprocess
import threading
from pathlib import Path
from datetime import datetime

try:
    from watchdog.observers import Observer
    from watchdog.events import FileSystemEventHandler
except ImportError:
    print("Install watchdog: pip install watchdog")
    sys.exit(1)

# Supported file extensions (must match chroma_index.py)
WATCH_EXTENSIONS = {
    ".pdf", ".docx", ".xlsx", ".xls", ".csv", ".tsv", ".dta", ".dbf",
    ".md", ".txt", ".rtf", ".pptx", ".tex", ".bib",
    ".py", ".r", ".do", ".sql", ".sas", ".sps", ".js",
    ".json", ".yaml", ".yml", ".xml", ".html",
    ".zip", ".smcl",
}

# Load env
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env")
except ImportError:
    pass


class _IndexDebouncer:
    """Accumulates file changes and triggers re-index after a quiet period."""

    def __init__(self, debounce_seconds: int = 15):
        self.debounce = debounce_seconds
        self._changed_files: set = set()
        self._timer = None
        self._lock = threading.Lock()
        self._indexing = False

    def file_changed(self, path: str):
        with self._lock:
            self._changed_files.add(path)
            if self._timer:
                self._timer.cancel()
            self._timer = threading.Timer(self.debounce, self._trigger_index)
            self._timer.start()

    def _trigger_index(self):
        with self._lock:
            if self._indexing:
                return
            files = list(self._changed_files)
            self._changed_files.clear()
            self._indexing = True

        ts = datetime.now().strftime("%H:%M:%S")
        print(f"\n  [{ts}] 📂 {len(files)} file(s) changed — triggering re-index...")
        for f in files[:10]:
            print(f"    • {Path(f).name}")
        if len(files) > 10:
            print(f"    ... and {len(files) - 10} more")

        try:
            # Invalidate retrieval caches
            try:
                sys.path.insert(0, str(Path(__file__).parent.parent / "server"))
                from chroma_backend import _query_cache
                _query_cache.invalidate()
                print("  [cache] Query cache invalidated")
            except Exception:
                pass

            # Run the indexer
            result = subprocess.run(
                [sys.executable, str(Path(__file__).parent.parent / "chroma_index.py")],
                capture_output=True, text=True, timeout=600,
            )
            if result.returncode == 0:
                # Extract summary from output
                for line in result.stdout.splitlines()[-5:]:
                    print(f"  {line}")
                print(f"  [{datetime.now().strftime('%H:%M:%S')}] ✅ Re-index complete")
            else:
                print(f"  ❌ Index failed: {result.stderr[-200:]}")
        except subprocess.TimeoutExpired:
            print("  ⏱️ Index timed out (10 min limit)")
        except Exception as e:
            print(f"  ❌ Error: {e}")
        finally:
            with self._lock:
                self._indexing = False


class _DocHandler(FileSystemEventHandler):
    """Handle file system events for document changes."""

    def __init__(self, debouncer: _IndexDebouncer):
        self.debouncer = debouncer

    def _should_watch(self, path: str) -> bool:
        ext = Path(path).suffix.lower()
        name = Path(path).name
        # Skip hidden files, temp files, and unsupported extensions
        if name.startswith(".") or name.startswith("~") or name.endswith(".tmp"):
            return False
        return ext in WATCH_EXTENSIONS

    def on_created(self, event):
        if not event.is_directory and self._should_watch(event.src_path):
            print(f"  [+] {Path(event.src_path).name}")
            self.debouncer.file_changed(event.src_path)

    def on_modified(self, event):
        if not event.is_directory and self._should_watch(event.src_path):
            self.debouncer.file_changed(event.src_path)

    def on_deleted(self, event):
        if not event.is_directory and self._should_watch(event.src_path):
            print(f"  [-] {Path(event.src_path).name}")
            self.debouncer.file_changed(event.src_path)


def main():
    import argparse
    parser = argparse.ArgumentParser(description="Edith File Watcher — auto-reindex on changes")
    parser.add_argument("docs_dir", nargs="?", default="",
                        help="Directory to watch (default: EDITH_DOCS_ROOT from .env)")
    parser.add_argument("--debounce", type=int, default=15,
                        help="Seconds to wait after last change before re-indexing (default: 15)")
    args = parser.parse_args()

    docs_dir = args.docs_dir or os.environ.get("EDITH_DOCS_ROOT", "")
    if not docs_dir:
        print("Error: No docs directory specified. Use EDITH_DOCS_ROOT env var or pass as argument.")
        sys.exit(1)

    docs_path = Path(docs_dir).expanduser().resolve()
    if not docs_path.is_dir():
        print(f"Error: {docs_path} is not a directory.")
        sys.exit(1)

    debouncer = _IndexDebouncer(debounce_seconds=args.debounce)
    handler = _DocHandler(debouncer)
    observer = Observer()
    observer.schedule(handler, str(docs_path), recursive=True)
    observer.start()

    print(f"{'='*60}")
    print(f"  Edith File Watcher")
    print(f"  Watching: {docs_path}")
    print(f"  Debounce: {args.debounce}s")
    print(f"  Extensions: {len(WATCH_EXTENSIONS)} file types")
    print(f"{'='*60}")
    print(f"  Waiting for file changes... (Ctrl+C to stop)\n")

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        observer.stop()
        print("\n  Watcher stopped.")
    observer.join()


if __name__ == "__main__":
    main()
