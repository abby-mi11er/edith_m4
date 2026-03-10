"""Frontend/backend route contract checks for compatibility endpoints."""

from collections import defaultdict


def _route_methods(app):
    mapping = defaultdict(set)
    for route in app.routes:
        path = getattr(route, "path", None)
        methods = set(getattr(route, "methods", []) or [])
        if path:
            mapping[path].update(methods)
    return mapping


def test_frontend_compat_routes_registered(app):
    methods = _route_methods(app)

    expected = {
        "/api/agent/suggestions": {"GET"},
        "/api/bibliography": {"POST"},
        "/api/infra/cache/invalidate": {"POST"},
        "/api/infra/parallel-search": {"POST"},
        "/api/infra/query-plan": {"POST"},
        "/api/infra/reindex/scan": {"POST"},
        "/api/rhythm/efficiency": {"GET", "POST"},
        "/api/rhythm/hardware": {"GET"},
        "/api/rhythm/intel-report": {"POST"},
        "/api/rhythm/night-cycle": {"POST"},
        "/api/rhythm/quarterly-merge": {"POST"},
        "/api/rhythm/restore-state": {"POST"},
        "/api/rhythm/save-state": {"POST"},
        "/api/rhythm/theory-map": {"POST"},
        "/api/security/dashboard": {"GET"},
        "/api/security/logs/save": {"POST"},
        "/api/security/wipe": {"POST"},
        "/api/session/load": {"POST"},
        "/api/session/snapshots": {"GET"},
        "/api/tools/lit-map": {"POST"},
        "/api/tools/models": {"GET", "POST"},
        "/api/tools/npu/tune": {"GET", "POST"},
        "/api/tools/ocr": {"POST"},
        "/api/tools/quantize": {"POST"},
        "/api/tools/route-map": {"GET"},
        "/api/tools/scrape-citations": {"POST"},
        "/api/tools/speculative": {"POST"},
        "/api/tools/study/end": {"POST"},
        "/api/tools/study/start": {"POST"},
        "/api/tools/study/status": {"GET"},
        "/api/training/dpo-prepare": {"POST"},
        "/api/training/trigger": {"POST"},
    }

    missing = [path for path in expected if path not in methods]
    assert not missing, f"Missing expected compatibility routes: {missing}"

    bad_methods = []
    for path, required in expected.items():
        have = methods.get(path, set())
        if not required.issubset(have):
            bad_methods.append({"path": path, "required": sorted(required), "have": sorted(have)})

    assert not bad_methods, f"Route method mismatch: {bad_methods}"
