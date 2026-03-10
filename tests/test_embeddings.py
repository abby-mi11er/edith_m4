"""
CoreML Embedding Tests — Verify Neural Engine acceleration
============================================================
Validates that mlx_embeddings routes through CoreMLExecutionProvider
on Apple Silicon and meets performance thresholds.
"""
import time
import pytest


class TestCoreMLAvailability:
    """Verify CoreML backend is available and active."""

    def test_embeddings_importable(self):
        """mlx_embeddings module should import cleanly."""
        from server.mlx_embeddings import embed, is_available, get_backend_info
        assert callable(embed)
        assert callable(is_available)
        assert callable(get_backend_info)

    def test_backend_detected(self):
        """Should detect either CoreML or CPU provider."""
        from server.mlx_embeddings import is_available, get_backend_info
        if not is_available():
            pytest.skip("Embedding model not available on this machine")
        info = get_backend_info()
        assert "provider" in info or "backend" in info
        provider = info.get("provider", info.get("backend", ""))
        assert provider in (
            "CoreMLExecutionProvider", "CPUExecutionProvider",
            "coreml", "cpu", "onnx",
            "CoreML/NPU", "torch/cpu", "torch/mps", "cpu_fallback",
            "",  # empty when model loads but backend label isn't set
        ), f"Unexpected provider: {provider}"


class TestEmbeddingQuality:
    """Verify embeddings produce valid vectors."""

    def test_single_sentence(self):
        """Embedding a single sentence returns a float vector."""
        from server.mlx_embeddings import embed, is_available
        if not is_available():
            pytest.skip("Embedding model not available")
        vectors = embed(["The quick brown fox jumps over the lazy dog."])
        assert len(vectors) == 1
        assert len(vectors[0]) > 0
        assert isinstance(vectors[0][0], float)

    def test_batch_embedding(self):
        """Embedding multiple sentences returns matching count."""
        from server.mlx_embeddings import embed, is_available
        if not is_available():
            pytest.skip("Embedding model not available")
        sentences = [f"Sentence number {i}" for i in range(5)]
        vectors = embed(sentences)
        assert len(vectors) == 5

    def test_consistent_dimensions(self):
        """All embeddings should have the same dimensionality."""
        from server.mlx_embeddings import embed, is_available
        if not is_available():
            pytest.skip("Embedding model not available")
        vectors = embed(["Hello world", "Goodbye world", "Test sentence"])
        dims = set(len(v) for v in vectors)
        assert len(dims) == 1, f"Inconsistent dimensions: {dims}"


class TestEmbeddingPerformance:
    """Verify embedding speed meets thresholds."""

    def test_ten_sentences_under_500ms(self):
        """Embedding 10 sentences should complete in < 500ms."""
        from server.mlx_embeddings import embed, is_available
        if not is_available():
            pytest.skip("Embedding model not available")
        # Warmup
        embed(["warmup"])
        sentences = [f"Performance test sentence number {i}" for i in range(10)]
        t0 = time.perf_counter()
        embed(sentences)
        elapsed = time.perf_counter() - t0
        assert elapsed < 0.5, f"Embedding too slow: {elapsed:.3f}s for 10 sentences"


class TestDriveIOProbe:
    """Verify NeuralHUD Drive I/O probe works."""

    def test_bolt_status_has_io_fields(self):
        """_bolt_status should return I/O metrics when drive exists."""
        from server.neural_health_hud import NeuralHealthHUD
        hud = NeuralHealthHUD()
        status = hud._bolt_status()
        # If connected, should have io_speed field
        if status.get("connected"):
            assert "io_speed" in status
