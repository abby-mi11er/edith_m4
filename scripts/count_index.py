import os
import chromadb
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

chroma_dir = Path(os.environ.get("EDITH_CHROMA_DIR", "chroma")).expanduser().resolve()
collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")

def count_chroma_files():
    try:
        client = chromadb.PersistentClient(path=str(chroma_dir))
        collection = client.get_or_create_collection(name=collection_name)
        count = collection.count()
        print(f"Total entries in index: {count}")
    except Exception as e:
        print(f"Error accessing Chroma: {e}")

if __name__ == "__main__":
    count_chroma_files()
