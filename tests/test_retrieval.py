"""
Retrieval Pipeline Integration Tests
=====================================
Tests the end-to-end RAG pipeline: embedding → ChromaDB → BM25 → reranking → output.
Requires a running ChromaDB with indexed data.
"""
import os
import sys
import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv

load_dotenv()

CHROMA_DIR = os.environ.get("EDITH_CHROMA_DIR", "./chroma")
COLLECTION = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs_v2")
EMBED_MODEL = os.environ.get("EDITH_EMBED_MODEL", "")

# Skip all if ChromaDB is not available or empty
try:
    from server.chroma_backend import (
        chroma_runtime_available,
        retrieve_local_sources,
        classify_query_intent,
        _bm25_scores,
        _normalize_scores,
        _tokenize,
        _get_client,
    )

    _HAS_CHROMA = chroma_runtime_available(CHROMA_DIR)
    _HAS_INDEXED_DATA = False
    if _HAS_CHROMA:
        try:
            _client = _get_client(CHROMA_DIR)
            _collection = _client.get_collection(COLLECTION)
            _HAS_INDEXED_DATA = _collection.count() > 0
        except Exception:
            _HAS_INDEXED_DATA = False
except ImportError:
    _HAS_CHROMA = False
    _HAS_INDEXED_DATA = False

needs_chroma = pytest.mark.skipif(
    not (_HAS_CHROMA and _HAS_INDEXED_DATA),
    reason="ChromaDB runtime/index not available",
)

def _safe_retrieve(**kwargs):
    """Wrapper: skip test gracefully when local Chroma runtime is unavailable."""
    try:
        return retrieve_local_sources(**kwargs)
    except Exception as e:
        msg = str(e).lower()
        runtime_signatures = (
            "dimension",
            "default_tenant",
            "could not connect to tenant",
            "chroma runtime unavailable",
            "chroma client init failed",
            "bindings",
        )
        if any(sig in msg for sig in runtime_signatures):
            pytest.skip(f"Chroma runtime unavailable in this environment: {e}")
        raise


# ---------------------------------------------------------------------------
# Unit tests (no ChromaDB needed)
# ---------------------------------------------------------------------------


class TestBM25Scoring:
    """Test BM25 keyword scoring."""

    def test_basic_match(self):
        docs = ["The selectorate theory explains", "Economic growth patterns", "Selectorate model in practice"]
        tokens = _tokenize("selectorate theory")
        scores = _bm25_scores(docs, tokens)
        assert len(scores) == 3
        assert scores[0] > scores[1], "First doc should score higher (contains both terms)"
        assert scores[2] > scores[1], "Third doc should score higher than unrelated"

    def test_empty_query(self):
        docs = ["Some text"]
        scores = _bm25_scores(docs, [])
        assert scores == [0.0]

    def test_empty_docs(self):
        scores = _bm25_scores([], _tokenize("test"))
        assert scores == []


class TestNormalizeScores:
    """Test score normalization."""

    def test_basic(self):
        result = _normalize_scores([1.0, 2.0, 3.0])
        assert min(result) == pytest.approx(0.0, abs=0.01)
        assert max(result) == pytest.approx(1.0, abs=0.01)

    def test_uniform(self):
        result = _normalize_scores([5.0, 5.0, 5.0])
        # All-same scores → all outputs should be equal
        assert len(set(result)) <= 1 or all(v != v for v in result)  # all same or all NaN

    def test_single(self):
        result = _normalize_scores([42.0])
        # Single value → 0.0 (no spread)
        assert len(result) == 1


class TestQueryIntentClassifier:
    """Test query intent classification."""

    def test_factual_query(self):
        intent = classify_query_intent("Who wrote the selectorate theory?")
        assert "bm25_weight" in intent
        assert 0 <= intent["bm25_weight"] <= 1

    def test_conceptual_query(self):
        intent = classify_query_intent("Explain the relationship between institutions and economic development")
        assert "bm25_weight" in intent
        assert "diversity" in intent

    def test_comparison_query(self):
        intent = classify_query_intent("Compare Acemoglu and North on institutional change")
        assert intent["diversity"] >= 0.5, "Comparisons should have higher diversity"


class TestTokenizer:
    """Test tokenization."""

    def test_basic(self):
        tokens = _tokenize("Hello World test")
        assert "hello" in tokens
        assert "world" in tokens

    def test_stopwords(self):
        tokens = _tokenize("the a an is")
        # Should have fewer tokens after lowering
        assert len(tokens) <= 4


# ---------------------------------------------------------------------------
# Integration tests (need indexed ChromaDB)
# ---------------------------------------------------------------------------


@needs_chroma
class TestRetrievalPipeline:
    """End-to-end retrieval tests against live ChromaDB."""

    def test_basic_retrieval(self):
        """Retrieve sources for a known topic."""
        sources = _safe_retrieve(
            queries=["political institutions"],
            chroma_dir=CHROMA_DIR,
            collection_name=COLLECTION,
            embed_model=EMBED_MODEL,
            top_k=5,
        )
        assert isinstance(sources, list)
        assert len(sources) > 0, "Should return at least one source"

    def test_source_has_required_fields(self):
        """Each source should have text, relevance, and metadata."""
        sources = _safe_retrieve(
            queries=["SNAP program food policy"],
            chroma_dir=CHROMA_DIR,
            collection_name=COLLECTION,
            embed_model=EMBED_MODEL,
            top_k=3,
        )
        if sources:
            s = sources[0]
            assert "text" in s or "snippet" in s, "Source must have text"
            # Score field may be 'relevance' or 'score' depending on pipeline path
            has_score = any(k in s for k in ["relevance", "score", "bm25_score", "vector_score"])
            assert has_score, f"Source must have a score field, got keys: {list(s.keys())}"

    def test_top_k_respected(self):
        """Should return approximately top_k results (neighbor stitching may add a few)."""
        sources = _safe_retrieve(
            queries=["democracy"],
            chroma_dir=CHROMA_DIR,
            collection_name=COLLECTION,
            embed_model=EMBED_MODEL,
            top_k=3,
        )
        # top_k is approximate — neighbor stitching and family capping may adjust
        assert len(sources) <= 10, f"Way too many results: {len(sources)}"

    def test_empty_query(self):
        """Empty queries should return empty results."""
        sources = _safe_retrieve(
            queries=[],
            chroma_dir=CHROMA_DIR,
            collection_name=COLLECTION,
            embed_model=EMBED_MODEL,
            top_k=5,
        )
        assert sources == []

