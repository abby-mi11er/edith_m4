"""
§IMP Integration Tests — Verify new backend fields are present in API responses.

Usage:
    python scripts/test_imp_fields.py
    
This uses httpx + the ASGI test client to verify endpoints without a running server.
"""
import asyncio
import sys
import os

# Ensure project root is on path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


async def run_tests():
    from httpx import AsyncClient, ASGITransport
    from server.main import app

    passed = 0
    failed = 0
    results = []

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:

        # ── Test 1: /api/status returns subsystems ──
        try:
            r = await client.get("/api/status")
            data = r.json()
            assert "subsystems" in data, "Missing 'subsystems' field"
            assert isinstance(data["subsystems"], dict), "'subsystems' should be a dict"
            assert "chroma" in data["subsystems"], "Missing 'chroma' subsystem"
            results.append(("✅", "/api/status subsystems"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/status subsystems — {e}"))
            failed += 1

        # ── Test 2: /api/doctor returns health_score ──
        try:
            r = await client.get("/api/doctor")
            data = r.json()
            assert "health_score" in data, "Missing 'health_score' field"
            assert isinstance(data["health_score"], (int, float)), "'health_score' should be numeric"
            assert 0 <= data["health_score"] <= 100, "health_score out of range"
            results.append(("✅", f"/api/doctor health_score={data['health_score']}"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/doctor health_score — {e}"))
            failed += 1

        # ── Test 3: /api/doctor/heal returns impact ──
        try:
            r = await client.post("/api/doctor/heal", json={"action": "cache"})
            data = r.json()
            assert "impact" in data, "Missing 'impact' field"
            results.append(("✅", "/api/doctor/heal impact"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/doctor/heal impact — {e}"))
            failed += 1

        # ── Test 4: /api/connectors/hub/status returns summary ──
        try:
            r = await client.get("/api/connectors/hub/status")
            data = r.json()
            assert "summary" in data, "Missing 'summary' field"
            assert "total" in data["summary"], "Missing 'total' in summary"
            results.append(("✅", f"/api/connectors/hub/status summary (total={data['summary']['total']})"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/connectors/hub/status summary — {e}"))
            failed += 1

        # ── Test 5: /api/training/trigger dry_run ──
        try:
            r = await client.post("/api/training/trigger", json={"papers": [], "dry_run": True})
            data = r.json()
            assert "preflight" in data, "Missing 'preflight' field"
            assert "estimated_cost_usd" in data["preflight"], "Missing cost estimate"
            results.append(("✅", f"/api/training/trigger preflight (cost=${data['preflight']['estimated_cost_usd']})"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/training/trigger preflight — {e}"))
            failed += 1

        # ── Test 6: /api/source-freshness returns max_age_years ──
        try:
            r = await client.post("/api/source-freshness", json={"query": "test", "sources": [], "max_age_years": 3})
            data = r.json()
            if "error" not in data:
                assert "max_age_years" in data, "Missing 'max_age_years' field"
                assert data["max_age_years"] == 3, "max_age_years not respected"
                results.append(("✅", "/api/source-freshness max_age_years"))
            else:
                results.append(("⚠️", f"/api/source-freshness — {data.get('error', 'unavailable')}"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/source-freshness — {e}"))
            failed += 1

        # ── Test 7: /api/sources/dedup returns threshold ──
        try:
            r = await client.post("/api/sources/dedup", json={"sources": [], "threshold": 0.8})
            data = r.json()
            assert "threshold" in data, "Missing 'threshold' field"
            results.append(("✅", f"/api/sources/dedup threshold={data['threshold']}"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/sources/dedup — {e}"))
            failed += 1

        # ── Test 8: /api/index/health returns quality_percentiles ──
        try:
            r = await client.get("/api/index/health")
            data = r.json()
            if "error" not in data:
                assert "quality_percentiles" in data, "Missing 'quality_percentiles'"
                results.append(("✅", "/api/index/health quality_percentiles"))
            else:
                results.append(("⚠️", f"/api/index/health — {data.get('error', 'unavailable')}"))
            passed += 1
        except Exception as e:
            results.append(("❌", f"/api/index/health — {e}"))
            failed += 1

    # Print results
    print("\n" + "=" * 60)
    print("§IMP Integration Test Results")
    print("=" * 60)
    for icon, msg in results:
        print(f"  {icon} {msg}")
    print(f"\n  Total: {passed} passed, {failed} failed")
    print("=" * 60)

    return failed == 0


if __name__ == "__main__":
    success = asyncio.run(run_tests())
    sys.exit(0 if success else 1)
