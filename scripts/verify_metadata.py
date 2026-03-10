import os
import chromadb
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

chroma_dir = Path(os.environ.get("EDITH_CHROMA_DIR", "chroma")).expanduser().resolve()
collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")

def check_metadata():
    client = chromadb.PersistentClient(path=str(chroma_dir))
    collection = client.get_or_create_collection(name=collection_name)
    count = collection.count()
    print(f"Total chunks: {count}")
    
    # Check the last 10 items (more likely to be recent)
    res = collection.get(include=["metadatas"], limit=10, offset=max(0, count-10))
    metas = res.get("metadatas") or []
    for m in metas:
        print(f"Path: {m.get('rel_path')}")
        print(f"Academic Topic: {m.get('academic_topic')}")
        print("-" * 20)

if __name__ == "__main__":
    check_metadata()
