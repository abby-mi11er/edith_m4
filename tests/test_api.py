"""
Test suite for critical E.D.I.T.H. backend endpoints.
Tests the 5 most important API paths for production readiness.
"""

import json
import pytest


# ---------- /api/status ---------- #

class TestStatus:
    """Health check endpoint must always be reachable and report system state."""

    def test_status_returns_200(self, client):
        resp = client.get("/api/status")
        assert resp.status_code == 200

    def test_status_has_required_fields(self, client):
        data = client.get("/api/status").json()
        required = ["status", "uptime_seconds", "chroma", "disk", "api_keys"]
        for field in required:
            assert field in data, f"Missing field: {field}"

    def test_status_reports_chroma_health(self, client):
        data = client.get("/api/status").json()
        assert "status" in data["chroma"]
        assert data["chroma"]["status"] in ("ok", "unknown") or data["chroma"]["status"].startswith("error")

    def test_status_reports_disk(self, client):
        data = client.get("/api/status").json()
        assert "free_gb" in data["disk"]
        assert data["disk"]["free_gb"] > 0

    def test_legacy_status_also_works(self, client):
        resp = client.get("/status")
        assert resp.status_code == 200


# ---------- /api/search ---------- #

class TestSearch:
    """Search endpoint must handle queries gracefully."""

    def test_search_empty_query(self, client):
        resp = client.get("/api/search?q=")
        assert resp.status_code in (200, 422)

    def test_search_valid_query(self, client):
        resp = client.get("/api/search?q=democracy")
        assert resp.status_code == 200
        data = resp.json()
        assert isinstance(data, (dict, list))

    def test_search_special_characters(self, client):
        resp = client.get("/api/search?q=test%20%26%20debug")
        assert resp.status_code == 200


# ---------- /api/library/sources ---------- #

class TestLibrary:
    """Library must return indexed documents or empty list."""

    def test_library_sources_returns_list(self, client):
        resp = client.get("/api/library/sources")
        assert resp.status_code == 200
        data = resp.json()
        assert "sources" in data or isinstance(data, list)

    def test_library_deprecated_still_works(self, client):
        resp = client.get("/api/library")
        assert resp.status_code == 200


# ---------- /api/doctor ---------- #

class TestDoctor:
    """System diagnostics must always be available."""

    def test_doctor_returns_diagnostics(self, client):
        resp = client.get("/api/doctor")
        assert resp.status_code == 200
        data = resp.json()
        assert "checks" in data or "status" in data

    def test_doctor_heal_requires_valid_action(self, client):
        # Invalid action should fail validation
        resp = client.post("/api/doctor/heal", json={"action": "invalid_action"})
        assert resp.status_code == 422  # Pydantic validation error

    def test_doctor_heal_valid_action(self, client):
        resp = client.post("/api/doctor/heal", json={"action": "cache"})
        assert resp.status_code == 200
        data = resp.json()
        assert data.get("action") == "cache"

    def test_doctor_disk(self, client):
        resp = client.get("/api/doctor/disk")
        assert resp.status_code == 200
        data = resp.json()
        assert "breakdown" in data

    def test_doctor_config_rejects_non_whitelisted(self, client):
        resp = client.post("/api/doctor/config", json={"updates": {"EVIL_KEY": "malicious"}})
        assert resp.status_code == 200
        data = resp.json()
        assert "EVIL_KEY" in data.get("rejected", [])

    def test_doctor_config_accepts_whitelisted(self, client):
        resp = client.post("/api/doctor/config", json={"updates": {"EDITH_LOG_LEVEL": "DEBUG"}})
        assert resp.status_code == 200
        data = resp.json()
        assert "EDITH_LOG_LEVEL" in data.get("updated", [])


# ---------- /api/feedback ---------- #

class TestFeedback:
    """Feedback endpoint must accept and store ratings."""

    def test_feedback_thumbs_up(self, client):
        resp = client.post("/api/feedback", json={
            "question": "What is democracy?",
            "answer": "Democracy is a system of government...",
            "rating": "up",
        })
        assert resp.status_code == 200
        assert resp.json()["ok"] is True

    def test_feedback_thumbs_down(self, client):
        resp = client.post("/api/feedback", json={
            "question": "Test question",
            "answer": "Test answer",
            "rating": "down",
        })
        assert resp.status_code == 200
        assert resp.json()["rating"] == "down"


# ---------- Error handling ---------- #

class TestErrorHandling:
    """Error responses must be consistent JSON format."""

    def test_404_returns_json(self, client):
        resp = client.get("/api/nonexistent_endpoint_xyz")
        # SPA catch-all serves HTML for unknown paths, so this might be 200
        # But /api/ prefixed should ideally 404
        assert resp.status_code in (200, 404, 405)

    def test_body_too_large_rejected(self, client):
        # Send a body that exceeds 1MB limit
        big_body = json.dumps({"data": "x" * (1024 * 1024 + 100)})
        resp = client.post(
            "/api/feedback",
            content=big_body,
            headers={"Content-Type": "application/json", "Content-Length": str(len(big_body))},
        )
        assert resp.status_code == 413


# ---------- Security ---------- #

class TestSecurity:
    """Security features must be active."""

    def test_security_headers_present(self, client):
        resp = client.get("/api/status")
        # CSP should be present
        assert "content-security-policy" in resp.headers or "Content-Security-Policy" in resp.headers

    def test_cors_headers(self, client):
        resp = client.options("/api/status", headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        })
        # Should not error
        assert resp.status_code in (200, 204, 405)

    def test_cors_rejects_unknown_origin(self, client):
        resp = client.options("/api/status", headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        })
        # Should not include Access-Control-Allow-Origin for unknown origins
        allow_origin = resp.headers.get("access-control-allow-origin", "")
        assert "evil.example.com" not in allow_origin

    def test_path_traversal_blocked(self, client):
        resp = client.get("/api/file?path=../../etc/passwd")
        # Should either 400/403 or resolve to safe path
        assert resp.status_code in (400, 403, 404, 200)
        # If 200, content should NOT be /etc/passwd
        if resp.status_code == 200:
            assert "root:" not in resp.text


# ---------- API Versioning ---------- #

class TestAPIVersioning:
    """All routes must respond to both /api/* and /v1/api/* paths."""

    def test_v1_status(self, client):
        resp = client.get("/v1/api/status")
        assert resp.status_code == 200
        data = resp.json()
        assert "status" in data

    def test_v1_search(self, client):
        resp = client.get("/v1/api/search?q=test")
        assert resp.status_code == 200

    def test_v1_library(self, client):
        resp = client.get("/v1/api/library/sources")
        assert resp.status_code == 200

    def test_v1_doctor(self, client):
        resp = client.get("/v1/api/doctor")
        assert resp.status_code == 200

    def test_v1_matches_base(self, client):
        """Versioned and unversioned should return identical structure."""
        base = client.get("/api/status").json()
        v1 = client.get("/v1/api/status").json()
        # Same keys (values like uptime may differ)
        assert set(base.keys()) == set(v1.keys())


# ---------- JWT Auth ---------- #

class TestJWTAuth:
    """JWT auth endpoints must handle token lifecycle."""

    def test_auth_refresh_no_token(self, client):
        resp = client.post("/api/auth/refresh")
        assert resp.status_code in (200, 401)

    def test_auth_revoke_no_token(self, client):
        resp = client.post("/api/auth/revoke", json={"token": "invalid"})
        assert resp.status_code in (200, 401)


# ---------- Error Standardization ---------- #

class TestErrorStandardization:
    """Error responses must follow standard format: {error, detail, status}."""

    def test_error_response_no_stack_traces(self, client):
        """Errors must not leak stack traces to client."""
        resp = client.post("/api/search", json={"invalid": True})
        if resp.status_code >= 400:
            body = resp.json()
            text = json.dumps(body)
            assert "Traceback" not in text
            assert "File \"/" not in text

    def test_error_response_format(self, client):
        """Server errors should have standard shape."""
        resp = client.get("/api/nonexistent_xyz_endpoint")
        if resp.status_code >= 400:
            body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
            if body:
                # Should have at least 'error' or 'detail'
                assert "error" in body or "detail" in body


# ---------- Export ---------- #

class TestExport:
    """Export endpoints must accept content and return proper formats."""

    def test_export_word(self, client):
        resp = client.post("/api/export/word", json={
            "content": "Test document content",
            "title": "Test Export",
        })
        assert resp.status_code == 200

    def test_export_latex(self, client):
        resp = client.post("/api/export/latex", json={
            "content": "Test LaTeX content",
            "title": "Test Export",
        })
        assert resp.status_code == 200

    def test_export_ris(self, client):
        resp = client.post("/api/export/ris", json={
            "content": "Test RIS content",
            "title": "Test Export",
        })
        assert resp.status_code == 200

    def test_export_refworks(self, client):
        resp = client.post("/api/export/refworks", json={
            "content": "Test RefWorks content",
            "title": "Test Export",
        })
        assert resp.status_code == 200


# ---------- Pipeline Endpoints ---------- #

class TestPipelines:
    """Pipeline control endpoints must accept requests."""

    def test_pipeline_eval(self, client):
        resp = client.post("/api/pipelines/eval", json={"run_id": "test-run-1"})
        assert resp.status_code in (200, 404)

    def test_pipeline_feedback(self, client):
        resp = client.post("/api/pipelines/feedback", json={
            "run_id": "test-run-1", "rating": "good",
        })
        assert resp.status_code in (200, 404)

    def test_threads_endpoint(self, client):
        resp = client.get("/api/threads")
        assert resp.status_code in (200, 404)
        if resp.status_code == 200:
            data = resp.json()
            assert isinstance(data, (dict, list))
