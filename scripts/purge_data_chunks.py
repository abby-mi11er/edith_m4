#!/usr/bin/env python3
"""Purge data-file chunks from ChromaDB.

Removes chunks originating from database/data files (.dta, .csv, .xlsx, .xls,
.tsv, .sav, .por, .dbf) so they can be re-indexed as metadata-only stubs.

This is much faster than a full re-index — it surgically removes only the
data-row chunks that pollute retrieval, then the next incremental index run
will re-add them as clean metadata stubs.

Usage:
    python scripts/purge_data_chunks.py              # Dry run (shows what would be deleted)
    python scripts/purge_data_chunks.py --execute     # Actually delete
"""
import os
import sys
import json
from pathlib import Path

# Data file extensions to purge (these should be metadata stubs only)
DATA_EXTENSIONS = {
    ".dta", ".csv", ".tsv", ".xlsx", ".xls",
    ".sav", ".por", ".dbf",
    ".shp", ".shx", ".gdbtable", ".gdbtablx", ".gdbindexes",
    ".atx", ".sbn", ".sbx", ".spx",
}

def main():
    dry_run = "--execute" not in sys.argv
    
    if dry_run:
        print("🔍 DRY RUN — pass --execute to actually delete\n")
    else:
        print("⚠️  EXECUTING — purging data-file chunks from ChromaDB\n")
    
    # Find ChromaDB
    chroma_dir = os.environ.get("EDITH_CHROMA_DIR", "")
    if not chroma_dir:
        # Match chroma_index.py logic: app_state / "chroma"
        default_root = Path(__file__).parent.parent
        app_state = Path(os.environ.get("EDITH_APP_DATA_DIR", str(default_root))).expanduser().resolve()
        candidate = app_state / "chroma"
        if candidate.exists():
            chroma_dir = str(candidate)
        else:
            # Fallback locations
            for candidate in [
                Path.home() / "EdithData" / "chroma_store",
                Path.home() / "Documents" / "EdithData" / "chroma_store",
                Path("chroma_store"),
                Path("chroma"),
            ]:
                if candidate.exists():
                    chroma_dir = str(candidate)
                    break
    
    if not chroma_dir or not Path(chroma_dir).exists():
        print(f"❌ ChromaDB not found. Set EDITH_CHROMA_DIR env var.")
        sys.exit(1)
    
    print(f"📂 ChromaDB: {chroma_dir}")
    
    try:
        import chromadb
    except ImportError:
        print("❌ chromadb not installed. Run: pip install chromadb")
        sys.exit(1)
    
    client = chromadb.PersistentClient(path=chroma_dir)
    
    collection_name = os.environ.get("EDITH_COLLECTION", "edith_docs")
    try:
        collection = client.get_collection(collection_name)
    except Exception:
        print(f"❌ Collection '{collection_name}' not found.")
        sys.exit(1)
    
    total = collection.count()
    print(f"📊 Total chunks in collection: {total:,}")
    
    # Scan in pages to find data-file chunks
    PAGE = 10000
    purge_ids = []
    purge_files = set()
    scanned = 0
    
    for offset in range(0, total, PAGE):
        batch = collection.get(include=["metadatas"], limit=PAGE, offset=offset)
        ids = batch.get("ids") or []
        metas = batch.get("metadatas") or []
        
        if isinstance(ids[0], list) if ids else False:
            ids = [i for sublist in ids for i in sublist]
            metas = [m for sublist in metas for m in sublist]
        
        for rid, meta in zip(ids, metas):
            if not meta:
                continue
            source = (meta.get("source") or meta.get("file_name") or "").lower()
            ext = Path(source).suffix if source else ""
            
            if ext in DATA_EXTENSIONS:
                purge_ids.append(rid)
                purge_files.add(source)
        
        scanned += len(ids)
        pct = min(100, round(scanned * 100 / total))
        print(f"  Scanned {scanned:,}/{total:,} ({pct}%) — found {len(purge_ids):,} data chunks...", end="\r")
    
    print(f"\n\n{'='*60}")
    print(f"  Found {len(purge_ids):,} data-file chunks across {len(purge_files)} files")
    print(f"{'='*60}")
    
    if purge_files:
        # Show sample of affected files
        sample = sorted(purge_files)[:15]
        print("\nSample files to purge:")
        for f in sample:
            print(f"  • {f}")
        if len(purge_files) > 15:
            print(f"  … and {len(purge_files) - 15} more")
    
    if not purge_ids:
        print("\n✅ No data-file chunks found — nothing to purge!")
        return
    
    if dry_run:
        print(f"\n🔍 Would delete {len(purge_ids):,} chunks. Run with --execute to proceed.")
        return
    
    # Execute deletion in batches
    print(f"\n🗑️  Deleting {len(purge_ids):,} chunks...")
    for i in range(0, len(purge_ids), 1000):
        batch = purge_ids[i:i+1000]
        collection.delete(ids=batch)
        print(f"  Deleted {min(i+1000, len(purge_ids)):,}/{len(purge_ids):,}", end="\r")
    
    # Also clear the file manifest entries so incremental re-index picks them up
    manifest_path = Path(chroma_dir) / "file_manifest.json"
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text())
            removed = 0
            keys_to_remove = []
            for key in manifest:
                ext = Path(key).suffix.lower()
                if ext in DATA_EXTENSIONS:
                    keys_to_remove.append(key)
            for key in keys_to_remove:
                del manifest[key]
                removed += 1
            manifest_path.write_text(json.dumps(manifest, indent=2))
            print(f"\n  Cleared {removed} manifest entries")
        except Exception as e:
            print(f"\n  ⚠️ Could not update manifest: {e}")
    
    new_total = collection.count()
    print(f"\n{'='*60}")
    print(f"  ✅ PURGE COMPLETE")
    print(f"  Before: {total:,} chunks")
    print(f"  Deleted: {len(purge_ids):,} data-file chunks")
    print(f"  After: {new_total:,} chunks")
    print(f"  Files affected: {len(purge_files)}")
    print(f"{'='*60}")
    print(f"\nNext: Run 'make index' to re-add these files as metadata stubs.")


if __name__ == "__main__":
    main()
