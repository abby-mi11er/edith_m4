import os
import chromadb
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

chroma_dir = Path(os.environ.get("EDITH_CHROMA_DIR", "chroma")).expanduser().resolve()
collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")

def infer_academic_topic(rel_path: str):
    parts = Path(rel_path).parts
    if len(parts) >= 3:
        return parts[1]
    if len(parts) >= 2:
        return parts[0]
    return "general"

def migrate_metadata():
    client = chromadb.PersistentClient(path=str(chroma_dir))
    collection = client.get_or_create_collection(name=collection_name)
    count = collection.count()
    print(f"Total chunks to migrate: {count}")
    
    batch_size = 5000
    for i in range(0, count, batch_size):
        res = collection.get(include=["metadatas"], limit=batch_size, offset=i)
        ids = res.get("ids") or []
        metas = res.get("metadatas") or []
        
        updates_ids = []
        updates_metas = []
        
        for rid, m in zip(ids, metas):
            if "academic_topic" not in m:
                topic = infer_academic_topic(m.get("rel_path") or "")
                m["academic_topic"] = topic
                updates_ids.append(rid)
                updates_metas.append(m)
        
        if updates_ids:
            collection.update(ids=updates_ids, metadatas=updates_metas)
            print(f"  [migration] Updated {len(updates_ids)} chunks in batch {i//batch_size + 1}")

if __name__ == "__main__":
    migrate_metadata()
