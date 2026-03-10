#!/usr/bin/env python3
"""
Comprehensive Test Suite for All 15 Improvement Modules
=========================================================
Tests indexing, retrieval, server API, security, models/AI, training,
evaluation, PhD-OS, memory, pipelines, integrations, infrastructure,
and compliance/documentation improvements.
"""

import json
import os
import sys
import time
import tempfile
from pathlib import Path

# Ensure project root is on the path
sys.path.insert(0, str(Path(__file__).parent.parent))

import pytest


# ============================================================================
# §1 Indexing Improvements
# ============================================================================

@pytest.mark.skip(reason="indexing_improvements module was removed during refactoring")
class TestIndexingImprovements:
    """Test the indexing engine improvements module.
    
    NOTE: The indexing_improvements top-level module was consolidated into
    server/indexing_enhancements.py and server/chroma_backend.py. These tests
    reference the old API and are skipped until rewritten against the new modules.
    """

    def test_import(self):
        pass

    def test_checkpoint_lifecycle(self):
        pass

    def test_duplicate_detector(self):
        pass

    def test_content_aware_chunk_params(self):
        pass

    def test_detect_language(self):
        pass

    def test_ingest_validator(self):
        pass


# ============================================================================
# §2 Retrieval Improvements
# ============================================================================

class TestRetrievalImprovements:
    """Test the retrieval engine improvements module."""

    def test_import(self):
        from server.retrieval_enhancements import (
            RetrievalTelemetry,
            adaptive_top_k,
            RetrievalCache,
            calibrate_confidence,
        )

    def test_adaptive_top_k(self):
        from server.retrieval_enhancements import adaptive_top_k
        k = adaptive_top_k("What is ARIMA?")
        assert isinstance(k, int)
        assert k >= 5
        k2 = adaptive_top_k("Compare ARIMA and LSTM for daily stock price forecasting in emerging markets")
        assert k2 >= k  # Complex query should get more results

    def test_retrieval_cache(self):
        from server.retrieval_enhancements import RetrievalCache
        cache = RetrievalCache(max_size=10)
        cache.put("test query", 5, [{"doc": "result"}])
        result = cache.get("test query", 5)
        assert result is not None
        assert len(result) == 1

    def test_calibrate_confidence(self):
        from server.retrieval_enhancements import calibrate_confidence
        results = [
            {"distance": 0.1, "text": "relevant text"},
            {"distance": 0.9, "text": "irrelevant text"},
        ]
        calibrated = calibrate_confidence(results)
        assert len(calibrated) == 2
        assert all("confidence" in r for r in calibrated)

    def test_telemetry(self):
        from server.retrieval_enhancements import RetrievalTelemetry
        t = RetrievalTelemetry()
        t.record("test query", 5, top_score=0.85, latency_ms=150.0)
        summary = t.summary
        assert summary["total_queries"] == 1


# ============================================================================
# §3 API Improvements
# ============================================================================

class TestApiImprovements:
    """Test the server API improvements module."""

    def test_import(self):
        from server.api_improvements import (
            ErrorResponse,
            HealthResponse,
            BackgroundTaskQueue,
            ChatRequest,
            ChatResponse,
        )

    def test_error_response(self):
        from server.api_improvements import ErrorResponse
        err = ErrorResponse.not_found("document", request_id="req-123")
        assert "not" in err.error.lower() or "Not" in err.error
        assert err.request_id == "req-123"

    def test_validation_error(self):
        from server.api_improvements import ErrorResponse
        err = ErrorResponse.validation_error("Invalid input", request_id="req-456")
        assert "validat" in err.error.lower()

    def test_health_response_schema(self):
        from server.api_improvements import HealthResponse
        hr = HealthResponse(status="ok", uptime_seconds=100.5)
        assert hr.status == "ok"
        assert hr.uptime_seconds == 100.5

    def test_background_task_queue(self):
        from server.api_improvements import BackgroundTaskQueue
        queue = BackgroundTaskQueue()
        tasks = queue.list_tasks()
        assert isinstance(tasks, (dict, list))


# ============================================================================
# §4 Security Improvements
# ============================================================================

class TestSecurityImprovements:
    """Test the security improvements module."""

    def test_import(self):
        from server.security import (
            JWTAuth,
            PerUserRateLimiter,
            InputSanitizer,
            check_permission,
        )

    def test_jwt_lifecycle(self):
        from server.security import JWTAuth
        jwt_mgr = JWTAuth(secret_key="test-secret-key-for-testing-only-32chars!")
        token = jwt_mgr.create_token(user_id="user1", role="researcher")
        assert isinstance(token, str)
        payload = jwt_mgr.verify_token(token)
        assert payload is not None
        # Check user_id is encoded somewhere in the payload
        payload_values = list(payload.values()) if isinstance(payload, dict) else []
        assert "user1" in payload_values

    def test_rate_limiter(self):
        from server.security import PerUserRateLimiter
        rl = PerUserRateLimiter(max_requests=3, window_seconds=60)
        allowed1, _ = rl.check("user1")
        assert allowed1 is True
        allowed2, _ = rl.check("user1")
        assert allowed2 is True
        allowed3, _ = rl.check("user1")
        assert allowed3 is True
        allowed4, _ = rl.check("user1")
        assert allowed4 is False  # 4th request blocked

    def test_input_sanitizer(self):
        from server.security import InputSanitizer
        clean = InputSanitizer.sanitize("normal query text")
        assert "normal query text" in clean
        # XSS should be cleaned
        xss_clean = InputSanitizer.sanitize("<script>alert('xss')</script>")
        assert "<script>" not in xss_clean

    def test_rbac(self):
        from server.security import check_permission
        assert check_permission("admin", "manage_users") is True
        assert check_permission("viewer", "manage_users") is False


# ============================================================================
# §7 Models & AI
# ============================================================================

class TestModelImprovements:
    """Test the models and AI improvements module."""

    def test_import(self):
        from server.model_improvements import (
            route_query,
            CostTracker,
            ContextWindowManager,
            PromptRegistry,
            OllamaClient,
        )

    def test_route_query(self):
        from server.model_improvements import route_query, MODEL_ROUTES
        route = route_query("implement a binary search algorithm")
        assert route.name in MODEL_ROUTES
        route2 = route_query("what is the time series data?")
        assert route2.name == "finetuned"

    def test_cost_tracker(self):
        from server.model_improvements import CostTracker
        ct = CostTracker()
        entry = ct.record("gemini-2.0-flash", input_tokens=1000, output_tokens=500)
        assert entry["cost_usd"] > 0
        summary = ct.summary
        assert summary["query_count"] == 1
        assert summary["total_usd"] > 0

    def test_context_window_manager(self):
        from server.model_improvements import ContextWindowManager
        mgr = ContextWindowManager(model="gpt-4o")
        messages = [{"role": "system", "content": "You are helpful"}]
        messages += [{"role": "user", "content": f"Question {i}"} for i in range(100)]
        fitted = mgr.fit_messages(messages)
        assert len(fitted) <= len(messages)
        assert fitted[0]["role"] == "system"  # System message preserved

    @pytest.mark.skip(reason="check_citation_entailment was removed; citation checks now use audit_answer()")
    def test_citation_entailment(self):
        pass

    def test_sampling_params(self):
        from server.model_improvements import get_sampling_params
        params = get_sampling_params("precise")
        assert params["temperature"] < 0.3
        params2 = get_sampling_params("creative")
        assert params2["temperature"] > 0.7


# ============================================================================
# §8 Training & Self-Improvement
# ============================================================================

class TestTrainingImprovements:
    """Test the training improvements module."""

    def test_import(self):
        from pipelines.training_improvements import (
            extract_dpo_pairs,
            TrainingDataFilter,
            FinetuningSchedule,
            RetrievalBandit,
            dedup_training_data,
            curriculum_sort,
        )

    def test_dpo_extraction(self):
        from pipelines.training_improvements import extract_dpo_pairs
        debate_log = [{
            "query": "What is ARIMA?",
            "openai": "ARIMA is a model...",
            "gemini": "ARIMA stands for...",
            "agreement": "disagree",
            "winner": "gemini",
            "reason": "More complete",
        }]
        pairs = extract_dpo_pairs(debate_log)
        assert len(pairs) == 1
        assert pairs[0]["chosen"] == "ARIMA stands for..."

    def test_quality_filter(self):
        from pipelines.training_improvements import TrainingDataFilter
        f = TrainingDataFilter(min_response_length=10)
        examples = [
            {"messages": [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "Hello! How can I help you with your research today?"}]},
            {"messages": [{"role": "user", "content": "hi"}, {"role": "assistant", "content": "ok"}]},  # too short
            {"messages": [{"role": "user", "content": "hi"}]},  # no assistant
        ]
        passed = f.filter(examples)
        assert len(passed) == 1

    def test_retrieval_bandit(self):
        from pipelines.training_improvements import RetrievalBandit
        bandit = RetrievalBandit()
        strategy = bandit.select()
        assert strategy in bandit.strategies
        bandit.update(strategy, True)
        stats = bandit.stats
        assert stats[strategy]["successes"] > 0

    def test_dedup(self):
        from pipelines.training_improvements import dedup_training_data
        examples = [
            {"messages": [{"role": "user", "content": "What is GDP?"}]},
            {"messages": [{"role": "user", "content": "What is GDP?"}]},  # exact dupe
            {"messages": [{"role": "user", "content": "What is GNP?"}]},
        ]
        unique = dedup_training_data(examples)
        assert len(unique) == 2

    def test_curriculum_sort(self):
        from pipelines.training_improvements import curriculum_sort
        examples = [
            {"messages": [{"role": "assistant", "content": "A" * 500}]},  # Hard
            {"messages": [{"role": "assistant", "content": "B" * 50}]},   # Easy
        ]
        sorted_ex = curriculum_sort(examples)
        # Easier (shorter) should come first
        assert len(sorted_ex[0]["messages"][0]["content"]) < len(sorted_ex[1]["messages"][0]["content"])


# ============================================================================
# §9 Evaluation & Benchmarking
# ============================================================================

class TestEvalImprovements:
    """Test the evaluation improvements module."""

    def test_import(self):
        from pipelines.eval_improvements import (
            mean_reciprocal_rank,
            ndcg_at_k,
            precision_at_k,
            calibration_error,
            AutoEvalRunner,
            LatencyBenchmark,
            HallucinationTracker,
        )

    def test_mrr(self):
        from pipelines.eval_improvements import mean_reciprocal_rank
        rankings = [
            [False, True, False],   # relevant at position 2 → RR=0.5
            [True, False, False],   # relevant at position 1 → RR=1.0
        ]
        mrr = mean_reciprocal_rank(rankings)
        assert mrr == 0.75

    def test_ndcg(self):
        from pipelines.eval_improvements import ndcg_at_k
        # Perfect ordering
        score = ndcg_at_k([3, 2, 1, 0], k=4)
        assert score == 1.0
        # Reversed ordering (worst case)
        score2 = ndcg_at_k([0, 1, 2, 3], k=4)
        assert score2 < 1.0

    def test_precision_at_k(self):
        from pipelines.eval_improvements import precision_at_k
        p = precision_at_k([True, True, False, False, True], k=5)
        assert p == 0.6

    def test_calibration_error(self):
        from pipelines.eval_improvements import calibration_error
        # Perfect calibration
        preds = [(0.9, True), (0.1, False), (0.8, True), (0.2, False)]
        ece = calibration_error(preds)
        assert 0 <= ece <= 1

    def test_latency_benchmark(self):
        from pipelines.eval_improvements import LatencyBenchmark
        bench = LatencyBenchmark()
        with bench.measure("test_op"):
            time.sleep(0.01)
        summary = bench.summary()
        assert "test_op" in summary
        assert summary["test_op"]["mean_ms"] >= 10

    def test_hallucination_tracker(self):
        from pipelines.eval_improvements import HallucinationTracker
        ht = HallucinationTracker()
        ht.record("q1", "answer1", is_hallucination=False)
        ht.record("q2", "answer2", is_hallucination=True)
        assert ht.rate == 0.5


# ============================================================================
# §10 PhD-OS Knowledge Artifacts
# ============================================================================

class TestPhdOsImprovements:
    """Test the PhD-OS improvements module."""

    def test_import(self):
        from pipelines.phd_os_improvements import (
            ConceptLinker,
            score_artifact_quality,
            ContradictionDetector,
            apply_temporal_decay,
            export_to_markdown,
            AnnotationManager,
            ProvenanceTracker,
        )

    def test_quality_scoring(self):
        from pipelines.phd_os_improvements import score_artifact_quality
        good_entry = {
            "title": "ARIMA Models",
            "content": "ARIMA is a forecasting model. " * 20,
            "sources": [{"title": "Box-Jenkins"}],
            "examples": ["Stock price forecasting"],
            "updated_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        score = score_artifact_quality(good_entry)
        assert score["grade"] in ("A", "B")
        assert score["score"] >= 60

        bad_entry = {"content": "short"}
        score2 = score_artifact_quality(bad_entry)
        assert score2["grade"] in ("C", "D")

    def test_concept_linker(self):
        from pipelines.phd_os_improvements import ConceptLinker
        linker = ConceptLinker()
        linker.index_artifact("glossary", [
            {"id": "1", "title": "ARIMA", "terms": ["time series", "forecasting"]},
        ])
        linker.index_artifact("methods", [
            {"id": "2", "title": "Time Series Methods", "terms": ["ARIMA", "LSTM"]},
        ])
        links = linker.auto_link(min_overlap=1)
        assert len(links) >= 1

    def test_export_markdown(self):
        from pipelines.phd_os_improvements import export_to_markdown
        entries = [{"title": "Test Entry", "content": "Some content"}]
        md = export_to_markdown(entries)
        assert "# Knowledge Artifacts Export" in md
        assert "Test Entry" in md

    def test_annotation_manager(self):
        from pipelines.phd_os_improvements import AnnotationManager
        mgr = AnnotationManager()
        mgr.add("entry-1", "This is a great finding!", author="researcher")
        annotations = mgr.get("entry-1")
        assert len(annotations) == 1
        assert annotations[0]["text"] == "This is a great finding!"


# ============================================================================
# §11 Memory & Continuity
# ============================================================================

class TestMemoryImprovements:
    """Test the memory improvements module."""

    def test_import(self):
        from server.memory_pinning import (
            SessionSummarizer,
            TopicMemory,
            UserMemoryControl,
            ConversationBranch,
        )

    def test_session_summarizer(self):
        from server.memory_pinning import SessionSummarizer
        s = SessionSummarizer()
        messages = [
            {"role": "user", "content": "What is ARIMA?"},
            {"role": "assistant", "content": "ARIMA is..."},
            {"role": "user", "content": "How does LSTM compare?"},
        ]
        summary = s.summarize_session(messages)
        assert summary["message_count"] == 3
        assert summary["user_queries"] == 2

    def test_topic_memory(self):
        from server.memory_pinning import TopicMemory
        tm = TopicMemory()
        tm.store("forecasting", {"content": "ARIMA works well"})
        tm.store("forecasting", {"content": "LSTM is also good"})
        results = tm.retrieve("forecasting")
        assert len(results) == 2

    def test_user_memory_control(self):
        from server.memory_pinning import UserMemoryControl
        mc = UserMemoryControl()
        mid = mc.add({"content": "Important finding"})
        assert len(mc.get_active()) == 1
        mc.pin(mid)
        assert len(mc.get_pinned()) == 1
        mc.delete(mid)
        assert len(mc.get_active()) == 0

    def test_conversation_branching(self):
        from server.memory_pinning import ConversationBranch
        cb = ConversationBranch()
        messages = [
            {"role": "user", "content": "msg1"},
            {"role": "assistant", "content": "resp1"},
            {"role": "user", "content": "msg2"},
        ]
        name = cb.create_branch(messages, branch_point=1, branch_name="alt")
        branch = cb.get_branch("alt")
        assert len(branch) == 2  # messages[:2]


# ============================================================================
# §12 Data Pipelines
# ============================================================================

class TestPipelineImprovements:
    """Test the data pipelines improvements module."""

    def test_import(self):
        from pipelines.pipeline_improvements import (
            PipelineDAG,
            IdempotencyTracker,
            PipelineMonitor,
            validate_schema,
            batch_process,
            LineageTracker,
            parallel_process,
        )

    def test_pipeline_dag(self):
        from pipelines.pipeline_improvements import PipelineDAG
        dag = PipelineDAG(name="test_pipeline")
        results_log = []
        dag.add_step("extract", lambda ctx: results_log.append("extracted"), depends_on=[])
        dag.add_step("transform", lambda ctx: results_log.append("transformed"), depends_on=["extract"])
        dag.add_step("load", lambda ctx: results_log.append("loaded"), depends_on=["transform"])
        result = dag.run()
        assert all(r["status"] == "completed" for r in result.values())
        assert results_log == ["extracted", "transformed", "loaded"]

    def test_schema_validation(self):
        from pipelines.pipeline_improvements import validate_schema
        schema = {"name": str, "age": int}
        result = validate_schema({"name": "Alice", "age": 30}, schema)
        assert result["valid"] is True
        result2 = validate_schema({"name": "Alice"}, schema)
        assert result2["valid"] is False

    def test_batch_process(self):
        from pipelines.pipeline_improvements import batch_process
        items = [1, 2, 3, 4, 5]
        results = batch_process(items, lambda x: x * 2, batch_size=2)
        assert results == [2, 4, 6, 8, 10]

    def test_parallel_process(self):
        from pipelines.pipeline_improvements import parallel_process
        items = [1, 2, 3, 4]
        results = parallel_process(items, lambda x: x ** 2, max_workers=2)
        assert sorted(results) == [1, 4, 9, 16]

    def test_lineage_tracker(self):
        from pipelines.pipeline_improvements import LineageTracker
        lt = LineageTracker()
        lt.record(["input.csv"], ["output.json"], "transform_step")
        trace = lt.trace("output.json")
        assert len(trace) == 1
        assert trace[0].transform == "transform_step"


# ============================================================================
# §13 External Integrations
# ============================================================================

class TestIntegrationImprovements:
    """Test the external integrations module."""

    def test_import(self):
        from pipelines.integration_improvements import (
            OpenAlexClient,
            ZoteroClient,
            ORCIDClient,
            SemanticScholarClient,
            export_references,
            WebhookManager,
            CalendarIntegration,
        )

    def test_export_bibtex(self):
        from pipelines.integration_improvements import export_references
        papers = [{"title": "Test Paper", "authors": ["Smith"], "year": "2024"}]
        bibtex = export_references(papers, format="bibtex")
        assert "@article{" in bibtex
        assert "Test Paper" in bibtex

    def test_export_ris(self):
        from pipelines.integration_improvements import export_references
        papers = [{"title": "Test Paper", "authors": ["Smith"], "year": "2024"}]
        ris = export_references(papers, format="ris")
        assert "TY  - JOUR" in ris
        assert "Test Paper" in ris

    def test_webhook_manager(self):
        from pipelines.integration_improvements import WebhookManager
        wm = WebhookManager()
        wm.register("new_paper", "https://example.com/hook")
        assert len(wm.hooks["new_paper"]) == 1

    def test_calendar(self):
        from pipelines.integration_improvements import CalendarIntegration
        cal = CalendarIntegration()
        cal.add_event("Research meeting", "2026-03-01", notes="Discuss ARIMA results")
        assert len(cal.events) == 1


# ============================================================================
# §14 Infrastructure
# ============================================================================

class TestInfraImprovements:
    """Test the infrastructure improvements module."""

    def test_import(self):
        from scripts.infra_improvements import (
            HierarchicalConfig,
            LogAggregator,
            ScheduledHealthCheck,
            check_dependencies,
            verify_backup,
            generate_cli_script,
        )

    def test_hierarchical_config(self):
        from scripts.infra_improvements import HierarchicalConfig
        config = HierarchicalConfig(defaults={"chunk_size": 1000, "model": "default"})
        config.load_args({"model": "gemini-2.0-flash"})
        assert config.get("chunk_size") == 1000
        assert config.get("model") == "gemini-2.0-flash"

    def test_log_aggregator(self):
        from scripts.infra_improvements import LogAggregator
        la = LogAggregator()
        la.collect("server", "INFO", "Server started")
        la.collect("indexer", "ERROR", "File not found")
        results = la.search(query="not found")
        assert len(results) == 1
        results2 = la.search(level="ERROR")
        assert len(results2) == 1

    def test_check_dependencies(self):
        from scripts.infra_improvements import check_dependencies
        result = check_dependencies(Path(__file__).parent.parent / "requirements.txt")
        assert "total" in result
        assert result["total"] > 0

    def test_scheduled_health_check(self):
        from scripts.infra_improvements import ScheduledHealthCheck
        hc = ScheduledHealthCheck(interval_seconds=1)
        assert hc.should_run() is True
        result = hc.run(lambda: {"status": "ok"})
        assert result["status"] == "ok"
        assert hc.should_run() is False


# ============================================================================
# §15 Compliance & Documentation
# ============================================================================

class TestDocsImprovements:
    """Test the compliance and documentation module."""

    def test_import(self):
        from docs.docs_improvements import (
            generate_api_reference,
            create_adr,
            generate_changelog,
            CONTRIBUTING_GUIDE,
            PRIVACY_IMPACT,
            THREAT_MODEL,
            ONBOARDING_GUIDE,
        )

    def test_api_reference(self):
        from docs.docs_improvements import generate_api_reference
        routes = [{"method": "GET", "path": "/api/status", "description": "Health check"}]
        ref = generate_api_reference(routes)
        assert "# Edith API Reference" in ref
        assert "GET /api/status" in ref

    def test_adr(self):
        from docs.docs_improvements import create_adr
        adr = create_adr(1, "Use ChromaDB", "Need vector DB", "Use ChromaDB", "Lock-in risk")
        assert "ADR-0001" in adr
        assert "Use ChromaDB" in adr

    def test_changelog(self):
        from docs.docs_improvements import generate_changelog
        commits = [
            {"version": "0.2.0", "message": "Add retrieval improvements"},
            {"version": "0.2.0", "message": "Fix embedding batch size"},
        ]
        cl = generate_changelog(commits)
        assert "# Changelog" in cl
        assert "0.2.0" in cl

    def test_templates_not_empty(self):
        from docs.docs_improvements import CONTRIBUTING_GUIDE, PRIVACY_IMPACT, THREAT_MODEL
        assert len(CONTRIBUTING_GUIDE) > 100
        assert len(PRIVACY_IMPACT) > 100
        assert len(THREAT_MODEL) > 100


# ============================================================================
# Run
# ============================================================================

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
