
"""
Pipeline: ingest_papers.py
Source: EDITH_DATA_ROOT/library
Target: EDITH_APP_DATA_DIR/ontology/objects/papers.json
Logic: Walk files -> Extract Text/Meta -> Save Paper Objects
"""
import json
import re
import os
from pathlib import Path
from pipelines.utils import load_env, iter_docs, read_doc_text, clean_text

def infer_year(filename: str, text_snippet: str) -> int:
    # 1. Filename (e.g., "Smith_2023_Analysis.pdf")
    match = re.search(r"[\b_](19|20)\d{2}[\b_]", filename)
    if match:
        return int(match.group(0).strip("_"))
    
    # 2. Text Snippet (First 1000 chars)
    # Looking for "Copyright 2023", "Published 2023", etc.
    years = re.findall(r"\b(19|20)\d{2}\b", text_snippet[:1000])
    if years:
        # Most frequent or first?
        # Usually publication year is prominent.
        return int(years[0])
    return 0

def run_pipeline():
    load_env()
    data_root_env = os.environ.get("EDITH_DATA_ROOT")
    if not data_root_env:
        home = Path.home()
        data_root = home / "Library" / "Application Support" / "Edith" / "EdithData"
        library_path = data_root / "library"
    else:
        # EDITH_DATA_ROOT might point to .../EdithData OR .../EdithData/library
        # We need to detect which one.
        data_root = Path(data_root_env)
        if data_root.name == "library":
            library_path = data_root
        else:
            library_path = data_root / "library"
    if not library_path.exists():
        print(f"Library path not found: {library_path}")
        return

    app_data_env = os.environ.get("EDITH_APP_DATA_DIR")
    if app_data_env:
        app_data = Path(app_data_env)
    else:
        app_data = Path.home() / "Library" / "Application Support" / "Edith"

    objects_dir = app_data / "ontology" / "objects"
    objects_dir.mkdir(parents=True, exist_ok=True)
    
    papers = []
    
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0, help="Max papers to ingest (0 for all)")
    args = parser.parse_args()

    print(f"Scanning {library_path}...")
    
    count = 0
    for p in iter_docs(library_path):
        if args.limit > 0 and count >= args.limit:
            break
        try:
            rel_path = str(p.relative_to(library_path))
            
            # Simple ID: hash or clean rel_path
            # To be robust across moves, hash of content is better, but expensive.
            # Using clean rel_path as ID for now (simpler validation)
            pid = rel_path
            
            title = p.stem.replace("_", " ")
            text = read_doc_text(p, max_chars=5000) # Read enough for abstract/meta
            cleaned_text = clean_text(text)
            
            year = infer_year(p.name, cleaned_text)
            
            paper_obj = {
                "id": pid,
                "type": "Paper",
                "properties": {
                    "title": title,
                    "year": year,
                    "pdf_path": rel_path,
                    "abstract": cleaned_text[:2000] # Truncate for metadata store
                }
            }
            papers.append(paper_obj)
            count += 1
            
            if len(papers) % 10 == 0:
                print(f"Processed {len(papers)} papers...", end="\r")
        except Exception as e:
            print(f"Failed to process {p}: {e}")

    out_file = objects_dir / "papers.json"
    out_file.write_text(json.dumps(papers, indent=2, ensure_ascii=False))
    print(f"\nSaved {len(papers)} Paper objects to {out_file}")

if __name__ == "__main__":
    run_pipeline()
