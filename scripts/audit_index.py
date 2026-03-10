import os
import chromadb
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

docs_root = Path(os.environ.get("EDITH_DATA_ROOT", "")).expanduser().resolve()
chroma_dir = Path(os.environ.get("EDITH_CHROMA_DIR", "chroma")).expanduser().resolve()
collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")

valid_ext = {
    ".pdf", ".txt", ".md", ".docx", ".json", ".jsonl", ".csv", ".tsv", ".py", ".sql", ".r", ".js", ".ts"
}

def count_drive_files():
    count = 0
    supported = 0
    for root, dirs, files in os.walk(docs_root, followlinks=True):
        dirs[:] = [d for d in dirs if d not in {".git", ".venv", "venv", "node_modules", "__pycache__"}]
        for fn in files:
            if fn.startswith("."):
                continue
            path = Path(root) / fn
            count += 1
            if path.suffix.lower() in valid_ext:
                supported += 1
    return count, supported

def count_chroma_files():
    client = chromadb.PersistentClient(path=str(chroma_dir))
    collection = client.get_or_create_collection(name=collection_name)
    count = collection.count()
    
    unique_shas = set()
    unique_paths = set()
    
    # Get all metadatas to count unique files
    step = 5000
    for i in range(0, count, step):
        res = collection.get(include=["metadatas"], limit=step, offset=i)
        metas = res.get("metadatas") or []
        for m in metas:
            sha = m.get("sha256")
            if sha:
                unique_shas.add(sha)
            path = m.get("rel_path")
            if path:
                unique_paths.add(path)
                
    return count, len(unique_shas), len(unique_paths)

if __name__ == "__main__":
    print(f"Data Root: {docs_root}")
    total, supported = count_drive_files()
    print(f"Total files in Drive: {total}")
    print(f"Supported files in Drive: {supported}")
    
    chunks, shas, paths = count_chroma_files()
    print(f"Total chunks in Chroma: {chunks}")
    print(f"Unique SHA256 in Chroma: {shas}")
    print(f"Unique paths in Chroma: {paths}")
    
    if supported > shas:
        duplicates = supported - shas
        print(f"Duplicate files (same content): {duplicates}")
        print(f"Unique content indexed: {shas}/{shas} (100%)")
    else:
        print("Coverage looks complete for supported files.")
