#!/usr/bin/env python3
"""
Futurist Edith: "The Atlas" - Graph Analytics Engine.
Calculates semantic clustering (t-SNE) for the Knowledge Graph.
"""

import os
import json
import logging
import numpy as np
from pathlib import Path
from dotenv import load_dotenv

try:
    from sklearn.manifold import TSNE
    from sklearn.decomposition import PCA
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False

# Setup logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)

def load_app_env():
    candidates = [
        Path.cwd() / ".env",
        Path.home() / "Library" / "Application Support" / "Edith" / ".env",
    ]
    for p in candidates:
        if p.exists():
            load_dotenv(dotenv_path=p, override=True)
            return

def get_embeddings_for_nodes(doc_nodes):
    """
    Try to get embeddings from Chroma for specific nodes only.
    Falls back to TF-IDF if Chroma lookup fails.
    """
    embeddings = []
    
    # 1. Try Chroma — query ONLY the nodes we need, not all embeddings
    try:
        import chromadb
        chroma_dir_env = os.environ.get("EDITH_CHROMA_DIR", "")
        if not chroma_dir_env:
            data_root = os.environ.get("EDITH_DATA_ROOT")
            if not data_root:
                data_root = str(Path.home() / "Library" / "Application Support" / "Edith" / "EdithData")
            persist_dir = Path(data_root) / "chroma"
        else:
            persist_dir = Path(chroma_dir_env)
        
        if persist_dir.exists():
            client = chromadb.PersistentClient(path=str(persist_dir))
            coll_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")
            coll = client.get_or_create_collection(name=coll_name)
            logger.info(f"Querying Chroma collection: {coll_name} ({coll.count()} chunks)")
            
            # Build a lookup: query each node's source path individually
            # This avoids loading ALL 34K+ embeddings into memory
            source_map = {}
            batch_size = 50  # Process nodes in small batches
            
            node_paths = []
            for node in doc_nodes:
                path = node.get("path", "")
                if path:
                    node_paths.append(path)
            
            # Batch query using where filter on source path
            for i in range(0, len(node_paths), batch_size):
                batch_paths = node_paths[i:i+batch_size]
                for src_path in batch_paths:
                    try:
                        # Get first chunk of this document by path
                        result = coll.get(
                            where={"path": src_path},
                            include=["embeddings"],
                            limit=1,
                        )
                        if result["embeddings"] and len(result["embeddings"]) > 0:
                            source_map[src_path] = result["embeddings"][0]
                    except Exception:
                        # Try by filename
                        fname = Path(src_path).name
                        try:
                            result = coll.get(
                                where={"file_name": fname},
                                include=["embeddings"],
                                limit=1,
                            )
                            if result["embeddings"] and len(result["embeddings"]) > 0:
                                source_map[src_path] = result["embeddings"][0]
                        except Exception:
                            pass
            
            # Align embeddings with nodes
            found_count = 0
            for node in doc_nodes:
                path = node.get("path", "")
                emb = source_map.get(path)
                if emb:
                    embeddings.append(emb)
                    found_count += 1
                else:
                    embeddings.append(None)
            
            if found_count > len(doc_nodes) * 0.3:
                logger.info(f"Found embeddings for {found_count}/{len(doc_nodes)} nodes in Chroma.")
                return embeddings, "chroma"
    except Exception as e:
        logger.warning(f"Chroma lookup failed: {e}")

    # 2. Fallback: TF-IDF
    logger.info("Falling back to TF-IDF for Galaxy View...")
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        corpus = [n.get("label", "") for n in doc_nodes]
        tfidf = TfidfVectorizer(max_features=50) # Low dim for t-SNE
        X = tfidf.fit_transform(corpus).toarray()
        return list(X), "tfidf"
    except ImportError:
        logger.error("sklearn missing.")
        return [], "none"

def compute_galaxy_layout(graph_path: Path):
    if not SKLEARN_AVAILABLE:
        logger.error("scikit-learn not installed. Cannot compute Galaxy View.")
        return

    logger.info(f"Loading graph from {graph_path}...")
    graph_data = json.loads(graph_path.read_text(encoding="utf-8"))
    nodes = graph_data.get("nodes", [])
    
    # Identify Document Nodes (primary anchors)
    doc_nodes = []
    doc_indices = []
    
    for i, n in enumerate(nodes):
        if n.get("group") in ("document", "paper"):
            doc_nodes.append(n)
            doc_indices.append(i)
            
    if not doc_nodes:
        logger.warning("No document nodes found.")
        return
        
    # Get Embeddings
    raw_embeddings, source = get_embeddings_for_nodes(doc_nodes)
    
    # Filter valid
    X = []
    valid_indices = [] # Indices into the doc_nodes list
    
    for i, emb in enumerate(raw_embeddings):
        if emb is not None:
            X.append(emb)
            valid_indices.append(i)
            
    if len(X) < 5:
        logger.warning("Not enough embeddings for clustering.")
        return

    X = np.array(X)
    logger.info(f"Computing t-SNE for {len(X)} nodes...")
    
    # PCA first to reduce noise if dims are high
    pca = PCA(n_components=min(50, len(X)))
    X_pca = pca.fit_transform(X)
    
    # t-SNE
    tsne = TSNE(n_components=2, perplexity=min(30, len(X)-1), random_state=42, init="pca", learning_rate="auto")
    X_tsne = tsne.fit_transform(X_pca)
    
    # Normalize to -500 to 500 range (D3 canvas size approx)
    x_min, x_max = X_tsne[:, 0].min(), X_tsne[:, 0].max()
    y_min, y_max = X_tsne[:, 1].min(), X_tsne[:, 1].max()
    
    # Update Graph Nodes
    count = 0
    for idx, (x, y) in zip(valid_indices, X_tsne):
        # Normalize
        norm_x = ((x - x_min) / (x_max - x_min)) * 1000 - 500
        norm_y = ((y - y_min) / (y_max - y_min)) * 1000 - 500
        
        # update the actual node object in the main list
        # doc_nodes[idx] is a reference to the dict in 'nodes' list? 
        # Yes, if we didn't deep copy.
        doc_nodes[idx]["fx"] = float(norm_x)
        doc_nodes[idx]["fy"] = float(norm_y)
        # Mark as clustered
        doc_nodes[idx]["cluster_mapped"] = True
        count += 1
        
    logger.info(f"Projected {count} nodes. Saving...")
    
    # Save back
    graph_path.write_text(json.dumps(graph_data, indent=2, ensure_ascii=False), encoding="utf-8")
    logger.info("Graph updated with Galaxy coordinates.")

if __name__ == "__main__":
    load_app_env()
    app_data = Path(os.environ.get("EDITH_APP_DATA_DIR", str(Path.home() / "Library" / "Application Support" / "Edith"))).expanduser()
    viz_path = app_data / "graph_viz.json"
    
    if viz_path.exists():
        compute_galaxy_layout(viz_path)
    else:
        logger.warning(f"Graph file not found: {viz_path}")
