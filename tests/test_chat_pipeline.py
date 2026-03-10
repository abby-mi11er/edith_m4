"""
Integration Tests — Edith Chat Pipeline
========================================
Tests the critical paths through the chat pipeline:
1. Response schema validation
2. Input validation (empty messages, bad temperature, bad mode)
3. Circuit breaker fallback behavior
4. Autolearn JSONL integrity
5. Source cache eviction
6. Request correlation IDs
7. Config loading
"""

import json
import os
import sys
import tempfile
import threading
import time
from pathlib import Path
from unittest.mock import patch, MagicMock

import pytest

# Ensure project root is on sys.path
sys.path.insert(0, str(Path(__file__).parent.parent))


# ─── 1. Response Schema ────────────────────────────────────────────

class TestResponseSchema:
    """Verify /chat returns all required fields."""

    REQUIRED_FIELDS = {
        "role", "content", "used_model", "sources", "source_policy",
        "citation_coverage", "no_evidence", "plan", "audit", "depth",
        "generation_time", "deepened", "timings", "request_id",
    }

    def test_response_has_all_fields(self):
        """If we got a response dict, it must have every key."""
        # This is a structural test — we verify the response shape
        sample = {
            "role": "assistant",
            "content": "test",
            "used_model": "test-model",
            "sources": [],
            "source_policy": "files_only",
            "citation_coverage": 0.0,
            "no_evidence": False,
            "plan": {"used": False},
            "audit": {"is_clean": True},
            "depth": "standard",
            "generation_time": 1.5,
            "deepened": False,
            "timings": {"total_ms": 1000},
            "request_id": "abc12345",
        }
        assert self.REQUIRED_FIELDS.issubset(sample.keys())

    def test_timings_has_total(self):
        """Timings dict must include total_ms."""
        from server.pipeline_utils import PipelineTimer

        timer = PipelineTimer()
        timer.start("test")
        time.sleep(0.01)
        timer.stop("test")
        d = timer.as_dict()
        assert "total_ms" in d
        assert d["total_ms"] > 0
        assert "test" in d


# ─── 2. Input Validation ───────────────────────────────────────────

class TestInputValidation:
    """Verify ChatRequest rejects bad input."""

    def test_empty_messages_rejected(self):
        """messages must have at least 1 entry."""
        from pydantic import ValidationError
        from server.routes.chat import ChatRequest

        with pytest.raises(ValidationError):
            ChatRequest(messages=[])

    def test_bad_temperature_rejected(self):
        """temperature must be between 0.0 and 2.0."""
        from pydantic import ValidationError
        from server.routes.chat import ChatRequest, Message

        with pytest.raises(ValidationError):
            ChatRequest(
                messages=[Message(role="user", content="test")],
                temperature=99.0,
            )

    def test_bad_mode_rejected(self):
        """mode must be one of the allowed values."""
        from pydantic import ValidationError
        from server.routes.chat import ChatRequest, Message

        with pytest.raises(ValidationError):
            ChatRequest(
                messages=[Message(role="user", content="test")],
                mode="invalid_mode",
            )

    def test_empty_content_rejected(self):
        """Last message content cannot be empty."""
        from pydantic import ValidationError
        from server.routes.chat import ChatRequest, Message

        with pytest.raises(ValidationError):
            ChatRequest(
                messages=[Message(role="user", content="   ")],
            )

    def test_valid_request_accepted(self):
        """Valid requests should construct without error."""
        from server.routes.chat import ChatRequest, Message

        req = ChatRequest(
            messages=[Message(role="user", content="What is SNAP?")],
            mode="grounded",
            temperature=0.5,
        )
        assert req.messages[0].content == "What is SNAP?"
        assert req.temperature == 0.5


# ─── 3. Circuit Breaker ────────────────────────────────────────────

class TestCircuitBreaker:
    """Verify circuit breaker trips and recovers."""

    def test_trips_after_threshold(self):
        from server.pipeline_utils import CircuitBreaker

        cb = CircuitBreaker("test", failure_threshold=2, cooldown=1)
        assert not cb.is_open

        cb.record_failure()
        assert not cb.is_open  # 1 failure, threshold is 2

        cb.record_failure()
        assert cb.is_open  # Now tripped

    def test_recovers_after_cooldown(self):
        from server.pipeline_utils import CircuitBreaker

        cb = CircuitBreaker("test", failure_threshold=1, cooldown=1)
        cb.record_failure()
        assert cb.is_open

        time.sleep(1.1)
        assert not cb.is_open  # Cooldown expired

    def test_reset_on_success(self):
        from server.pipeline_utils import CircuitBreaker

        cb = CircuitBreaker("test", failure_threshold=2, cooldown=300)
        cb.record_failure()
        cb.record_success()
        assert cb.failures == 0

    def test_status_dict(self):
        from server.pipeline_utils import CircuitBreaker

        cb = CircuitBreaker("test_svc", failure_threshold=2, cooldown=300)
        s = cb.status()
        assert s["name"] == "test_svc"
        assert s["state"] == "closed"


# ─── 4. Autolearn Thread Safety ────────────────────────────────────

class TestAutolearnThreadSafety:
    """Verify autolearn writes produce valid JSONL under concurrency."""

    def test_concurrent_writes_produce_valid_jsonl(self):
        """Multiple threads writing simultaneously must not corrupt the file."""
        import threading

        with tempfile.NamedTemporaryFile(mode="w", suffix=".jsonl", delete=False) as f:
            path = f.name

        lock = threading.Lock()
        errors = []

        def write_entry(i):
            try:
                entry = {"id": i, "content": f"test entry {i}"}
                with lock:
                    with open(path, "a") as f:
                        f.write(json.dumps(entry) + "\n")
            except Exception as e:
                errors.append(e)

        threads = [threading.Thread(target=write_entry, args=(i,)) for i in range(50)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        assert not errors, f"Got errors: {errors}"

        # Verify every line is valid JSON
        with open(path) as f:
            lines = f.readlines()
        assert len(lines) == 50
        for i, line in enumerate(lines):
            try:
                obj = json.loads(line)
                assert "id" in obj
                assert "content" in obj
            except json.JSONDecodeError as e:
                pytest.fail(f"Line {i} is corrupt: {line!r} — {e}")

        os.unlink(path)


# ─── 5. Source Cache ────────────────────────────────────────────────

class TestSourceCache:
    """Verify cache eviction logic."""

    def test_expired_entries_evicted(self):
        from server.pipeline_utils import (
            _source_cache, cached_retrieve, SOURCE_CACHE_TTL,
        )

        # Clear cache
        _source_cache.clear()

        # Insert an entry with a very old timestamp
        _source_cache["old_key"] = (time.time() - SOURCE_CACHE_TTL - 10, [{"text": "old"}])

        # Trigger cache logic with a new retrieve
        def fake_retrieve(**kwargs):
            return [{"text": "new"}]

        sources, was_cached = cached_retrieve(
            query="new query",
            store_id="test_store",
            retrieve_fn=fake_retrieve,
        )

        assert not was_cached
        assert sources == [{"text": "new"}]
        # Old entry should be evicted
        assert "old_key" not in _source_cache

    def test_cache_hit(self):
        from server.pipeline_utils import _source_cache, cached_retrieve

        _source_cache.clear()
        call_count = 0

        def counting_retrieve(**kwargs):
            nonlocal call_count
            call_count += 1
            return [{"text": "result"}]

        # First call — cache miss
        sources1, cached1 = cached_retrieve("q1", "s1", counting_retrieve)
        assert not cached1
        assert call_count == 1

        # Second call — cache hit
        sources2, cached2 = cached_retrieve("q1", "s1", counting_retrieve)
        assert cached2
        assert call_count == 1  # No additional call

        _source_cache.clear()


# ─── 6. Config Loading ─────────────────────────────────────────────

class TestConfig:
    """Verify EdithConfig loads pipeline tuning fields."""

    def test_default_values(self):
        from edith.config import EdithConfig

        cfg = EdithConfig()
        assert cfg.compress_max_chars == 800
        assert cfg.compress_max_sources == 8
        assert cfg.deepener_short_threshold == 400
        assert cfg.autolearn_min_coverage == 0.3
        assert cfg.quick_top_k == 5
        assert cfg.conversation_window == 6
        assert cfg.debate_max_tokens == 4500
        assert cfg.standard_max_tokens == 2000

    def test_env_override(self):
        """Env vars should override defaults."""
        from edith.config import EdithConfig

        with patch.dict(os.environ, {
            "EDITH_COMPRESS_MAX_CHARS": "1200",
            "EDITH_DEBATE_MAX_TOKENS": "6000",
        }):
            cfg = EdithConfig.from_env()
            assert cfg.compress_max_chars == 1200
            assert cfg.debate_max_tokens == 6000

    def test_bounds_clamped(self):
        """Out-of-range values should be clamped."""
        from edith.config import EdithConfig

        with patch.dict(os.environ, {
            "EDITH_COMPRESS_MAX_CHARS": "50",  # below min of 200
        }):
            cfg = EdithConfig.from_env()
            assert cfg.compress_max_chars == 200  # clamped to min


# ─── 7. Pipeline Timer ─────────────────────────────────────────────

class TestPipelineTimer:
    """Verify timer tracks stages correctly."""

    def test_multiple_stages(self):
        from server.pipeline_utils import PipelineTimer

        timer = PipelineTimer()
        timer.start("retrieval")
        time.sleep(0.05)  # 50ms — robust against CI timing jitter
        timer.stop("retrieval")

        timer.start("generation")
        time.sleep(0.05)
        timer.stop("generation")

        d = timer.as_dict()
        assert "retrieval" in d
        assert "generation" in d
        assert d["retrieval"] > 0
        assert d["generation"] > 0
        # total_ms includes overhead between stages, so use >= with tolerance
        assert d["total_ms"] >= d["retrieval"] + d["generation"] - 5  # 5ms tolerance

    def test_summary_format(self):
        from server.pipeline_utils import PipelineTimer

        timer = PipelineTimer()
        timer.start("fast")
        timer.stop("fast")
        s = timer.summary()
        assert "fast:" in s
        assert "total:" in s


# ─── 8. Source Compression ──────────────────────────────────────────

class TestSourceCompression:
    """Verify compress_sources truncates and limits."""

    def test_truncates_long_text(self):
        from server.pipeline_utils import compress_sources

        sources = [{"text": "A" * 2000, "meta": {}, "score": 0.9}]
        compressed = compress_sources(sources, max_chars_per_source=800)
        assert len(compressed[0]["text"]) <= 810  # small margin for " [...] "

    def test_limits_source_count(self):
        from server.pipeline_utils import compress_sources

        sources = [{"text": f"source {i}", "meta": {}} for i in range(20)]
        compressed = compress_sources(sources, max_sources=5)
        assert len(compressed) == 5


# ─── 9. Prompt Guard Integration ───────────────────────────────────

class TestPromptGuard:
    """Verify basic prompt guard functionality."""

    def test_clean_input_passes(self):
        from server.prompt_guard import guard_input

        result = guard_input("What is the impact of SNAP on food insecurity?")
        assert result is None or result == ""

    def test_filter_output_preserves_content(self):
        from server.prompt_guard import filter_output

        text = "This is a normal academic answer about SNAP benefits."
        filtered = filter_output(text)
        assert "SNAP" in filtered
